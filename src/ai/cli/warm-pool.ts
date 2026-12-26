// The kept-open AI processes: started before they are needed, swapped for a fresh one every few requests (so
// earlier turns are not sent again and again), stopped after a long idle time, and made leaner — or given up for
// one-shot calls — when the program refuses its start flags. Usually there is one process. A second one is opened
// only while two AI tasks run at the same time, or for a deep request, and it is closed soon after it falls idle.
// No Obsidian here: tests use fake processes.
import type { AskImage, Effort } from "../provider";
import type { TokenUsage } from "../usage";
import { noteTrouble } from "../../platform/trouble";
import type { WarmLevel } from "./process";

/** What the pool needs of a process (WarmClaude in process.ts, WarmCodex in codex-server.ts). */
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
  send(text: string, partial: (t: string) => void, timeoutMs?: number, usage?: (u: TokenUsage | null) => void, effort?: Effort, images?: AskImage[]): Promise<string>;
  /** End the request on its way and keep the process, where the program can do that (else the process is stopped). */
  cancel?(): void;
  whenIdle(): Promise<void>;
  stop(): void;
}

export interface PoolAsk {
  command: string;
  model: string;
  prompt: string;
  images?: AskImage[];
  timeoutMs: number;
  onUsage?: (u: TokenUsage | null) => void;
  /** The answer so far, while it is being written. */
  onPartial?: (text: string) => void;
  /** Wait for a request already on its way instead of refusing with "busy" (requests you asked for yourself). */
  queue?: boolean;
  /** When the whole request must be over (epoch ms), waiting in line included. */
  deadline?: number;
  /** How hard to think, for programs that take it with each request. */
  effort?: Effort;
  /** A process of its own kind (started with other flags): part of what tells processes apart. */
  variant?: string;
  /** How many processes may be open at once for this request (default: the pool's own size). */
  lanes?: number;
  /** An AI task: may run next to another request, in a second process. */
  parallel?: boolean;
  /** Gets a function that stops this request (you cancelled the task). */
  onStop?: (stop: () => void) => void;
}

/** Requests per process before a fresh one takes over (keeps every request around 1k tokens). */
export const MAX_TURNS = 3;
/** A process unused this long is stopped (it is started again when you write). */
export const IDLE_MS = 15 * 60_000;
/** A second process (two tasks at once, a deep request) is stopped much sooner. */
export const EXTRA_IDLE_MS = 2 * 60_000;
/** This many processes at the same time when nothing else is said; never more than MAX_LANES, whatever is asked. */
export const LANES = 2, MAX_LANES = 3;

interface Lane { proc: WarmProc; key: string; base: string; extra: boolean }

export class WarmPool {
  private lanes: Lane[] = [];
  /** Per program + model: how lean a process may start; -1 = kept-open processes don't work there (one-shot calls). */
  private levels = new Map<string, WarmLevel | -1>();

  constructor(private make: (command: string, model: string, level: WarmLevel, variant: string) => WarmProc, private now = () => Date.now(), private size = LANES) {}

  levelFor(command: string, model: string): WarmLevel | -1 { return this.levels.get(command + "|" + model) ?? 2; }

  private drop(l: Lane) { l.proc.stop(); this.lanes = this.lanes.filter(x => x !== l); }

  /**
   * The process for a request: an idle one of the same kind, else a new one while there is room (a second one only
   * for `parallel` requests), else an idle one of another kind is replaced. "busy" = all taken; null = kept-open
   * processes don't work here.
   */
  private lane(command: string, model: string, variant: string, parallel: boolean, size = this.size): Lane | "busy" | null {
    const base = command + "|" + model, key = base + "|" + variant, at = this.levelFor(command, model);
    if (at < 0) return null;
    const level = at as WarmLevel;
    for (const l of [...this.lanes]) if (l.proc.dead || (l.base === base && l.proc.level !== level)) this.drop(l);
    // A request that is not a task waits for the one on its way, as before
    if (!parallel && this.lanes.some(l => l.proc.busy)) return "busy";
    const same = this.lanes.find(l => l.key === key && !l.proc.busy);
    if (same) return same;
    // The first process stays open for a long time; any other one (a second, or one for deep requests) only briefly
    const fresh = (but: Lane | null): Lane => ({ proc: this.make(command, model, level, variant), key, base,
      extra: variant !== "" || this.lanes.some(l => l !== but && !l.extra) });
    if (this.lanes.length < size && (parallel || !this.lanes.length)) { const l = fresh(null); this.lanes.push(l); return l; }
    // No room for one more: it takes the place of an idle process of another kind
    const idle = this.lanes.find(l => !l.proc.busy);
    if (!idle) return "busy";
    const l = fresh(idle);
    idle.proc.stop();
    this.lanes[this.lanes.indexOf(idle)] = l;
    return l;
  }

