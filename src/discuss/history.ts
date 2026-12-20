// The discussion layer: a small record of each deep discussion, kept on this device so it can go on after Obsidian
// was closed. It lives in the plugin's own folder: never in a note, never sent anywhere. Only what was asked and what
// came back is kept (no prompt, no nearby text, no pictures). A discussion of a note where AI is off is never kept,
// and leaves the moment its note is found there. No Obsidian, no editor here; the file is read and written by the
// service (services/task-history.ts), which says which notes may be kept.

/** One round as it is kept. */
export interface KeptRound { request: string; answer: string; taken: boolean; asked?: boolean; quote?: string }

/** One discussion as it is kept. */
export interface KeptTalk {
  /** Its own name, the same after a restart (talk numbers are not). */
  readonly key: string;
  /** The note it is in now. */
  note: string;
  /** Every path its note had (renames add one): all of them must be allowed for it to be kept. */
  paths: string[];
  /** Its request line as typed (";;;…"): found again by it in a reopened note. */
  source: string;
  rounds: KeptRound[];
  /** What AI read in its pictures (the pictures themselves are never kept). */
  seen: string;
  /** The round chosen to put into the note (left out = the newest answer). */
  pick?: number;
  /** What was kept with the keyboard in its answers: [round, kept items] (left out = nothing). */
  picks?: [number, number[]][];
  /** When it began, and when something last happened in it (ms). */
  readonly startedAt: number;
  usedAt: number;
}

/** The file's format. */
export const HISTORY_VERSION = 1;
/** Kept discussions at most, and characters in all; past that the ones untouched longest go first. */
export const KEEP_TALKS = 300, KEEP_CHARS = 1_000_000;
const DAY = 86_400_000;

export interface HistoryOpts {
  now?: () => number;
  /** How many days a discussion is kept after it was last used (0 = none is kept). */
  days: () => number;
  /** May a discussion of a note with these paths be kept? (False for a note where AI is off, or an unknown one.) */
  mayKeep: (paths: readonly string[]) => boolean;
}

const sizeOf = (t: KeptTalk) => t.rounds.reduce((n, r) => n + r.request.length + r.answer.length + (r.quote?.length ?? 0), t.seen.length + t.source.length);
const str = (v: unknown): v is string => typeof v === "string";

/** A kept discussion read back from the file: undefined when anything in it does not look right. */
function readTalk(v: unknown): KeptTalk | undefined {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || !str(o.key) || !o.key || !str(o.note) || !str(o.source) || !str(o.seen)) return undefined;
  if (!Array.isArray(o.paths) || !o.paths.every(str) || !Array.isArray(o.rounds)) return undefined;
  if (typeof o.startedAt !== "number" || typeof o.usedAt !== "number") return undefined;
  const rounds: KeptRound[] = [];
  for (const r of o.rounds as Record<string, unknown>[]) {
    if (!r || !str(r.request) || !str(r.answer)) return undefined;
    rounds.push({ request: r.request, answer: r.answer, taken: r.taken === true, ...(r.asked === true ? { asked: true } : {}), ...(str(r.quote) && r.quote ? { quote: r.quote } : {}) });
  }
  if (!rounds.length) return undefined;
  const picks = Array.isArray(o.picks) ? (o.picks as unknown[]).filter((x): x is [number, number[]] => Array.isArray(x) && Number.isInteger(x[0]) && (x[0] as number) >= 0 && (x[0] as number) < rounds.length && Array.isArray(x[1]) && (x[1] as unknown[]).every(i => Number.isInteger(i) && (i as number) >= 0)) : [];
  const pick = typeof o.pick === "number" && Number.isInteger(o.pick) && o.pick >= 0 && o.pick < rounds.length ? o.pick : undefined;
  return { key: o.key, note: o.note, paths: [...new Set([...o.paths, o.note])], source: o.source, rounds, seen: o.seen, ...(pick !== undefined ? { pick } : {}), ...(picks.length ? { picks } : {}), startedAt: o.startedAt, usedAt: o.usedAt };
}

