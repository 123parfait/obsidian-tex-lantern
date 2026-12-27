// The discussion layer: what each discussion remembers. Every request opens a discussion where it stands; a request
// typed right below it (no empty line between) goes on with it. A discussion remembers only its own back-and-forth
// (what was asked, what came back): discussions never share memory, the note itself is the only way between them.
// Kept in memory; deep ones are also kept on this device by discuss/history.ts (told through `changed`). No Obsidian, no editor here.

import type { KeptRound } from "./round-format";
export type { ReadPart } from "./round-format";
import { countedRounds } from "./round-count";
import { newRoundId, timeOf } from "./round-id";
import { movedSources } from "./round-merge";
import { asPut, forNote } from "./to-note";
import { OF_NUMBER } from "../core/source";

/** One round: what was asked and what came back (as it is kept, round-format.ts), and the task that asked it. */
export interface Round extends KeptRound { readonly task: number }

/** More about a round that came back. */
export interface RoundMore extends Pick<KeptRound, "asked" | "quote" | "read" | "sources" | "marks" | "loose" | "think" | "partly"> { deep?: boolean; scope?: string }

export interface Talk {
  readonly id: number;
  note: string;
  rounds: Round[];
  /** What AI read in the pictures of its last deep request (reused by later rounds; the pictures are not sent again). */
  seen: string;
  /** Its last request was a deep one (";;;"): going on with it from its box is deep as well. */
  deep: boolean;
  /** An answer came back in its box and you have not opened it since. */
  unread: boolean;
  /** The round you chose (the one "put into note" takes); left out = the newest answer. */
  pick?: number;
  /** Last time something happened in it (for letting the oldest go first). */
  usedAt: number;
  /** The 「会读」 range its last request went with (follow-ups go on with it). */
  scope?: string;
}

/** What goes back to AI from a discussion: these rounds, oldest first. gap = how many rounds right before this one stay behind; cut = the middle of its answer does; bare = it has numbers with nothing behind them. */
export interface Recall { request: string; answer: string; taken: boolean; asked?: boolean; gap?: number; cut?: boolean; bare?: boolean }

/**
 * Rounds sent back to AI: all of them while they are short together (user 12-26: after 8 short questions AI no longer
 * knew what was said in the 2nd). Past RECALL_WHOLE characters the oldest ones after the first stay behind, never the
 * first and the last few. 6,000 = about 40 short rounds; it is what is read again with every question, at most some
 * 5,000 tokens in Chinese (1,500 in English), a third of what the note itself may take.
 */
export const RECALL_LAST = 5, RECALL_WHOLE = 6000;
/** One answer sent back to AI is cut to this many characters, and all of them together to this many. */
export const RECALL_ANSWER = 3000, RECALL_TOTAL = 12000;
/** All discussions together keep about this many characters in memory; past that the oldest finished ones are let go (what is kept on this device stays). */
export const KEEP_TOTAL = 3_000_000;

/** A long answer sent back: its start and its end (the middle is left out, and says so). */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = Math.ceil(max * 0.6), tail = max - head;
  return text.slice(0, head) + "\n[…]\n" + text.slice(text.length - tail);
}

/**
 * Which rounds go back to AI, by place, oldest first (the rounds between two of them are said to be left out): the
 * first one and the newest ones, from the newest back without a hole, so that what was corrected later is never
 * missing next to the old value. As many as RECALL_WHOLE holds, at least RECALL_LAST, all together RECALL_TOTAL.
 */
export function pickRounds(rounds: readonly Pick<KeptRound, "request" | "answer">[]): number[] {
  if (!rounds.length) return [];
  const long = rounds.map(r => r.request.length + clip(r.answer, RECALL_ANSWER).length);
  let from = rounds.length, all = long[0];
  while (from > 1 && all + long[from - 1] <= (rounds.length - from < RECALL_LAST ? RECALL_TOTAL : RECALL_WHOLE)) all += long[--from];
  if (from === rounds.length && from > 1) from--; // the newest one always goes, however long
  return [0, ...rounds.map((_r, i) => i).slice(Math.max(1, from))];
}

/** Where an answer has words or numbers with nothing behind them: general knowledge, a number found nowhere, one that was compared with nothing. */
export const bareParts = (r: Pick<KeptRound, "marks" | "loose">): (readonly [number, number])[] => [...(r.marks ?? []).filter(m => OF_NUMBER.has(m.is) || m.is === "known").map(m => [m.from, m.to] as const), ...(r.loose ?? [])];
const hasBare = (r: KeptRound) => !r.asked && bareParts(r).some(([a, b]) => /\d/.test(r.answer.slice(a, b)));

