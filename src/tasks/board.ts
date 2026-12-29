// The queue layer: the list of AI tasks and who runs when (how many at once, quick before deep, cancelling). It does
// not keep what the answers are: that is the discussion layer's (discuss/rounds.ts), told through `settle`.
// Nothing here polls: it only acts when a task is added, ends or is cancelled, and with no tasks it holds nothing
// and runs nothing. No Obsidian, no editor.
import type { Mark, Source } from "../core/source";
import type { Stand } from "../core/stand";
import { Limits, MAX_DEEP, MAX_RUNNING, NextRound, Task, TaskEnd, TaskSpec, Think, ThinkPick } from "./types";

/** How often quick tasks may go before a waiting deep one. */
const DEEP_PASSED = 2;

/** Handed to the code that really asks the AI. */
export interface RunHandle {
  /** The answer so far (shown while it is written). */
  partial(text: string): void;
  /** True once the task was cancelled: stop, and whatever comes back is dropped. */
  cancelled(): boolean;
  /** Called at once when the task is cancelled (to stop the request itself). */
  onCancel(fn: () => void): void;
  /** The answer about to be handed over is not whole: it got too long and only its whole pieces are left. */
  short(): void;
  /** More about the answer about to be handed over (what was read in pictures; that it is a question back). */
  also(more: AnswerMore): void;
}

/** More about an answer: what AI read in the pictures, and whether it asked back instead of answering. */
export interface AnswerMore { seen?: string; asked?: boolean; /** What it lacks from other notes (its key words). */ need?: string; /** What it left out because it was not there (context/missing.ts). */ lacks?: string;
  /** What it rests on, compared with what was sent (services/task-check.ts); none = it was not compared. */ sources?: Source[]; marks?: Mark[]; /** A source was asked for: what the documents say of your text. */ stands?: Stand[];
  /** Where numbers stand that AI gave when nothing went along to compare with. */ loose?: [number, number][];
  /** 思考: what was chosen for it and what it was really asked with (";;;" only). */ think?: { chosen: ThinkPick; used: Think };
  /** Earlier rounds that went along (their ids), and which of them beyond the first and the last few; how many of your requests for the table or drawing did. */ along?: readonly string[]; brought?: readonly string[]; /** Rounds of which only your own words went. */ lines?: readonly string[]; rules?: number }

/** Asks the AI for one task; resolves with the answer, rejects with an Error whose message is a short code. */
export type Runner = (task: Task, handle: RunHandle) => Promise<string>;

export interface BoardOptions {
  run: Runner;
  /** An answer came back for a task (short = only its whole pieces were kept): the discussion keeps it. */
  settle: (task: Task, answer: string, short: boolean, more: AnswerMore) => void;
  /** A task changed (state, answer so far, version) or was removed. */
  changed?: (task: Task, removed: boolean) => void;
  /** A request ended, for the usage numbers. */
  ended?: (task: Task, how: TaskEnd, ms: number) => void;
  now?: () => number;
  /** How many may run at once (read each time a place is looked for, so a changed setting counts at once). */
  limits?: () => Limits;
}

interface Running { cancelled: boolean; stop: (() => void)[]; short?: boolean; more: AnswerMore }

export class TaskBoard {
  private tasks = new Map<number, Task>();
  private running = new Map<number, Running>();
  private nextId = 1;
  private stopped = false;
  private passed = new Map<number, number>(); // deep task waiting → how often a quick one went before it
  constructor(private opts: BoardOptions) {}

  private now() { return this.opts.now ? this.opts.now() : Date.now(); }
  private tell(t: Task, removed = false) { this.opts.changed?.(t, removed); }

  get(id: number): Task | undefined { return this.tasks.get(id); }
  /** Every task, in the order they were sent. */
  list(): Task[] { return [...this.tasks.values()]; }
  /** The tasks of one note. */
  inNote(note: string): Task[] { return this.list().filter(t => t.note === note); }
  get size(): number { return this.tasks.size; }

