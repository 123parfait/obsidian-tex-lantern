// Talks to the local Claude Code / Codex CLI (billed to the user's subscription, not the API).
import { ChildProcess, node } from "../../platform/node";
import { platform } from "../../platform";
import { TokenUsage, claudeJson, codexEvents } from "../usage";
import { onText } from "./on-text";

export type Backend = "claude" | "codex";


/** Claude prints sign-in problems as its "answer" and exits 0; never treat that as a real reply. */
export function authProblem(text: string): boolean {
  return text.length < 400 && /not logged in|please run \/login|invalid api key|oauth token|authentication[_ ]error|login required|codex login/i.test(text);
}
export const NOT_SIGNED_IN = "NOT_SIGNED_IN";

/**
 * The program says the model it uses is not open to this account (old Codex versions pick a model a ChatGPT account
 * cannot use, then keep retrying for ~45 s). Waiting does not help: stop at once and say "update it / pick a model".
 */
export function modelProblem(text: string): boolean {
  return /model_not_found|model_not_in_accessible_catalog|model is not supported when using codex|issue with the selected model|selected model .{0,80}(may not exist|not have access)/i.test(text);
}
export const MODEL_UNAVAILABLE = "MODEL_UNAVAILABLE";
/** This Codex cannot be started without its shell and web search (too old): it is not used until updated. */
export const CODEX_TOO_OLD = "CODEX_TOO_OLD";

/** Time left until the deadline (whole request: waiting, start, fallbacks), capped by the per-try timeout. */
export function timeLeft(timeoutMs: number, deadline?: number): number {
  return deadline ? Math.min(timeoutMs, deadline - Date.now()) : timeoutMs;
}

export function killTree(child: ChildProcess | null) {
  if (!child?.pid) return;
  try { platform.killTree(child); } catch { /* already gone */ }
}

/** Obsidian's PATH may not include where the installers put the CLI, so look in the usual folders first. */
export function resolveCommand(backend: Backend, configured: string): string {
  if (configured.trim()) return configured.trim();
  for (const d of platform.binDirs()) for (const n of platform.exeNames(backend)) {
    const p = node.path().join(d, n);
    if (node.fs().existsSync(p)) return p;
  }
  return backend;
}

const childEnv = () => platform.childEnv();

let empty = "";
/**
 * An empty folder of TeX Lantern's own for the AI programs to start in: nothing of your notes (or anything else) is
 * where they look. Made once per run of Obsidian; the system's temporary folder only if it cannot be made.
 */
export function emptyDir(): string {
  if (empty && node.fs().existsSync(empty)) return empty;
  const os = node.os();
  try { empty = node.fs().mkdtempSync(node.path().join(os.tmpdir(), "tex-lantern-run-")); } catch { empty = os.tmpdir(); }
  return empty;
}

export interface RunOpts {
  backend: Backend; command: string; model: string; prompt: string;
  timeoutMs?: number;
  /** When the whole request must be over (epoch ms): a retry inside gets only what is left. */
  deadline?: number;
  /** More start flags (Codex: leaner starts, see providers/codex.ts; Claude: --effort). */
  extra?: string[];
  /** Gets a function that stops this request (it ends with Error("cancelled")). */
  onStop?: (stop: () => void) => void;
  /** Codex: plain text output instead of --json, so its header says which model it really used (the Check button). */
  plain?: boolean;
  /** The model the program says it used (Codex header), when it says. */
  onModel?: (model: string) => void;
  /** The tokens the program reported for this request (null = it reported none). */
  onUsage?: (u: TokenUsage | null) => void;
}

/** Codex versions without `--json` say so on stderr: then ask again without it (no token report). */
const noJsonFlag = (err: string) => /--json|unexpected argument|unrecognized|unknown (option|flag)/i.test(err) && !/ignore-user-config|ephemeral|reasoning/i.test(err); // a lean-start flag: providers/codex.ts steps down

/**
 * One request, one process. The prompt goes through stdin, never the command line. Both programs are asked for
 * their JSON output, which carries the real token numbers (Claude: `--output-format json`; Codex: `--json` events).
 */
export async function runOnce(o: RunOpts): Promise<string> {
  try { return await runOnceWith(o, !o.plain); } catch (e) {
    if (o.backend === "codex" && (e as Error & { noJson?: boolean }).noJson) return runOnceWith(o, false);
    throw e;
  }
}

