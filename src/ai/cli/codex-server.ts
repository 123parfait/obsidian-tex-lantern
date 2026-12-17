// Codex kept open in the background (`codex app-server`, JSON-RPC over stdin/stdout), like the kept-open Claude Code:
// no start-up per request. Each request is a fresh, unsaved conversation started lean: TeX Lantern's own short
// instructions instead of Codex's long agent prompt, and none of the tools a note completion never uses (commands,
// sub-agents, goals, images, web search, your MCP servers). Measured with a stand-in model server: the fixed part of a
// request fell from about 37,000 to about 3,600 characters (~10k → ~1k tokens). The pool (warm-pool.ts) makes it
// plainer, or falls back to one `codex exec` per request, when a Codex version refuses any of this.
import { ChildProcess, node } from "../../platform/node";
import { platform } from "../../platform";
import type { AskImage, Effort } from "../provider";
import type { TokenUsage } from "../usage";
import { MODEL_UNAVAILABLE, NOT_SIGNED_IN, WarmLevel, authProblem, modelProblem } from "./process";
import type { WarmProc } from "./warm-pool";

const q = (s: string) => `"${s.replace(/"/g, '\\"')}"`;

/** What every request starts with, in place of Codex's own agent instructions. */
export const CODEX_INSTRUCTIONS = "You write Markdown and LaTeX for notes in Obsidian. Reply with exactly what the user's message asks for and nothing else. Never use tools.";

/** Codex parts a note completion never uses (unknown names are only warned about by older or newer versions). */
export const CODEX_OFF: Record<string, unknown> = {
  features: Object.fromEntries(["multi_agent", "goals", "shell_tool", "unified_exec", "view_image", "apps", "plugins", "image_generation",
    "browser_use", "computer_use", "tool_suggest", "sleep_tool", "in_app_chat", "hooks"].map(f => [f, false])),
  web_search: "disabled",
  skills: { bundled: { enabled: false } },
  include_environment_context: false,
};

