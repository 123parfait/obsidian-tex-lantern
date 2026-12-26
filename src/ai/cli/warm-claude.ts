// A Claude Code process kept open (stream-json in and out): no start-up cost per turn, the conversation stays cached,
// and text streams in as it is written. One-shot runs and the shared helpers are in process.ts.
import { ChildProcess } from "../../platform/node";
import { platform } from "../../platform";
import { TokenUsage, claudeUsage } from "../usage";
import type { AskImage, Effort } from "../provider";
import { onText } from "./on-text";
import { CLAUDE_NO_TOOLS, MODEL_UNAVAILABLE, NOT_SIGNED_IN, type WarmLevel, authProblem, emptyDir, killTree, modelProblem } from "./process";

const SLIM_REST = ["--tools", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence"];
const SLIM = ["--system-prompt", "You are an inline autocomplete engine for Markdown and LaTeX notes. Reply only with the exact JSON the user asks for. Never use tools.", ...SLIM_REST];
/** The process for deep requests (";;;"): its own short instructions, and it thinks harder (--effort, newest versions). */
const SLIM_DEEP = ["--system-prompt", "You write careful, correct Markdown and LaTeX for a note in Obsidian. Think the problem through before you answer. Reply only with the text that goes into the note. Never use tools.", ...SLIM_REST];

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
      ...(this.model ? ["--model", this.model] : []), ...(this.level >= 1 ? (this.variant === "high" ? SLIM_DEEP : SLIM) : []),
      ...(this.level >= 2 ? ["--safe-mode", ...(this.variant === "high" ? ["--effort", "high"] : [])] : []), ...(this.level === 0 ? CLAUDE_NO_TOOLS : [])];
    const child = platform.launch(this.command, args, { cwd: emptyDir(), env: platform.childEnv() });
    this.child = child;
    onText(child.stdout, d => this.onData(d));
    onText(child.stderr, d => { this.stderr = (this.stderr + d).slice(-600); });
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