function runOnceWith(o: RunOpts, json: boolean): Promise<string> {
  const tmpOut = node.path().join(node.os().tmpdir(), `texlantern-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`);
  const model = o.model ? (o.backend === "claude" ? ["--model", o.model] : ["-m", o.model]) : [];
  const args = o.backend === "claude"
    ? ["-p", "--output-format", json ? "json" : "text", ...model, ...(o.extra ?? []), ...CLAUDE_NO_TOOLS]
    : ["exec", "--skip-git-repo-check", "-s", "read-only", ...(o.extra ?? []), ...(json ? ["--json"] : []), "-o", tmpOut, ...model, "-"];
  const timeoutMs = timeLeft(o.timeoutMs ?? 180000, o.deadline);
  if (timeoutMs < 500) return Promise.reject(new Error("timeout"));
  return new Promise((resolve, reject) => {
    const child = platform.launch(o.command, args, { cwd: emptyDir(), env: childEnv() });
    let out = "", err = "", done = false;
    const finish = (e: Error) => { if (done) return; done = true; window.clearTimeout(timer); killTree(child); reject(e); };
    const timer = window.setTimeout(() => finish(new Error("timeout")), timeoutMs);
    o.onStop?.(() => finish(new Error("cancelled")));
    // Codex prints its errors while it keeps retrying: a model this account cannot use will not start working, stop now
    const watch = () => { if (!done && modelProblem((out + err).slice(-4000))) finish(new Error(MODEL_UNAVAILABLE)); };
    onText(child.stdout, d => { out += d; watch(); });
    onText(child.stderr, d => { err += d; watch(); });
    child.on("error", e => { if (!done) { done = true; window.clearTimeout(timer); reject(new Error(`${o.command}: ${e.message}`)); } });
    child.on("close", code => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      if (!json) { const m = /^model:\s*(\S+)/m.exec(err + "\n" + out); if (m) o.onModel?.(m[1]); }
      let text = out, usage: TokenUsage | null = null;
      if (o.backend === "claude") {
        const j = claudeJson(out);
        if (j) { text = j.text; usage = j.usage; }
      } else {
        const ev = json ? codexEvents(out) : { text: "", usage: null };
        usage = ev.usage;
        try { text = node.fs().readFileSync(tmpOut, "utf8"); node.fs().unlinkSync(tmpOut); } catch { text = ev.text || out; }
      }
      if (authProblem(text) || (code !== 0 && authProblem(err))) reject(new Error(NOT_SIGNED_IN));
      else if ((code !== 0 || text.length < 400) && modelProblem(text + "\n" + err)) reject(new Error(MODEL_UNAVAILABLE));
      else if (code !== 0 && json && o.backend === "codex" && noJsonFlag(err)) reject(Object.assign(new Error("no --json"), { noJson: true }));
      else if (code !== 0 && !text.trim()) { o.onUsage?.(usage); reject(new Error(`${node.path().basename(o.command)} exit ${code}: ${(err || out).trim().slice(-300)}`)); }
      else { o.onUsage?.(usage); resolve(text.trim()); }
    });
    child.stdin?.end(o.prompt);
  });
}

/**
 * Faster first token for the live coach: a short system prompt instead of Claude Code's long one, no tool definitions,
 * no MCP servers, no slash commands, nothing saved to disk. Still the normal subscription login (never --bare, which
 * would need an API key). If a Claude Code version rejects any of these, the caller falls back to the normal start.
 */
/**
 * How lean a kept-open process starts. 2: our own short system prompt, no tools, no MCP servers, no slash commands,
 * no saved session, and --safe-mode (none of your Claude Code plugins, hooks or CLAUDE.md: less to load, nothing
 * extra in every request). 1: the same without --safe-mode (older Claude Code). 0: plain (oldest versions).
 */
export type WarmLevel = 0 | 1 | 2;
/**
 * The floor for every start, even the plainest (0.5.3, checked against what Claude Code really sends, 2.1.353): no
 * tool that reads files, runs commands or goes on the web. Levels 1–2 have none at all (--tools ""); the oldest
 * versions, which do not know --tools, get these turned off. And every process runs in an empty folder of its own.
 */
export const CLAUDE_NO_TOOLS = ["--disallowedTools", "Read,Glob,Grep,LS,Bash,BashOutput,KillShell,Edit,MultiEdit,Write,NotebookEdit,NotebookRead,WebFetch,WebSearch,Agent,Task,TodoWrite"];