/** The MCP servers in your own Codex settings, by name (each is turned off for TeX Lantern's requests only). */
export function userMcpServers(): string[] {
  try {
    const home = process.env.CODEX_HOME || node.path().join(node.os().homedir(), ".codex");
    return mcpNames(node.fs().readFileSync(node.path().join(home, "config.toml"), "utf8"));
  } catch { return []; }
}
/** `[mcp_servers.name]`, `[mcp_servers."name"]` and their sub-tables → the names. */
export function mcpNames(toml: string): string[] {
  const names = new Set<string>();
  for (const m of toml.matchAll(/^\s*\[\s*mcp_servers\.(?:"([^"]+)"|([A-Za-z0-9_-]+))/gm)) names.add(m[1] ?? m[2]);
  return [...names];
}

/** How a fresh conversation starts at each level (2 = leanest; a version that refuses it gets the next one). */
export function threadParams(level: WarmLevel, model: string, cwd: string, mcp: string[]): Record<string, unknown> {
  const base: Record<string, unknown> = { ephemeral: true, sandbox: "read-only", approvalPolicy: "never", cwd, ...(model ? { model } : {}) };
  if (level >= 1) base.baseInstructions = CODEX_INSTRUCTIONS;
  if (level >= 2) base.config = { ...CODEX_OFF, ...(mcp.length ? { mcp_servers: Object.fromEntries(mcp.map(n => [n, { enabled: false }])) } : {}) };
  return base;
}

interface Pending {
  resolve(t: string): void; reject(e: Error): void; partial(t: string): void; usage?(u: TokenUsage | null): void;
  thread?: string; turn?: string; acc: string; text: string; used: TokenUsage | null;
}
interface RpcMessage { id?: number; method?: string; params?: Record<string, unknown>; result?: unknown; error?: { message?: string } }

export class WarmCodex implements WarmProc {
  private child: ChildProcess | null = null;
  private buf = "";
  private stderr = "";
  private nextId = 0;
  private calls = new Map<number, { ok(r: unknown): void; no(e: Error): void }>();
  private ready: Promise<unknown> | null = null;
  private pending: Pending | null = null;
  private idleWaiters: (() => void)[] = [];
  turns = 0;
  /** Each request is its own conversation, so nothing piles up: a fresh process only now and then. */
  readonly maxTurns = 40;
  dead = false;
  answered = false;
  usedAt = Date.now();
  /** The model Codex said it uses (from the last conversation it started). */
  usedModel = "";

  constructor(private command: string, private wanted: string, readonly level: WarmLevel = 2, private mcp: () => string[] = userMcpServers) {}

  get started() { return this.child !== null; }
  get busy() { return this.pending !== null; }

  start() {
    this.usedAt = Date.now();
    const child = node.cp().spawn(q(this.command), ["app-server"], { shell: true, cwd: node.os().tmpdir(), windowsHide: true, env: platform.childEnv() });
    this.child = child;
    child.stdout?.on("data", (d: Buffer) => this.onData(d.toString()));
    child.stderr?.on("data", (d: Buffer) => { this.stderr = (this.stderr + d.toString()).slice(-600); });
    const fail = (why: string) => {
      this.dead = true;
      for (const c of this.calls.values()) c.no(new Error(why));
      this.calls.clear();
      this.finish(new Error(why));
    };
    child.on("error", e => fail(e.message));
    child.on("close", code => fail(`codex app-server exit ${code}: ${this.stderr.trim()}`));
    this.ready = this.call("initialize", { clientInfo: { name: "tex-lantern", title: "TeX Lantern", version: "0.4" }, capabilities: null })
      .then(() => this.write({ jsonrpc: "2.0", method: "initialized" }));
    this.ready.catch(() => { /* reported by the request that waits for it */ });
  }

  private write(m: Record<string, unknown>) { try { this.child?.stdin?.write(JSON.stringify(m) + "\n"); } catch { /* gone */ } }

  private call(method: string, params: unknown): Promise<unknown> {
    const id = ++this.nextId;
    return new Promise((ok, no) => { this.calls.set(id, { ok, no }); this.write({ jsonrpc: "2.0", id, method, params }); });
  }

  private onData(chunk: string) {
    this.buf += chunk;
    let nl: number;
    while ((nl = this.buf.indexOf("\n")) >= 0) {
      const line = this.buf.slice(0, nl).trim();
      this.buf = this.buf.slice(nl + 1);
      if (!line.startsWith("{")) continue;
      let m: RpcMessage;
      try { m = JSON.parse(line) as RpcMessage; } catch { continue; }
      if (m.id !== undefined && !m.method) {
        const c = this.calls.get(m.id);
        this.calls.delete(m.id);
        if (m.error) c?.no(new Error(m.error.message ?? "error")); else c?.ok(m.result);
      } else if (m.id !== undefined && m.method) {
        // Codex asks something (an approval…): nothing here may run commands or change files
        this.write({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "not supported by TeX Lantern" } });
      } else if (m.method) this.onEvent(m.method, m.params ?? {});
    }
  }

  private onEvent(method: string, p: Record<string, unknown>) {
    const cur = this.pending;
    if (!cur || (p.threadId !== undefined && p.threadId !== cur.thread)) return;
    if (method === "item/agentMessage/delta" && typeof p.delta === "string") { cur.acc += p.delta; cur.partial(cur.acc); }
    else if (method === "item/completed") {
      const it = p.item as { type?: string; text?: unknown } | undefined;
      if (it?.type === "agentMessage" && typeof it.text === "string") cur.text = it.text;
    } else if (method === "thread/tokenUsage/updated") {
      const last = (p.tokenUsage as { last?: Record<string, number> } | undefined)?.last;
      if (last) { const cached = last.cachedInputTokens ?? 0; cur.used = { input: Math.max(0, (last.inputTokens ?? 0) - cached), output: last.outputTokens ?? 0, cache: cached }; }
    } else if (method === "error") {
      const e = p.error as { message?: string; additionalDetails?: string } | undefined;
      const said = `${e?.message ?? ""} ${e?.additionalDetails ?? ""}`;
      // Retrying would not help: stop the turn now instead of waiting for Codex to give up
      if (modelProblem(said)) { this.interrupt(); this.finish(new Error(MODEL_UNAVAILABLE)); }
      else if (signedOut(said)) { this.interrupt(); this.finish(new Error(NOT_SIGNED_IN)); }
      else if (p.willRetry === false) this.finish(new Error(said.trim() || "codex error"));
    } else if (method === "turn/completed") {
      const turn = p.turn as { status?: string; error?: { message?: string } | null } | undefined;
      const text = cur.text || cur.acc;
      if (turn?.status === "completed") { this.answered = true; this.finish(null, text); }
      else {
        const msg = turn?.error?.message ?? turn?.status ?? "codex error";
        this.finish(new Error(modelProblem(msg) ? MODEL_UNAVAILABLE : signedOut(msg) ? NOT_SIGNED_IN : msg));
      }
    }
  }

  /** End the request on its way: its answer, or why not. */
  private finish(e: Error | null, text = "") {
    const cur = this.pending;
    if (!cur) return;
    this.pending = null;
    cur.usage?.(cur.used);
    if (e) cur.reject(e);
    else if (authProblem(text)) cur.reject(new Error(NOT_SIGNED_IN));
    else cur.resolve(text);
    this.wakeIdle();
  }

  private interrupt() {
    const cur = this.pending;
    if (cur?.thread && cur.turn) void this.call("turn/interrupt", { threadId: cur.thread, turnId: cur.turn }).catch(() => { /* ended already */ });
  }

  whenIdle(): Promise<void> { return this.pending ? new Promise(r => this.idleWaiters.push(r)) : Promise.resolve(); }
  private wakeIdle() { const w = this.idleWaiters; this.idleWaiters = []; w.forEach(f => f()); }

  /** You cancelled the request on its way: its turn is stopped, the process stays for the next one. */
  cancel() { this.interrupt(); this.finish(new Error("cancelled")); }

  send(text: string, partial: (t: string) => void, timeoutMs = 90000, usage?: (u: TokenUsage | null) => void, effort: Effort = "low", images: AskImage[] = []): Promise<string> {
    if (!this.child) this.start();
    if (this.dead) return Promise.reject(new Error(this.stderr || "codex stopped"));
    if (this.pending) return Promise.reject(new Error("busy"));
    this.turns++;
    this.usedAt = Date.now();
    return new Promise((resolve, reject) => {
      // Too slow: stop this turn; the process stays for the next request
      const timer = window.setTimeout(() => { this.interrupt(); this.finish(new Error("timeout")); }, timeoutMs);
      const cur: Pending = { resolve: t => { window.clearTimeout(timer); resolve(t); }, reject: e => { window.clearTimeout(timer); reject(e); }, partial, usage, acc: "", text: "", used: null };
      this.pending = cur;
      const files = imageFiles(images);
      void this.run(cur, text, effort, files.paths).catch((e: Error) => { if (this.pending === cur) this.finish(e); }).finally(files.done);
    });
  }

  private async run(cur: Pending, text: string, effort: Effort, pictures: string[] = []) {
    await this.ready;
    const th = await this.call("thread/start", threadParams(this.level, this.wanted, node.os().tmpdir(), this.level >= 2 ? this.mcp() : [])) as { thread?: { id?: string }; model?: string };
    if (this.pending !== cur) return;
    cur.thread = th.thread?.id;
    if (th.model) this.usedModel = th.model;
    const t = await this.call("turn/start", { threadId: cur.thread, input: [{ type: "text", text, text_elements: [] }, ...pictures.map(path => ({ type: "localImage", path }))], ...(this.level >= 1 ? { effort } : {}) }) as { turn?: { id?: string } };
    if (this.pending !== cur) return;
    cur.turn = t.turn?.id;
  }

  stop() {
    this.dead = true;
    this.finish(new Error("stopped"));
    try { this.child?.stdin?.end(); } catch { /* gone */ }
    if (this.child?.pid) { try { platform.killTree(this.child); } catch { /* gone */ } }
    this.child = null;
  }
}

/**
 * Codex reads pictures from files: one that is not a file on disk yet (made smaller first) is written to the
 * temporary folder for this request and removed when it is over.
 */
export function imageFiles(images: AskImage[]): { paths: string[]; done: () => void } {
  if (!images.length) return { paths: [], done: () => {} };
  const made: string[] = [], paths: string[] = [];
  for (const [i, im] of images.entries()) {
    if (im.path) { paths.push(im.path); continue; }
    const p = node.path().join(node.os().tmpdir(), `tex-lantern-image-${Date.now()}-${i}.${im.mime.split("/")[1]}`);
    try { node.fs().writeFileSync(p, Buffer.from(im.data, "base64")); made.push(p); paths.push(p); } catch { /* left out: the prompt still names it */ }
  }
  return { paths, done: () => { for (const p of made) { try { node.fs().unlinkSync(p); } catch { /* gone */ } } } };
}

/** Codex's words for "not signed in" (its own errors, not an answer). */
const signedOut = (s: string) => /401|unauthorized|not logged in|login required|please (?:run )?codex login|sign in again/i.test(s);