const sizeOf = (t: Talk) => t.rounds.reduce((n, r) => n + r.request.length + r.answer.length, t.seen.length);

export class Talks {
  private talks = new Map<number, Talk>();
  constructor(private opts: { now?: () => number; keep?: number; busy?: (talk: number) => boolean; changed?: (talk: number) => void; stay?: (talk: number) => boolean } = {}) {}
  private told(id: number) { this.opts.changed?.(id); }

  private now() { return this.opts.now ? this.opts.now() : Date.now(); }

  get(id: number): Talk | undefined { return this.talks.get(id); }
  list(): Talk[] { return [...this.talks.values()]; }
  get size(): number { return this.talks.size; }

  /** A round came back (task = who asked it). The discussion is opened when it is its first round. Every round stays, however many there are. */
  answered(id: number, note: string, task: number, request: string, answer: string, more: RoundMore = {}) {
    let t = this.talks.get(id);
    if (!t) { t = { id, note, rounds: [], seen: "", deep: false, unread: false, usedAt: 0 }; this.talks.set(id, t); }
    t.deep = !!more.deep;
    if (more.scope) t.scope = more.scope;
    t.pick = undefined; // a new round: it is the one chosen again
    // Always later than the round before it, also when that one came from a device whose clock is ahead
    t.rounds.push({ id: newRoundId(Math.max(this.now(), ...t.rounds.map(r => timeOf(r) + 1))), task, request, answer, taken: false, ...(more.asked ? { asked: true } : {}), ...(more.quote ? { quote: more.quote } : {}), ...(more.read?.length ? { read: more.read } : {}),
      ...(more.sources?.length ? { sources: more.sources } : {}), ...(more.marks ? { marks: more.marks } : {}), ...(more.loose?.length ? { loose: more.loose } : {}), ...(more.think ? { think: more.think } : {}), ...(more.partly ? { partly: true } : {}) });
    t.usedAt = this.now();
    this.told(id);
    this.trim(id);
  }

  /** A discussion kept on this device comes back as talk `id` (its rounds now belong to task `task`; none = taken). */
  revive(id: number, note: string, task: number, from: { rounds: readonly Omit<Round, "task">[]; seen: string; pick?: number; deep: boolean }) {
    const was = this.talks.get(id)?.rounds; // brought back under its own number: a round keeps the task that asked it (Ctrl+Z goes by it)
    const t: Talk = { id, note, rounds: from.rounds.map(r => ({ ...r, task: (r.id && was?.find(x => x.id === r.id)?.task) || task })), seen: from.seen, deep: from.deep, unread: false, usedAt: this.now(), ...(from.pick !== undefined ? { pick: from.pick } : {}) };
    this.talks.set(id, t);
  }

  /** A task's answer went into the note: its last round counts as taken (the answer kept, the request line gone). */
  taken(id: number, task: number, answer?: string) {
    const t = this.talks.get(id);
    if (!t) return;
    for (let i = t.rounds.length - 1; i >= 0; i--) {
      const r = t.rounds[i];
      if (r.task !== task) continue;
      // A piece taken first: the round that is taken is the answer as it stood (what went in counts)
      if (answer === undefined || r.answer.endsWith(answer) || r.answer === answer) { r.taken = true; break; }
    }
    t.usedAt = this.now();
    this.told(id);
  }

  /** Rounds (by id) whose words stand in the note from now on, and those that do not any more: kept that way, so after a restart none is taken for an answer that still waits. */
  stands(id: number, on: readonly string[], off: readonly string[]) {
    const t = this.talks.get(id);
    if (!t) return;
    for (const r of t.rounds) if (r.id && (on.includes(r.id) || off.includes(r.id))) r.taken = on.includes(r.id);
    t.usedAt = this.now();
    this.told(id);
  }

  /** Ctrl+Z gave back a request whose answer was taken: that round is not taken any more. */
  untaken(id: number, task: number) {
    const t = this.talks.get(id);
    const r = t && [...t.rounds].reverse().find(x => x.task === task && x.taken);
    if (!r) return;
    r.taken = false;
    this.told(id);
  }

  /**
   * A task ended. Its answer went in: all its rounds stay (they led to it). It did not (cancelled, its request
   * deleted or changed): what it was told is not remembered. A discussion that has nothing left is gone.
   */
  ended(id: number, task: number) {
    const t = this.talks.get(id);
    if (!t) return;
    if (!t.rounds.some(r => r.task === task && r.taken)) t.rounds = t.rounds.filter(r => r.task !== task);
    // A new discussion in a tab (`stay`) stays while it has nothing yet: its first question may simply be asked again
    if (!t.rounds.length && !this.opts.stay?.(id)) this.talks.delete(id);
    this.told(id);
  }

