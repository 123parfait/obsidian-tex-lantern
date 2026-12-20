// The discussion layer: what each discussion remembers. Every request opens a discussion where it stands; a request
// typed right below it (no empty line between) goes on with it. A discussion remembers only its own back-and-forth
// (what was asked, what came back): discussions never share memory, the note itself is the only way between them.
// Kept in memory; deep ones are also kept on this device by discuss/history.ts (told through `changed`). No Obsidian, no editor here.

/** One round: what was asked and what came back. */
export interface Round {
  /** The task that asked it. */
  readonly task: number;
  readonly request: string;
  readonly answer: string;
  /** Its answer went into the note. */
  taken: boolean;
  /** AI asked back instead of answering (`answer` is its question). */
  asked?: boolean;
  /** The part of the discussion that was pointed at with this question. */
  quote?: string;
}

/** More about a round that came back. */
export interface RoundMore { asked?: boolean; deep?: boolean; quote?: string }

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
}

/** What goes back to AI from a discussion: these rounds, oldest first. */
export interface Recall { request: string; answer: string; taken: boolean; asked?: boolean }

/** Rounds a discussion keeps (the first one always stays: it says what the discussion is about). */
export const MAX_ROUNDS = 10;
/** Rounds sent back to AI: the first one and the last few. */
export const RECALL_LAST = 5;
/** One answer sent back to AI is cut to this many characters, and all of them together to this many. */
export const RECALL_ANSWER = 3000, RECALL_TOTAL = 12000;
/** All discussions together keep about this many characters; past that the oldest finished ones are let go. */
export const KEEP_TOTAL = 300_000;

/** A long answer sent back: its start and its end (the middle is left out, and says so). */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = Math.ceil(max * 0.6), tail = max - head;
  return text.slice(0, head) + "\n[…]\n" + text.slice(text.length - tail);
}

const sizeOf = (t: Talk) => t.rounds.reduce((n, r) => n + r.request.length + r.answer.length, t.seen.length);

export class Talks {
  private talks = new Map<number, Talk>();
  constructor(private opts: { now?: () => number; keep?: number; busy?: (talk: number) => boolean; changed?: (talk: number) => void } = {}) {}
  private told(id: number) { this.opts.changed?.(id); }

  private now() { return this.opts.now ? this.opts.now() : Date.now(); }

  get(id: number): Talk | undefined { return this.talks.get(id); }
  list(): Talk[] { return [...this.talks.values()]; }
  get size(): number { return this.talks.size; }

  /** A round came back (task = who asked it). The discussion is opened when it is its first round. */
  answered(id: number, note: string, task: number, request: string, answer: string, more: RoundMore = {}) {
    let t = this.talks.get(id);
    if (!t) { t = { id, note, rounds: [], seen: "", deep: false, unread: false, usedAt: 0 }; this.talks.set(id, t); }
    t.deep = !!more.deep;
    t.pick = undefined; // a new round: it is the one chosen again
    t.rounds.push({ task, request, answer, taken: false, ...(more.asked ? { asked: true } : {}), ...(more.quote ? { quote: more.quote } : {}) });
    // Too many rounds: the second oldest goes (the first one says what the discussion is about)
    if (t.rounds.length > MAX_ROUNDS) t.rounds.splice(1, 1);
    t.usedAt = this.now();
    this.told(id);
    this.trim();
  }

  /** A discussion kept on this device comes back as talk `id` (its rounds now belong to task `task`; none = taken). */
  revive(id: number, note: string, task: number, from: { rounds: readonly Omit<Round, "task">[]; seen: string; pick?: number; deep: boolean }) {
    const t: Talk = { id, note, rounds: from.rounds.map(r => ({ ...r, task })), seen: from.seen, deep: from.deep, unread: false, usedAt: this.now(), ...(from.pick !== undefined ? { pick: from.pick } : {}) };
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
    if (!t.rounds.length) this.talks.delete(id);
    this.told(id);
  }

  /** What a discussion sends back to AI: the first round and the last few, each cut short, all together capped. */
  recall(id: number, skip?: (r: Round) => boolean): Recall[] {
    const t = this.talks.get(id);
    if (!t) return [];
    const rounds = t.rounds.filter(r => !skip?.(r));
    if (!rounds.length) return [];
    const picked = rounds.length <= RECALL_LAST + 1 ? rounds : [rounds[0], ...rounds.slice(-RECALL_LAST)];
    const out: Recall[] = picked.map(r => ({ request: r.request, answer: clip(r.answer, RECALL_ANSWER), taken: r.taken, ...(r.asked ? { asked: true } : {}) }));
    const size = () => out.reduce((n, r) => n + r.request.length + r.answer.length, 0);
    // Too long all together: the older ones after the first go first, then the first one is cut shorter
    while (size() > RECALL_TOTAL && out.length > 2) out.splice(1, 1);
    if (size() > RECALL_TOTAL) out[0] = { ...out[0], answer: clip(out[0].answer, Math.max(200, RECALL_TOTAL - size() + out[0].answer.length)) };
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

  /** The answer taken last in a discussion (to find it again when its note is opened again), or "". */
  lastTaken(id: number): string {
    const t = this.talks.get(id);
    for (let i = (t?.rounds.length ?? 0) - 1; i >= 0; i--) if (t?.rounds[i].taken && !t.rounds[i].asked) return t.rounds[i].answer;
    return "";
  }

  inNote(note: string): Talk[] { return this.list().filter(t => t.note === note); }
  remove(id: number) { this.talks.delete(id); }
  moved(from: string, to: string) { for (const t of this.talks.values()) if (t.note === from) t.note = to; }
  deleted(note: string) { for (const t of this.list()) if (t.note === note) this.talks.delete(t.id); }
  clear() { this.talks.clear(); }

  /**
   * Too much kept: the discussions untouched longest go first. Never one still at work (a request running or
   * waiting, an answer not taken yet): those are not finished.
   */
  private trim() {
    const keep = this.opts.keep ?? KEEP_TOTAL;
    let total = 0;
    for (const t of this.talks.values()) total += sizeOf(t);
    if (total <= keep) return;
    for (const t of this.list().sort((a, b) => a.usedAt - b.usedAt)) {
      if (total <= keep) return;
      if (this.opts.busy?.(t.id)) continue;
      total -= sizeOf(t);
      this.talks.delete(t.id);
    }
  }
}