  /** Have a process started and waiting (sends nothing, costs no quota). Nothing new while one is at work. */
  warmUp(command: string, model: string) {
    const l = this.lane(command, model, "", false);
    if (!l || l === "busy" || l.proc.started) return;
    // Refused before it ran (platform/launch.ts): nothing is waiting then, and the next request says what is wrong
    try { l.proc.start(); } catch (e) { noteTrouble("warm-start", e); this.drop(l); }
  }

  /** Stop processes nobody used for a long time. True while one is still open (worth checking again later). */
  sweep(): boolean {
    for (const l of [...this.lanes]) {
      const p = l.proc;
      if (p.started && !p.busy && this.now() - p.usedAt > (l.extra ? EXTRA_IDLE_MS : IDLE_MS)) this.drop(l);
    }
    return this.lanes.some(l => l.proc.started);
  }

  /**
   * One request through a kept-open process. null = none can be used here: send a one-shot call instead.
   * warm = the process was already running before this request (no start-up wait).
   */
  async ask(o: PoolAsk): Promise<{ reply: string; warm: boolean; model?: string } | null> {
    const variant = o.variant ?? "", parallel = !!o.parallel;
    let stopped = false, over = false, running: Lane | null = null;
    // Cancelled: the request ends now. A program that can end one request keeps its process; else the process goes
    o.onStop?.(() => {
      if (over || stopped) return;
      stopped = true;
      const l = running;
      if (!l) return;
      if (l.proc.cancel) l.proc.cancel(); else this.drop(l);
    });
    const size = Math.min(MAX_LANES, Math.max(1, o.lanes ?? this.size));
    let l = this.lane(o.command, o.model, variant, parallel, size);
    if (!l) return null;
    // All taken: it waits for one to be free (another waiting request may get there first: then it waits again)
    while (l === "busy") {
      if (!o.queue) throw new Error("busy");
      await Promise.race(this.lanes.filter(x => x.proc.busy).map(x => x.proc.whenIdle()));
      if (stopped) throw new Error("cancelled");
      // Waited too long in line: the time is up, do not send it late
      if (o.deadline && Date.now() > o.deadline - 500) throw new Error("timeout");
      l = this.lane(o.command, o.model, variant, parallel, size);
      if (!l) return null;
    }
    if (stopped) throw new Error("cancelled");
    const lane = l, p = lane.proc;
    running = lane;
    const warm = p.started;
    try {
      const left = o.deadline ? Math.min(o.timeoutMs, o.deadline - Date.now()) : o.timeoutMs;
      const reply = await p.send(o.prompt, o.onPartial ?? (() => { /* whole answer only */ }), left, o.onUsage, o.effort, o.images);
      if (stopped) throw new Error("cancelled");
      // A fresh process takes over after a few requests, started right away so the next one finds it ready
      // (a second process is just closed: it comes back when it is needed)
      if (p.turns >= (p.maxTurns ?? MAX_TURNS) && this.lanes.includes(lane) && lane.proc === p) {
        if (lane.extra) this.drop(lane);
        else { p.stop(); lane.proc = this.make(o.command, o.model, p.level, variant); lane.proc.start(); }
      }
      return { reply, warm, model: p.usedModel };
    } catch (e) {
      if (stopped) throw new Error("cancelled"); // not a failure, and no reason to start plainer next time
      const msg = (e as Error).message;
      // Not signed in, a model this account cannot use, or too slow: a one-shot call would not do better (and would double the wait)
      if (msg === "NOT_SIGNED_IN" || msg === "MODEL_UNAVAILABLE" || msg === "timeout" || msg === "busy") throw e;
      // It stopped before ever answering: this program refuses these start flags → one step leaner next time
      if (!p.answered) this.levels.set(o.command + "|" + o.model, (p.level - 1) as WarmLevel | -1);
      return null;
    } finally { over = true; }
  }

  stop() { for (const l of this.lanes) l.proc.stop(); this.lanes = []; }
}