  /** A new task: it starts at once when a place is free, else it waits in line. */
  add(spec: TaskSpec): Task {
    const id = this.nextId++;
    const t: Task = { ...spec, paths: [spec.note], id, talk: spec.talk ?? id, asking: spec.request, asked: "", state: "queued", partial: "", versions: [], shown: 0, cut: "", error: "", round: 0, askedAt: this.now(), startedAt: 0 };
    this.tasks.set(t.id, t);
    this.tell(t);
    this.pump();
    return t;
  }

  /**
   * A finished task brought back (a discussion kept on this device, its request line still in the note): it waits
   * with its answers, as it did before Obsidian was closed. Nothing is sent.
   */
  revive(spec: TaskSpec, versions: readonly string[], paths: readonly string[]): Task {
    const id = this.nextId++;
    const t: Task = { ...spec, paths: [...new Set([spec.note, ...paths])], id, talk: id, asking: spec.request, asked: "", state: "ready", partial: "", versions: [...versions], shown: Math.max(0, versions.length - 1), cut: "", error: "", round: Math.max(0, versions.length - 1), askedAt: this.now(), startedAt: 0 };
    this.tasks.set(t.id, t);
    this.tell(t);
    return t;
  }

  /** A task taken a moment ago is back as it was (Ctrl+Z gave back its request): ready, with the answers it had. */
  putBack(t: Task): boolean {
    if (this.tasks.has(t.id) || t.state !== "ready") return false;
    this.tasks.set(t.id, t);
    this.tell(t);
    return true;
  }

  /**
   * Ask again for a task: a failed one (try again, the same request), or a finished one with a change asked for on
   * its answer (next = what to send this time). The answers it already has stay.
   */
  again(id: number, next?: NextRound): boolean {
    const t = this.tasks.get(id);
    if (!t || t.state === "queued" || t.state === "running") return false;
    if (next) { t.mode = next.mode; t.prompt = next.prompt; t.source = next.source; t.asking = next.request; t.quote = next.quote; t.sent = next.sent ?? t.sent; t.partly = next.partly ?? t.partly; t.selected = next.selected ?? t.selected; t.fresh = next.fresh; t.round++; }
    t.state = "queued"; t.error = ""; t.partial = "";
    this.tell(t);
    this.pump();
    return true;
  }

  /**
   * Give up the change being worked on (or waiting in line) for a task that already has an answer (or a question
   * AI asked you): the request is stopped and what it had is back. False when there is nothing earlier (then cancelling removes the task).
   */
  back(id: number): boolean {
    const t = this.tasks.get(id);
    if (!t || (!t.versions.length && !t.asked) || (t.state !== "queued" && t.state !== "running")) return false;
    this.halt(t);
    t.state = "ready"; t.partial = ""; t.error = "";
    this.tell(t);
    this.pump();
    return true;
  }

  /** Take the task away: you cancelled it, deleted its request, or took its answer. A running request is stopped. */
  remove(id: number): boolean {
    const t = this.tasks.get(id);
    if (!t) return false;
    this.tasks.delete(id);
    this.passed.delete(id);
    this.halt(t);
    this.tell(t, true);
    this.pump();
    return true;
  }

  /** Stop the request a task has on its way (if any): whatever comes back later is dropped. */
  private halt(t: Task) {
    const r = this.running.get(t.id);
    if (!r) return;
    r.cancelled = true;
    this.running.delete(t.id);
    for (const fn of r.stop) { try { fn(); } catch { /* stopping must never break the editor */ } }
    this.opts.ended?.(t, "cancelled", this.now() - t.startedAt);
  }

  /** The limits changed (settings): waiting tasks start now if there is room for them. */
  recheck() { this.pump(); }

  /** Something about a task changed outside the queue (its shown version, a piece taken): tell the editors. */
  touch(id: number) { const t = this.tasks.get(id); if (t) this.tell(t); }

  /** The note was renamed: its tasks go with it. */
  moved(from: string, to: string) {
    for (const t of this.tasks.values()) {
      if (t.note === from) t.note = to;
      if (t.paths.includes(from) && !t.paths.includes(to)) t.paths.push(to);
    }
  }

