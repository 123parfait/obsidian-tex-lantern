// Command-line AIs that speak the Agent Client Protocol (ACP: JSON-RPC over the program's stdin/stdout; Gemini CLI,
// GitHub Copilot CLI, Qwen Code, OpenCode, Kimi…). TeX Lantern is a client that can do nothing for the program:
// it says it can neither read nor write files nor run a terminal, every permission the program asks for is refused,
// it gets no tool servers, and it runs in an empty folder of its own. So all it sees is what TeX Lantern sends.
// One request = one fresh session (nothing piles up); the process stays open for the next one.
import { ChildProcess, node } from "../../platform/node";
import { platform } from "../../platform";
import { NO_IMAGES, type AskImage, type Effort } from "../provider";
import type { TokenUsage } from "../usage";
import { MODEL_UNAVAILABLE, NOT_SIGNED_IN, authProblem, type WarmLevel } from "./process";
import type { WarmProc } from "./warm-pool";

/** The protocol version TeX Lantern speaks. */
export const ACP_VERSION = 1;
/** What TeX Lantern can do for the program: nothing (it never reads or changes a file, never runs a command). */
export const ACP_CLIENT = { fs: { readTextFile: false, writeTextFile: false }, terminal: false };

interface RpcMessage { id?: number | string; method?: string; params?: Record<string, unknown>; result?: unknown; error?: { code?: number; message?: string; data?: unknown } }
interface Pending { resolve(t: string): void; reject(e: Error): void; partial(t: string): void; acc: string; session?: string; cut?: boolean }

/** How a request to the program is told: what to answer to it (a permission request is always refused). */
export function answerRequest(method: string): { result?: unknown; error?: { code: number; message: string } } {
  if (method === "session/request_permission") return { result: { outcome: { outcome: "cancelled" } } };
  return { error: { code: -32601, message: "not supported by TeX Lantern" } };
}

/** The words of one ACP message block (text only; anything else adds nothing). */
const textOf = (c: unknown): string => {
  const b = c as { type?: string; text?: unknown } | null;
  return b && b.type === "text" && typeof b.text === "string" ? b.text : "";
};

/** Why a request failed, as TeX Lantern's short codes. */
export function acpError(e: { code?: number; message?: string } | undefined): Error {
  const msg = `${e?.message ?? "acp error"}`;
  if (e?.code === -32000 || /auth(entication)? required|not (logged|signed) in|login/i.test(msg) || authProblem(msg)) return new Error(NOT_SIGNED_IN);
  if (/model.{0,40}(not found|not available|unsupported|no access)/i.test(msg)) return new Error(MODEL_UNAVAILABLE);
  return new Error(msg);
}

/** A launch line: the program and its words ("gemini --acp" → gemini, ["--acp"]). Quoted parts stay whole. */
export function splitCommand(line: string): { exe: string; args: string[] } {
  const parts = line.match(/"[^"]*"|\S+/g)?.map(p => p.replace(/^"|"$/g, "")) ?? [];
  return { exe: parts[0] ?? "", args: parts.slice(1) };
}

export class AcpAgent implements WarmProc {
  private child: ChildProcess | null = null;
  private buf = "";
  private stderr = "";
  private nextId = 0;
  private calls = new Map<number, { ok(r: unknown): void; no(e: Error): void }>();
  private ready: Promise<unknown> | null = null;
  private pending: Pending | null = null;
  private idleWaiters: (() => void)[] = [];
  private images = false;
  private home = "";
  turns = 0;
  readonly maxTurns = 40;
  readonly level: WarmLevel = 2;
  dead = false;
  answered = false;
  usedAt = Date.now();

  constructor(private exe: string, private args: string[]) {}

  get started() { return this.child !== null; }
  get busy() { return this.pending !== null; }

