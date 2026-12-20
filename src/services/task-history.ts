// Deep discussions kept on this device (discuss/history.ts), so they can go on after Obsidian was closed. This file
// decides what may be kept and writes it: a discussion is kept only while every path its note ever had is known and
// none is where AI is off; the file sits in the plugin's own folder and is never read into a prompt from here.
import { aiOffFor } from "../context/privacy";
import { History, KeptTalk } from "../discuss/history";
import type { Talks } from "../discuss/talks";
import type { TaskBoard } from "../tasks/board";
import type { CoachSettings } from "../settings/settings";
import { keptIn } from "../editor/talk-pick";

/** Reading and writing the history file ("" written = the file goes). */
export interface HistoryIo { read(): Promise<string | null>; write(text: string): Promise<void> }

export interface HistoryHost {
  settings(): CoachSettings;
  talks: Talks;
  board(): TaskBoard;
  io?: HistoryIo;
  now?(): number;
  /** Waits before writing (tests write at once). */
  later?(run: () => void, ms: number): unknown;
}

/** What is kept in the answers, by round (the newest round with that answer). */
const picksOf = (rounds: readonly { answer: string; asked?: boolean }[], kept: [string, number[]][]): { picks?: [number, number[]][] } => {
  const picks: [number, number[]][] = [];
  for (const [answer, items] of kept) {
    for (let i = rounds.length - 1; i >= 0; i--) if (!rounds[i].asked && rounds[i].answer === answer) { picks.push([i, items]); break; }
  }
  return picks.length ? { picks } : {};
};

/** Writes wait this long, so a burst of changes is one write. */
export const SAVE_AFTER = 2000;

/** May a discussion of a note with these paths be kept: all known, none where AI is off. */
export const mayKeep = (paths: readonly string[], rules: readonly string[]) => paths.length > 0 && paths.every(p => !!p && !aiOffFor(p, rules));

export class TaskHistory {
  readonly store: History;
  /** Talk number (this session) → its kept name. */
  private keys = new Map<number, string>();
  /** Talks that were deep at some point: only those are kept. */
  private deep = new Set<number>();
  private timer: unknown = null;
  private loaded = false;
  /** Closing (plugin off): requests stopped now are not "ended" discussions, so nothing kept changes any more. */
  private closed = false;
  private writing: Promise<void> = Promise.resolve();

  constructor(private d: HistoryHost) {
    this.store = new History({ now: () => this.now(), days: () => d.settings().talkKeepDays, mayKeep: paths => mayKeep(paths, d.settings().aiOffPaths) });
  }

  private now() { return this.d.now ? this.d.now() : Date.now(); }

  /** Read the file once (at start-up). Anything no longer allowed is dropped and the file written again. */
  async load() {
    const text = this.d.io ? await this.d.io.read().catch(() => null) : null;
    this.store.load(text);
    this.loaded = true;
    if (this.store.dirty) this.saveSoon();
  }

  /** The kept name of a talk (made when it is first kept). */
  keyOf(talk: number): string | undefined { return this.keys.get(talk); }
  /** The talk a kept discussion is open as in this session (undefined = not open). */
  talkOf(key: string): number | undefined { for (const [t, k] of this.keys) if (k === key) return t; return undefined; }
  /** Kept discussions holding all these words (all of them for ""), newest first: for "Recent discussions". */
  recent(query: string) { return this.store.search(query); }
  /** A kept discussion is open in this session already (as some talk). */
  live(key: string): boolean { for (const k of this.keys.values()) if (k === key) return true; return false; }
  /** A kept discussion was brought back as this talk (P1). */
  bind(talk: number, key: string) { this.keys.set(talk, key); this.deep.add(talk); }

  /** Something happened in a discussion: keep it as it is now, or let it go. */
  changed(talk: number) {
    if (this.closed) return;
    const tasks = this.d.board().list().filter(t => t.talk === talk);
    if (tasks.some(t => t.mode === "deep") || this.d.talks.get(talk)?.deep) this.deep.add(talk);
    const key = this.keys.get(talk);
    const t = this.d.talks.get(talk);
    if (!t) { if (key) { this.store.remove(key); this.keys.delete(talk); this.saveSoon(); } return; }
    if (!this.deep.has(talk)) return;
    const before = key ? this.store.get(key) : undefined;
    const opener = this.d.board().get(talk);
    const paths = [...new Set([...(before?.paths ?? []), ...tasks.flatMap(x => x.paths), t.note])];
    const rec: KeptTalk = {
      key: key ?? `${this.now().toString(36)}-${talk}-${Math.floor(Math.random() * 1e6).toString(36)}`,
      note: t.note, paths, source: opener?.source ?? before?.source ?? "", seen: t.seen,
      rounds: t.rounds.map(r => ({ request: r.request, answer: r.answer, taken: r.taken, ...(r.asked ? { asked: true } : {}), ...(r.quote ? { quote: r.quote } : {}) })),
      ...(t.pick !== undefined ? { pick: t.pick } : {}),
      ...picksOf(t.rounds, keptIn(talk)),
      startedAt: before?.startedAt ?? this.now(), usedAt: this.now(),
    };
    if (this.store.put(rec)) this.keys.set(talk, rec.key);
    else if (key) this.keys.delete(talk);
    this.saveSoon();
  }

  /** A kept discussion that cannot go on any more (its request line and its answer are gone from its note). */
  forget(key: string) { this.store.remove(key); this.saveSoon(); }
  renamed(from: string, to: string) { this.store.renamed(from, to); this.saveSoon(); }
  deleted(note: string) { this.store.deleted(note); this.saveSoon(); }
  /** The settings changed (places where AI is off, how long to keep): drop what may not be kept now. */
  settingsChanged() { this.store.prune(); if (this.store.dirty) this.saveSoon(); }
  /** "Clear all": every kept discussion is forgotten, the file goes at once. */
  async clear() { this.store.clear(); this.keys.clear(); await this.flush(); }

  /** Plugin off: write what is kept, then take no more changes. */
  close(): Promise<void> { const done = this.flush(); this.closed = true; return done; }

  private saveSoon() {
    if (!this.loaded || !this.store.dirty || this.timer !== null) return;
    const run = () => { this.timer = null; void this.flush(); };
    this.timer = this.d.later ? this.d.later(run, SAVE_AFTER) : window.setTimeout(run, SAVE_AFTER);
  }

  /** Write now (also at unload). Writes happen one after the other. */
  flush(): Promise<void> {
    if (!this.loaded || !this.d.io) return this.writing;
    if (this.timer !== null) { window.clearTimeout(this.timer as number); this.timer = null; }
    if (!this.store.dirty) return this.writing;
    const text = this.store.dump(), io = this.d.io;
    this.store.dirty = false;
    this.writing = this.writing.then(() => io.write(text)).catch(() => { this.store.dirty = true; });
    return this.writing;
  }
}

/** The few things of Obsidian's file adapter the history file needs. */
export interface FileAdapter { exists(p: string): Promise<boolean>; read(p: string): Promise<string>; write(p: string, text: string): Promise<void>; remove(p: string): Promise<void> }
/** The history file in the plugin's own folder (`dir`): "" written = the file goes. */
export const fileIo = (a: FileAdapter, dir: string): HistoryIo => {
  const p = `${dir}/talks.json`;
  return {
    read: async () => (await a.exists(p) ? a.read(p) : null),
    write: async text => { if (text) await a.write(p, text); else if (await a.exists(p)) await a.remove(p); },
  };
};