  /** How many requests run now, and how many of them are deep. */
  load(): { running: number; deep: number; queued: number } {
    let deep = 0, queued = 0;
    for (const id of this.running.keys()) if (this.tasks.get(id)?.mode === "deep") deep++;
    for (const t of this.tasks.values()) if (t.state === "queued") queued++;
    return { running: this.running.size, deep, queued };
  }

  /**
   * Start waiting tasks while places are free. Quick ones go first (oldest first): they are short and you wait for
   * them while writing. A deep one waits while another deep one runs, and goes first once quick ones have passed it
   * twice, so it is never left waiting for ever. A request waits while an earlier one of its own discussion is not
   * back yet: it may build on that answer.
   */
  private pump() {
    if (this.stopped) return;
    const max = this.opts.limits?.() ?? { total: MAX_RUNNING, deep: MAX_DEEP };
    while (this.running.size < max.total) {
      let quick: Task | undefined, deep: Task | undefined;
      const deepFree = this.load().deep < max.deep;
      for (const t of this.tasks.values()) {
        if (t.state !== "queued" || this.waitsInTalk(t)) continue;
        if (t.mode === "deep") { if (deepFree && !deep) deep = t; } else if (!quick) quick = t;
      }
      if (deep && (!quick || (this.passed.get(deep.id) ?? 0) >= DEEP_PASSED)) this.start(deep);
      else if (quick) {
        if (deep && deep.id < quick.id) this.passed.set(deep.id, (this.passed.get(deep.id) ?? 0) + 1);
        this.start(quick);
      } else return;
    }
  }

  /** An earlier request of the same discussion is still waiting or running. */
  private waitsInTalk(t: Task): boolean {
    for (const u of this.tasks.values()) if (u.id < t.id && u.talk === t.talk && (u.state === "queued" || u.state === "running")) return true;
    return false;
  }

  /** A request of this discussion is waiting, running, or has an answer not taken yet. */
  busy(talk: number): boolean {
    for (const t of this.tasks.values()) if (t.talk === talk) return true;
    return false;
  }

  private start(t: Task) {
    this.passed.delete(t.id);
    const r: Running = { cancelled: false, stop: [], more: {} };
    this.running.set(t.id, r);
    t.state = "running"; t.startedAt = this.now();
    this.tell(t);
    const handle: RunHandle = {
      partial: text => { if (!r.cancelled && t.state === "running" && text !== t.partial) { t.partial = text; this.tell(t); } },
      cancelled: () => r.cancelled,
      onCancel: fn => { if (r.cancelled) fn(); else r.stop.push(fn); },
      short: () => { r.short = true; },
      also: more => { Object.assign(r.more, more); },
    };
    let p: Promise<string>;
    try { p = this.opts.run(t, handle); } catch (e) { p = Promise.reject(e instanceof Error ? e : new Error(String(e))); }
    p.then(answer => this.finish(t, r, answer, ""), (e: unknown) => this.finish(t, r, "", e instanceof Error ? e.message : String(e)));
  }

  private finish(t: Task, r: Running, answer: string, error: string) {
    if (r.cancelled || this.running.get(t.id) !== r) return; // cancelled meanwhile: whatever came back is dropped
    this.running.delete(t.id);
    t.partial = "";
    if (!error && !answer.trim()) error = "empty";
    if (error) {
      t.error = error;
      // A new request on an answer you already have failed: the answer stays, nothing is lost
      t.state = t.versions.length ? "ready" : "failed";
    } else {
      this.opts.settle(t, answer, !!r.short, r.more);
      t.error = "";
      t.state = "ready";
    }
    this.opts.ended?.(t, error ? "failed" : "done", this.now() - t.startedAt);
    this.tell(t);
    this.pump();
  }

  /** Plugin off: stop every request and forget every task. */
  stop() {
    this.stopped = true;
    for (const id of [...this.tasks.keys()]) this.remove(id);
  }
}