export class History {
  private talks = new Map<string, KeptTalk>();
  /** Something changed since the file was last written. */
  dirty = false;
  constructor(private opts: HistoryOpts) {}

  private now() { return this.opts.now ? this.opts.now() : Date.now(); }
  private ok(t: KeptTalk): boolean {
    const days = this.opts.days();
    return days > 0 && this.now() - t.usedAt < days * DAY && !!t.note && t.paths.length > 0 && t.paths.every(p => !!p) && this.opts.mayKeep(t.paths);
  }

  get(key: string): KeptTalk | undefined { return this.talks.get(key); }
  get size(): number { return this.talks.size; }
  /** Newest first. */
  list(): KeptTalk[] { return [...this.talks.values()].sort((a, b) => b.usedAt - a.usedAt); }
  inNote(note: string): KeptTalk[] { return this.list().filter(t => t.note === note); }

  /** Read the file's text (what is not allowed any more, or too old, is left out at once). */
  load(text: string | null) {
    this.talks.clear();
    this.dirty = false;
    if (!text) return;
    let data: { version?: unknown; talks?: unknown };
    try { data = JSON.parse(text) as typeof data; } catch { this.dirty = true; return; }
    if (!data || data.version !== HISTORY_VERSION || !Array.isArray(data.talks)) { this.dirty = true; return; }
    for (const v of data.talks) { const t = readTalk(v); if (t) this.talks.set(t.key, t); else this.dirty = true; }
    this.prune();
  }

  /** Keep this discussion as it is now (replacing what was kept of it). False = it may not be kept (and is not). */
  put(t: KeptTalk): boolean {
    const rec: KeptTalk = { ...t, paths: [...new Set([...t.paths, t.note])], rounds: t.rounds.map(r => ({ ...r })), ...(t.picks ? { picks: t.picks.map(([r, i]) => [r, [...i]] as [number, number[]]) } : {}) };
    if (!rec.rounds.length || !this.ok(rec)) { this.remove(t.key); return false; }
    this.talks.set(rec.key, rec);
    this.dirty = true;
    this.trim();
    return this.talks.has(rec.key);
  }

  remove(key: string) { if (this.talks.delete(key)) this.dirty = true; }

  /** A note was renamed or moved: its discussions go along, and leave if the new place may not be kept. */
  renamed(from: string, to: string) {
    for (const t of this.list()) {
      if (t.note !== from && !t.paths.includes(from)) continue;
      if (t.note === from) t.note = to;
      if (!t.paths.includes(to)) t.paths.push(to);
      this.dirty = true;
      if (!this.ok(t)) this.talks.delete(t.key);
    }
  }

  /** A note was deleted: its discussions go with it. */
  deleted(note: string) { for (const t of this.list()) if (t.note === note) this.remove(t.key); }

  /** Drop what may not be kept any more: too old, or its note is now where AI is off (after a settings change). */
  prune() {
    for (const t of this.list()) if (!this.ok(t)) { this.talks.delete(t.key); this.dirty = true; }
    this.trim();
  }

  /** Forget everything. */
  clear() { if (this.talks.size) this.dirty = true; this.talks.clear(); }

  /** Too many or too long: the ones untouched longest go first. */
  private trim() {
    let total = 0;
    for (const t of this.talks.values()) total += sizeOf(t);
    for (const t of this.list().reverse()) {
      if (this.talks.size <= KEEP_TALKS && total <= KEEP_CHARS) return;
      total -= sizeOf(t);
      this.talks.delete(t.key);
      this.dirty = true;
    }
  }

  /** The file's text ("" = nothing kept: the file can go). Checked once more on the way out. */
  dump(): string {
    const talks = this.list().filter(t => this.ok(t));
    return talks.length ? JSON.stringify({ version: HISTORY_VERSION, talks }) : "";
  }

  /** Discussions whose request or answers hold all these words (case ignored), newest first. */
  search(query: string): KeptTalk[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return this.list();
    return this.list().filter(t => {
      const text = [t.source, t.note, ...t.rounds.map(r => r.request + "\n" + r.answer)].join("\n").toLowerCase();
      return words.every(w => text.includes(w));
    });
  }
}
