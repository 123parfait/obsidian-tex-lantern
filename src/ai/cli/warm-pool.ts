// The kept-open Claude Code process: started before it is needed, swapped for a fresh one every few requests (so
// earlier turns are not sent again and again), stopped after a long idle time, and made leaner — or given up for
// one-shot calls — when this Claude Code version refuses its start flags. No Obsidian here: tests use fake processes.
import type { TokenUsage } from "../usage";
import type { WarmLevel } from "./process";

/** What the pool needs of a process (WarmClaude in process.ts). */
export interface WarmProc {
  readonly level: WarmLevel;
  readonly turns: number;
  readonly dead: boolean;
  readonly answered: boolean;
  readonly busy: boolean;
  readonly started: boolean;
  readonly usedAt: number;
  /** Requests before a fresh process takes over (default MAX_TURNS). */
  readonly maxTurns?: number;
  /** The model the program said it uses, when it says. */
  readonly usedModel?: string;
  start(): void;
  send(text: string, partial: (t: string) => void, timeoutMs?: number, usage?: (u: TokenUsage | null) => void): Promise<string>;
  whenIdle(): Promise<void>;
  stop(): void;
}

export interface PoolAsk {
  command: string;
  model: string;
  prompt: string;
  timeoutMs: number;
  onUsage?: (u: TokenUsage | null) => void;
  /** The answer so far, while it is being written. */
  onPartial?: (text: string) => void;
  /** Wait for a request already on its way instead of refusing with "busy" (requests you asked for yourself). */
  queue?: boolean;
  /** When the whole request must be over (epoch ms), waiting in line included. */
  deadline?: number;
}

/** Requests per process before a fresh one takes over (keeps every request around 1k tokens). */
export const MAX_TURNS = 3;
/** A process unused this long is stopped (it is started again when you write). */
export const IDLE_MS = 15 * 60_000;

export class WarmPool {
  private proc: WarmProc | null = null;
  private key = "";
  /** Per program + model: how lean a process may start; -1 = kept-open processes don't work there (one-shot calls). */
  private levels = new Map<string, WarmLevel | -1>();

  constructor(private make: (command: string, model: string, level: WarmLevel) => WarmProc, private now = () => Date.now()) {}

  levelFor(command: string, model: string): WarmLevel | -1 { return this.levels.get(command + "|" + model) ?? 2; }

  private get(command: string, model: string): WarmProc | null {
    const key = command + "|" + model, level = this.levelFor(command, model);
    if (level < 0) return null;
    const p = this.proc;
    if (p && (p.dead || this.key !== key || p.level !== level)) { p.stop(); this.proc = null; }
    if (!this.proc) { this.proc = this.make(command, model, level as WarmLevel); this.key = key; }
    return this.proc;
  }

  /** Have a process started and waiting (sends nothing, costs no quota). */
  warmUp(command: string, model: string) {
    const p = this.get(command, model);
    if (p && !p.started) p.start();
  }

  /** Stop a process nobody used for a long time. True while one is still open (worth checking again later). */
  sweep(): boolean {
    const p = this.proc;
    if (p && p.started && !p.busy && this.now() - p.usedAt > IDLE_MS) { p.stop(); this.proc = null; }
    return !!this.proc?.started;
  }

  /**
   * One request through the kept-open process. null = none can be used here: send a one-shot call instead.
   * warm = the process was already running before this request (no start-up wait).
   */
  async ask(o: PoolAsk): Promise<{ reply: string; warm: boolean; model?: string } | null> {
    let p = this.get(o.command, o.model);
    if (!p) return null;
    if (p.busy) {
      if (!o.queue) throw new Error("busy");
      await p.whenIdle();
      // Waited too long in line: the time is up, do not send it late
      if (o.deadline && Date.now() > o.deadline - 500) throw new Error("timeout");
      p = this.get(o.command, o.model);
      if (!p) return null;
      if (p.busy) throw new Error("busy");
    }
    const warm = p.started;
    try {
      const left = o.deadline ? Math.min(o.timeoutMs, o.deadline - Date.now()) : o.timeoutMs;
      const reply = await p.send(o.prompt, o.onPartial ?? (() => { /* whole answer only */ }), left, o.onUsage);
      // A fresh process takes over after a few requests, started right away so the next one finds it ready
      if (p.turns >= (p.maxTurns ?? MAX_TURNS) && this.proc === p) { p.stop(); this.proc = this.make(o.command, o.model, p.level); this.proc.start(); }
      return { reply, warm, model: p.usedModel };
    } catch (e) {
      const msg = (e as Error).message;
      // Not signed in, a model this account cannot use, or too slow: a one-shot call would not do better (and would double the wait)
      if (msg === "NOT_SIGNED_IN" || msg === "MODEL_UNAVAILABLE" || msg === "timeout" || msg === "busy") throw e;
      // It stopped before ever answering: this Claude Code refuses these start flags → one step leaner next time
      if (!p.answered) this.levels.set(o.command + "|" + o.model, (p.level - 1) as WarmLevel | -1);
      return null;
    }
  }

  stop() { this.proc?.stop(); this.proc = null; }
}
