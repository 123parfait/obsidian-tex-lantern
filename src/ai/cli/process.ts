// Talks to the local Claude Code / Codex CLI (billed to the user's subscription, not the API).
import { ChildProcess, node } from "../../platform/node";
import { platform } from "../../platform";
import { TokenUsage, claudeJson, claudeUsage, codexEvents } from "../usage";
import type { AskImage, Effort } from "../provider";

export type Backend = "claude" | "codex";

const q = (s: string) => `"${s.replace(/"/g, '\\"')}"`;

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

/** Time left until the deadline (whole request: waiting, start, fallbacks), capped by the per-try timeout. */
export function timeLeft(timeoutMs: number, deadline?: number): number {
  return deadline ? Math.min(timeoutMs, deadline - Date.now()) : timeoutMs;
}

function killTree(child: ChildProcess | null) {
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

export interface RunOpts {
  backend: Backend; command: string; model: string; prompt: string;
  cwd?: string;          // run inside the vault so the agent can read notes
  readTools?: boolean;   // let Claude read/search files (read-only)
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
  const model = o.model ? (o.backend === "claude" ? ["--model", q(o.model)] : ["-m", q(o.model)]) : [];
  const args = o.backend === "claude"
    ? ["-p", "--output-format", json ? "json" : "text", ...model, ...(o.extra ?? []), ...(o.readTools ? ["--allowedTools", q("Read,Glob,Grep")] : [])]
    : ["exec", "--skip-git-repo-check", "-s", "read-only", ...(o.extra ?? []), ...(json ? ["--json"] : []), "-o", q(tmpOut), ...model, "-"];
  const timeoutMs = timeLeft(o.timeoutMs ?? 180000, o.deadline);
  if (timeoutMs < 500) return Promise.reject(new Error("timeout"));
  return new Promise((resolve, reject) => {
    const child = node.cp().spawn(q(o.command), args, { shell: true, cwd: o.cwd ?? node.os().tmpdir(), windowsHide: true, env: childEnv() });
    let out = "", err = "", done = false;
    const finish = (e: Error) => { if (done) return; done = true; window.clearTimeout(timer); killTree(child); reject(e); };
    const timer = window.setTimeout(() => finish(new Error("timeout")), timeoutMs);
    o.onStop?.(() => finish(new Error("cancelled")));
    // Codex prints its errors while it keeps retrying: a model this account cannot use will not start working, stop now
    const watch = () => { if (!done && modelProblem((out + err).slice(-4000))) finish(new Error(MODEL_UNAVAILABLE)); };
    child.stdout?.on("data", (d: Buffer) => { out += d.toString(); watch(); });
    child.stderr?.on("data", (d: Buffer) => { err += d.toString(); watch(); });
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
const SLIM_REST = ["--tools", q(""), "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence"];
const SLIM = ["--system-prompt", q("You are an inline autocomplete engine for Markdown and LaTeX notes. Reply only with the exact JSON the user asks for. Never use tools."), ...SLIM_REST];
/** The process for deep requests (";;;"): its own short instructions, and it thinks harder (--effort, newest versions). */
const SLIM_DEEP = ["--system-prompt", q("You write careful, correct Markdown and LaTeX for a note in Obsidian. Think the problem through before you answer. Reply only with the text that goes into the note. Never use tools."), ...SLIM_REST];

/**
 * A Claude Code process kept open for the whole meeting (stream-json in and out):
 * no start-up cost per turn, the conversation stays cached, and text streams in as it is written.
 */
/** The few fields of Claude Code's stream-json lines that are read here. */
interface StreamMessage {
  type?: string;
  event?: { type?: string; delta?: { type?: string; text?: string } };
  message?: { content?: { type?: string; text?: string }[] };
  result?: unknown;
  is_error?: boolean;
}

/** One request as the line Claude Code reads (stream-json): the pictures first, then the words (it reads them best in that order). */
export function claudeLine(text: string, images: AskImage[] = []): string {
  const content = [...images.map(i => ({ type: "image", source: { type: "base64", media_type: i.mime, data: i.data } })), { type: "text", text }];
  return JSON.stringify({ type: "user", message: { role: "user", content } });
}

export class WarmClaude {
  private child: ChildProcess | null = null;
  private buf = "";
  private acc = "";
  private pending: { resolve: (t: string) => void; reject: (e: Error) => void; partial: (t: string) => void; usage?: (u: TokenUsage | null) => void } | null = null;
  private stderr = "";
  turns = 0;
  dead = false;
  /** At least one answer came back: the process started fine with these flags. */
  answered = false;
  /** Last time a request was sent (or the process started). */
  usedAt = Date.now();
  private idleWaiters: (() => void)[] = [];

  /** variant "high" = the process for deep requests. */
  constructor(private command: string, private model: string, readonly level: WarmLevel = 2, private variant = "") {}
  /**
   * Every request starts in a fresh process (the next one is started right after, so it is ready when needed): the
   * program would otherwise remember earlier requests, and discussions must not share what they know.
   */
  get maxTurns(): number { return 1; }

  get started() { return this.child !== null; }

  start() {
    this.usedAt = Date.now();
    const args = ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
      ...(this.model ? ["--model", q(this.model)] : []), ...(this.level >= 1 ? (this.variant === "high" ? SLIM_DEEP : SLIM) : []),
      ...(this.level >= 2 ? ["--safe-mode", ...(this.variant === "high" ? ["--effort", "high"] : [])] : [])];
    const child = node.cp().spawn(q(this.command), args, { shell: true, cwd: node.os().tmpdir(), windowsHide: true, env: childEnv() });
    this.child = child;
    child.stdout?.on("data", (d: Buffer) => this.onData(d.toString()));
    child.stderr?.on("data", (d: Buffer) => { this.stderr = (this.stderr + d.toString()).slice(-600); });
    const fail = (why: string) => {
      this.dead = true;
      this.pending?.reject(new Error(why));
      this.pending = null;
      this.wakeIdle();
    };
    child.on("error", e => fail(e.message));
    child.on("close", code => fail(`claude exit ${code}: ${this.stderr.trim()}`));
  }

  private onData(chunk: string) {
    this.buf += chunk;
    let nl: number;
    while ((nl = this.buf.indexOf("\n")) >= 0) {
      const line = this.buf.slice(0, nl).trim();
      this.buf = this.buf.slice(nl + 1);
      if (!line.startsWith("{")) continue;
      let m: StreamMessage;
      try { m = JSON.parse(line) as StreamMessage; } catch { continue; }
      const p = this.pending;
      if (!p) continue;
      if (m.type === "stream_event" && m.event?.type === "content_block_delta" && m.event.delta?.type === "text_delta") {
        this.acc += m.event.delta.text ?? "";
        p.partial(this.acc);
      } else if (m.type === "assistant" && !this.acc) {
        // versions without partial messages: whole message at once
        const text = (m.message?.content ?? []).filter(c => c.type === "text").map(c => c.text ?? "").join("");
        if (text) { this.acc = text; p.partial(text); }
      } else if (m.type === "result") {
        this.pending = null;
        this.answered = true;
        this.wakeIdle();
        p.usage?.(claudeUsage(m)); // this turn's own tokens (stream-json reports each turn separately)
        const final = typeof m.result === "string" && m.result ? m.result : this.acc;
        if (authProblem(final)) p.reject(new Error(NOT_SIGNED_IN));
        else if (modelProblem(final) && (m.is_error || final.length < 400)) p.reject(new Error(MODEL_UNAVAILABLE));
        else if (m.is_error) p.reject(new Error(typeof m.result === "string" ? m.result : "error"));
        else p.resolve(final);
      }
    }
  }

  get busy() { return this.pending !== null; }

  /** Resolves when the request on its way is done (at once when there is none). */
  whenIdle(): Promise<void> {
    return this.pending ? new Promise(r => this.idleWaiters.push(r)) : Promise.resolve();
  }
  private wakeIdle() { const w = this.idleWaiters; this.idleWaiters = []; w.forEach(f => f()); }

  send(text: string, partial: (t: string) => void, timeoutMs = 90000, usage?: (u: TokenUsage | null) => void, _effort?: Effort, images: AskImage[] = []): Promise<string> {
    if (!this.child) this.start();
    if (this.dead) return Promise.reject(new Error(this.stderr || "claude stopped"));
    if (this.pending) return Promise.reject(new Error("busy"));
    this.acc = "";
    this.turns++;
    this.usedAt = Date.now();
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => { this.pending = null; this.stop(); this.wakeIdle(); reject(new Error("timeout")); }, timeoutMs);
      this.pending = {
        resolve: t => { window.clearTimeout(timer); resolve(t); },
        reject: e => { window.clearTimeout(timer); reject(e); },
        partial,
        usage,
      };
      this.child!.stdin?.write(claudeLine(text, images) + "\n");
    });
  }

  stop() {
    this.dead = true;
    // A request still on its way ends now (it does not wait for the process to report that it closed)
    const p = this.pending;
    this.pending = null;
    p?.reject(new Error("stopped"));
    this.wakeIdle();
    try { this.child?.stdin?.end(); } catch { /* gone */ }
    killTree(this.child);
    this.child = null;
  }
}