  start() {
    this.usedAt = Date.now();
    // An empty folder of its own: nothing of yours is where it starts
    const os = node.os(), fs = node.fs();
    try { this.home = fs.mkdtempSync(node.path().join(os.tmpdir(), "tex-lantern-acp-")); } catch { this.home = os.tmpdir(); }
    const q = (s: string) => (/[\s"]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s);
    const child = node.cp().spawn(q(this.exe), this.args.map(q), { shell: true, cwd: this.home, windowsHide: true, env: platform.childEnv() });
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
    child.on("close", code => fail(`acp exit ${code}: ${this.stderr.trim()}`));
    this.ready = this.call("initialize", { protocolVersion: ACP_VERSION, clientCapabilities: ACP_CLIENT, clientInfo: { name: "tex-lantern", title: "TeX Lantern", version: "0.5" } })
      .then(r => { const caps = (r as { agentCapabilities?: { promptCapabilities?: { image?: boolean } } } | null)?.agentCapabilities; this.images = caps?.promptCapabilities?.image === true; });
    this.ready.catch(() => { /* reported by the request that waits for it */ });
  }

  private write(m: Record<string, unknown>) { try { this.child?.stdin?.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n"); } catch { /* gone */ } }
  private call(method: string, params: unknown): Promise<unknown> {
    const id = ++this.nextId;
    return new Promise((ok, no) => { this.calls.set(id, { ok, no }); this.write({ id, method, params }); });
  }

  /** Lines from the program (exported for tests through `feed`). */
  feed(chunk: string) { this.onData(chunk); }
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
        const c = this.calls.get(Number(m.id));
        this.calls.delete(Number(m.id));
        if (m.error) c?.no(acpError(m.error)); else c?.ok(m.result);
      } else if (m.id !== undefined && m.method) this.write({ id: m.id, ...answerRequest(m.method) });
      else if (m.method === "session/update") this.onUpdate(m.params ?? {});
    }
  }

  private onUpdate(p: Record<string, unknown>) {
    const cur = this.pending, u = p.update as { sessionUpdate?: string; content?: unknown } | undefined;
    if (!cur || !u || (cur.session && p.sessionId !== cur.session)) return;
    // Only its answer counts: its thinking, plans and tool calls are never shown or kept
    if (u.sessionUpdate === "agent_message_chunk") {
      const t = Array.isArray(u.content) ? u.content.map(textOf).join("") : textOf(u.content);
      if (t) { cur.acc += t; cur.partial(cur.acc); }
    }
  }

  private finish(e: Error | null, text = "") {
    const cur = this.pending;
    if (!cur) return;
    this.pending = null;
    if (e) cur.reject(e);
    else if (authProblem(text)) cur.reject(new Error(NOT_SIGNED_IN));
    else cur.resolve(text);
    const w = this.idleWaiters; this.idleWaiters = []; w.forEach(f => f());
  }

  whenIdle(): Promise<void> { return this.pending ? new Promise(r => this.idleWaiters.push(r)) : Promise.resolve(); }

  /** You cancelled: the program is told to stop this session's turn; the process stays. */
  cancel() {
    const s = this.pending?.session;
    if (s) this.write({ method: "session/cancel", params: { sessionId: s } });
    this.finish(new Error("cancelled"));
  }

  send(text: string, partial: (t: string) => void, timeoutMs = 90000, usage?: (u: TokenUsage | null) => void, _effort: Effort = "low", images: AskImage[] = []): Promise<string> {
    if (!this.child) this.start();
    if (this.dead) return Promise.reject(new Error(this.stderr || "acp stopped"));
    if (this.pending) return Promise.reject(new Error("busy"));
    this.turns++;
    this.usedAt = Date.now();
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => this.cancelWith(new Error("timeout")), timeoutMs);
      const cur: Pending = { resolve: t => { window.clearTimeout(timer); usage?.(null); resolve(t); }, reject: e => { window.clearTimeout(timer); usage?.(null); reject(e); }, partial, acc: "" };
      this.pending = cur;
      void this.run(cur, text, images).catch((e: Error) => { if (this.pending === cur) this.finish(e); });
    });
  }
  private cancelWith(e: Error) { const s = this.pending?.session; if (s) this.write({ method: "session/cancel", params: { sessionId: s } }); this.finish(e); }

  private async run(cur: Pending, text: string, images: AskImage[]) {
    await this.ready;
    if (images.length && !this.images) throw new Error(NO_IMAGES);
    const s = await this.call("session/new", { cwd: this.home, mcpServers: [] }) as { sessionId?: string };
    if (this.pending !== cur) return;
    cur.session = s.sessionId;
    const prompt = [{ type: "text", text }, ...images.map(i => ({ type: "image", mimeType: i.mime, data: i.data }))];
    const r = await this.call("session/prompt", { sessionId: cur.session, prompt }) as { stopReason?: string };
    if (this.pending !== cur) return;
    const why = r?.stopReason ?? "end_turn";
    if (why === "end_turn" || why === "max_tokens" || why === "max_turn_requests") { this.answered = true; this.finish(null, cur.acc); }
    else if (why === "cancelled") this.finish(new Error("cancelled"));
    else this.finish(new Error(why === "refusal" ? "refused" : why));
  }

  stop() {
    this.dead = true;
    this.finish(new Error("stopped"));
    try { this.child?.stdin?.end(); } catch { /* gone */ }
    if (this.child?.pid) { try { platform.killTree(this.child); } catch { /* gone */ } }
    this.child = null;
    if (this.home && this.home !== node.os().tmpdir()) { try { node.fs().rmSync(this.home, { recursive: true, force: true }); } catch { /* left for the system to clean */ } }
  }
}