  /** What a discussion sends back to AI: every round while they are short, else the first and the newest ones, each cut short, all together capped (said = what is sent for an answer instead of just its words). */
  recall(id: number, skip?: (r: Round) => boolean, said?: (r: Round, answer: string) => string): Recall[] {
    const t = this.talks.get(id);
    if (!t) return [];
    const rounds = countedRounds(t.rounds).filter(r => !skip?.(r));
    if (!rounds.length) return [];
    const at = pickRounds(rounds);
    const out: Recall[] = at.map((k, i) => {
      const r = rounds[k], gap = i ? k - at[i - 1] - 1 : 0;
      return { request: r.request, answer: said?.(r, clip(r.answer, RECALL_ANSWER)) ?? clip(r.answer, RECALL_ANSWER), taken: r.taken, ...(r.asked ? { asked: true } : {}), ...(r.answer.length > RECALL_ANSWER ? { cut: true } : {}), ...(hasBare(r) ? { bare: true } : {}), ...(gap ? { gap } : {}) };
    });
    // Still too long all together (the first and the newest one always go): the first one is cut shorter
    const size = out.reduce((n, r) => n + r.request.length + r.answer.length, 0);
    const first = size > RECALL_TOTAL ? clip(out[0].answer, Math.max(200, RECALL_TOTAL - size + out[0].answer.length)) : out[0].answer;
    if (first !== out[0].answer) out[0] = { ...out[0], answer: first, cut: true }; // (long questions alone cut nothing)
    return out;
  }

  /** Which round is chosen: the one you picked, else the newest answer (-1 = it has no answer yet). */
  picked(id: number): number {
    const t = this.talks.get(id);
    if (!t) return -1;
    if (t.pick !== undefined && t.rounds[t.pick] && !t.rounds[t.pick].asked) return t.pick;
    for (let i = t.rounds.length - 1; i >= 0; i--) if (!t.rounds[i].asked) return i;
    return -1;
  }
  /** Choose a round (an answer, never a question of AI's). */
  pick(id: number, index: number): boolean {
    const t = this.talks.get(id);
    if (!t || !t.rounds[index] || t.rounds[index].asked) return false;
    t.pick = index;
    this.told(id);
    return true;
  }

  /** An answer came back in the box of a discussion (not at a request line): said on its line until you open it. */
  unread(id: number, on: boolean) { const t = this.talks.get(id); if (t) t.unread = on; }

  /** AI read pictures for a deep request of this discussion: kept for its later rounds (the newest reading replaces the older). */
  saw(id: number, seen: string) { const t = this.talks.get(id); if (t && seen) { t.seen = clip(seen, RECALL_ANSWER); this.told(id); } }
  seenIn(id: number): string { return this.talks.get(id)?.seen ?? ""; }

  /** The answer taken last in a discussion, as it went into the note (to find it again when that is opened again), or "". */
  lastTaken(id: number): string {
    const t = this.talks.get(id);
    for (let i = (t?.rounds.length ?? 0) - 1; i >= 0; i--) if (t?.rounds[i].taken && !t.rounds[i].asked) return asPut(t.rounds[i]);
    return "";
  }

  /** The round of a task that gave this answer (what it rests on), and that answer as it goes into a note. */
  roundOf(id: number, task: number, answer: string): Round | undefined { return this.talks.get(id)?.rounds.find(r => r.task === task && !r.asked && r.answer === answer); }
  forNote(id: number, task: number, answer: string): string { return forNote(answer, this.roundOf(id, task, answer) ?? { answer }); }

  inNote(note: string): Talk[] { return this.list().filter(t => t.note === note); }
  remove(id: number) { this.talks.delete(id); }
  moved(from: string, to: string) {
    for (const t of this.talks.values()) { if (t.note === from) t.note = to; const r = movedSources(t.rounds, from, to); if (r) t.rounds = t.rounds.map((x, i) => ({ ...r[i], task: x.task })); }
  }
  deleted(note: string) { for (const t of this.list()) if (t.note === note) this.talks.delete(t.id); }
  clear() { this.talks.clear(); }

  /**
   * Too much kept: the discussions untouched longest go first. Never one still at work (a request running or
   * waiting, an answer not taken yet): those are not finished. Never the one just used, however long it is.
   */
  private trim(used: number) {
    const keep = this.opts.keep ?? KEEP_TOTAL;
    let total = 0;
    for (const t of this.talks.values()) total += sizeOf(t);
    if (total <= keep) return;
    for (const t of this.list().sort((a, b) => a.usedAt - b.usedAt)) {
      if (total <= keep) return;
      if (t.id === used || this.opts.busy?.(t.id)) continue;
      total -= sizeOf(t);
      this.talks.delete(t.id);
    }
  }
}
