// The discussion layer: a small record of each discussion (";;" and ";;;"), kept on this device so it can go on after
// Obsidian was closed and be read again later. It lives in the plugin's own folder: never in a note, never sent
// anywhere. Only what was asked, what came back and the text right around the place it was asked are kept (no prompt,
// no pictures). A discussion of a note where AI is off is never kept, and leaves the moment its note is found there.
// No Obsidian, no editor here; the files are read and written by the service (services/task-history.ts), which says
// which notes may be kept. The format: history-format.ts.

import { AdoptBook } from "./adopt-book";
import { ADOPT_MARK, type FileRead, KeptTalk, fileOf, fileText, readFile } from "./history-format";
import { FileMore } from "./file-more";
import { withIds } from "./round-id";
import { settleAdopt } from "./last-wins";
import { RoundBook, mergeCopy, movedSources } from "./round-merge";
import { charsOf, searchKept } from "./history-search";
export type { KeptAdopt, KeptRound, KeptTalk, KeptPlace } from "./history-format";

/**
 * Past this many discussions (or characters in all) you are told, once, that a backup or some tidying would be good.
 * Nothing is ever dropped for being many (user 12-20: old discussions may be the most valuable ones); only the
 * keep-for setting you chose yourself lets them go.
 */
export const ADVISE_TALKS = 5000, ADVISE_CHARS = 30_000_000;
const DAY = 86_400_000;

export interface HistoryOpts {
  now?: () => number;
  /** How many days a discussion is kept after it was last used (0 = none is kept). */
  days: () => number;
  /** May a discussion of a note with these paths be kept? (False for a note where AI is off, or an unknown one.) */
  mayKeep: (paths: readonly string[]) => boolean;
}


export class History extends AdoptBook {
  private talks = new Map<string, KeptTalk>();
  /** The files (one per note, history-format.ts fileOf) changed since they were last written. */
  private touched = new Set<string>();
  /** What a newer version keeps in the files besides these records (carried along). */
  readonly more = new FileMore(f => this.touched.add(f));
  /** Files never written now: not read (yet), not ours to replace (a newer version's), or not copied aside yet. */
  private locked = new Set<string>();
  /** Something changed since the files were last written. */
  get dirty(): boolean { for (const f of this.touched) if (!this.locked.has(f)) return true; return false; }
  /** A file to write again (also: one read back that was broken or of the old version). */
  touch(note: string) { this.touched.add(fileOf(note)); }
  constructor(protected opts: HistoryOpts) { super(); }

  protected now() { return this.opts.now ? this.opts.now() : Date.now(); }
  private ok(t: KeptTalk): boolean {
    const days = this.opts.days();
    return days > 0 && this.now() - t.usedAt < days * DAY && !!t.note && t.paths.length > 0 && t.paths.every(p => !!p) && this.opts.mayKeep(t.paths);
  }

  get(key: string): KeptTalk | undefined { return this.talks.get(key); }
  get size(): number { return this.talks.size; }
  /** Newest first. */
  list(): KeptTalk[] { return [...this.talks.values()].sort((a, b) => b.usedAt - a.usedAt); }
  inNote(note: string): KeptTalk[] { return this.list().filter(t => t.note === note); }

  /**
   * Read the files back (name → text; null = it is there but could not be read). What is not allowed any more, or too
   * old, is left out at once. A file of the old version is written again; a record found in the wrong file moves to
   * its own. A file not read, broken, or of a newer version is never written over (locked): the caller copies a broken
   * one aside (then unlock()), reads an unread one again later (absorb() + unlock()), and leaves a newer one alone.
   */
  load(files: ReadonlyMap<string, string | null>): { unread: string[]; broken: string[]; newer: string[] } {
    this.talks.clear();
    this.adopts.clear();
    this.touched.clear();
    this.gone.clear();
    this.more.forget();
    this.locked.clear();
    const out = { unread: [] as string[], broken: [] as string[], newer: [] as string[] };
    for (const [name, text] of files) {
      if (text === null) { this.locked.add(name); out.unread.push(name); continue; }
      const f = readFile(text), { talks, adopts, gone, bad, trouble } = f;
      if (trouble) { this.locked.add(name); out[trouble].push(name); }
      if (!trouble && (bad || (!talks.length && !adopts.length && !gone.length && !f.extra))) this.touched.add(name);
      this.take(name, f, true);
    }
    for (const t of [...this.talks.values()]) if (this.gone.since(t.key, t.usedAt)) this.talks.delete(t.key);
    this.prune();
    return out;
  }
  /** Records of one file: of a discussion in two files (or here already) every round stays; one deleted after it was last used stays deleted. */
  private take(name: string, { talks, adopts, gone, extra: more }: FileRead, loading: boolean): void {
    this.more.read(name, more);
    for (const [key, at] of gone) {
      if (this.chosen.has(key)) { this.outlive(key, at); continue; }
      this.gone.read(key, at, name);
      const t = this.talks.get(key), a = key.startsWith(ADOPT_MARK) ? this.adopts.get(key.slice(ADOPT_MARK.length)) : undefined;
      if (t && t.usedAt <= at) { this.talks.delete(key); this.touch(t.note); }
      if (a && a.at <= at) { this.adopts.delete(a.id); this.touch(a.note); }
    }
    for (const a of adopts) {
      const here = this.adopts.get(a.id);
      if (here && a.extra && !loading) here.extra = a.extra; // never changed here: the file has the latest of it
      const now = here ? settleAdopt(loading ? a : here, loading ? here : a) : a; // 已核对: the last word on either device
      if (this.gone.since(ADOPT_MARK + a.id, a.at) || (!loading && here && now === here && settleAdopt(a, here) === a)) continue;
      if (fileOf(a.note) !== name || !loading || now !== a) { this.touched.add(name); this.touch(now.note); }
      this.adopts.set(a.id, now);
    }
    for (const t of talks) {
      const had = this.talks.get(t.key);
      if (this.gone.since(t.key, t.usedAt) || this.chosen.get(t.key) === "new") continue;
      const now = mergeCopy(had, t, this.rounds.droppedOf(t.key));
      if (now && !now.fresh) this.talks.set(t.key, now.rec);
      if (!now?.fresh || (!loading && !this.ok(t))) continue;
      if (fileOf(now.rec.note) !== name || had || !loading) { this.touched.add(name); this.touch(now.rec.note); }
      this.rounds.tookIn(t.key, now.came);
      this.talks.set(t.key, now.rec);
    }
  }
  /**
   * A file as it is there now (synced from another device, maybe), taken in before it is written over: per
   * discussion the newer one wins, and what was deleted there or here stays deleted. False = it is not a file that
   * may be written over now (broken, half synced, or of a newer version).
   */
  absorb(name: string, text: string | null): boolean {
    if (text === null || text === "" || this.aside.get(name) === text) return true;
    const f = readFile(text);
    if (f.trouble) return false;
    this.take(name, f, false);
    return true;
  }
  /** A file may be written again (read at last, or copied aside: that text of it is then not read again). */
  unlock(name: string) { if (this.locked.delete(name)) this.touched.add(name); }
  /** Broken files copied aside (name → the text copied): that text is not read again, and such a file is never removed. */
  readonly aside = new Map<string, string>();
  /** A file is not to be written (not readable now). */
  lock(name: string) { this.locked.add(name); }
  isLocked(name: string): boolean { return this.locked.has(name); }

  /** The one file of 0.5.2, taken in like a copy from another device. */
  absorbOld(f: FileRead) { this.take("", f, false); this.touched.delete(""); }
  /** Some file is not read (yet), or not ours to write. */
  get anyLocked(): boolean { return this.locked.size > 0; }
  /** The same records once more, to put something together without changing what is kept here. */
  twin(): History {
    const h = new History(this.opts), names = [...this.list().map(t => t.note), ...this.allAdopts().map(a => a.note)].map(fileOf);
    h.load(new Map([...new Set([...names, ...this.gone.files(), ...this.more.files()])].map(f => [f, this.textOf(f)])));
    return h;
  }

  /**
   * Keep this discussion as it is now (replacing what was kept of it). False = it may not be kept (and is not: a copy
   * of it in a file is not taken back in). chosen = you chose this one (an import): it wins over the copy in the file
   * until it is written there, and over its being deleted before.
   */
  put(t: KeptTalk, chosen = false): boolean {
    const rec: KeptTalk = { ...t, paths: [...new Set([...t.paths, t.note])], rounds: withIds(t.rounds.map(r => ({ ...r }))), ...(t.picks ? { picks: t.picks.map(([r, i]) => [r, [...i]] as [number, number[]]) } : {}) };
    if (!rec.rounds.length || !this.ok(rec)) { this.remove(t.key); return false; }
    if (chosen) { this.chosen.set(rec.key, "new"); this.rounds.forget(rec.key); }
    const was = this.talks.get(rec.key);
    if (was && was.note !== rec.note) this.touch(was.note);
    this.talks.set(rec.key, this.rounds.replaced(was, rec));
    this.touch(rec.note);
    if (chosen) this.outlive(rec.key, this.gone.at(rec.key));
    return true;
  }
  /** You brought it back after it was deleted: used just after that, so that no device takes it for deleted any more. */
  private outlive(key: string, at: number) {
    const t = this.talks.get(key);
    this.gone.delete(key);
    if (t && t.usedAt <= at) { t.usedAt = at + 1; this.touch(t.note); }
  }
  /** The files were written: from now on a copy of an imported one is put together with it like any other. */
  written() { for (const k of this.chosen.keys()) this.chosen.set(k, "written"); }

  /** Deleted (by you, or its discussion ended): remembered as deleted, so a synced copy does not bring it back. */
  remove(key: string) { const t = this.talks.get(key); if (t) { this.markGone(key, t.note); this.chosen.delete(key); } this.drop(key); }
  private drop(key: string) { const t = this.talks.get(key); if (t && this.talks.delete(key)) this.touch(t.note); }
  private markGone(key: string, note: string) { this.gone.add(key, Math.max(this.now(), this.talks.get(key)?.usedAt ?? 0), fileOf(note)); this.touch(note); }
  /** Rounds taken in from another device's copy, and rounds dropped here (round-merge.ts). */
  private rounds = new RoundBook();

  /** A note was renamed or moved: its discussions go along, and leave if the new place may not be kept. */
  renamed(from: string, to: string) {
    this.adoptsRenamed(from, to);
    this.more.moved(fileOf(from), fileOf(to), this.opts.mayKeep([to]));
    for (const t of this.list()) {
      const rounds = movedSources(t.rounds, from, to);
      if (rounds) { t.rounds = rounds; this.touch(t.note); }
      if (t.note !== from && !t.paths.includes(from)) continue;
      this.touch(t.note);
      if (t.note === from) t.note = to;
      if (!t.paths.includes(to)) t.paths.push(to);
      this.touch(t.note);
      // now where AI is off: gone, and remembered as gone in its old file (or the copy there would come back)
      if (!this.ok(t)) { this.markGone(t.key, from); this.talks.delete(t.key); }
    }
  }

  /** A note was deleted: its discussions stay, as lost (a deleted sentence or note never takes a discussion with it). */
  deleted(note: string) { for (const t of this.list()) if (t.note === note) this.lost(t.key, true); }

  /** Its place could not be found for sure (true), or was found again (false). Not counted as used. */
  lost(key: string, on: boolean, unsure = false) {
    const t = this.talks.get(key);
    if (!t || (!!t.lost === on && !!t.unsure === (on && unsure))) return;
    if (on) t.lost = true; else delete t.lost;
    if (on && unsure) t.unsure = true; else delete t.unsure;
    this.touch(t.note);
  }
  /** Lost discussions of this note. */
  lostIn(note: string): KeptTalk[] { return this.inNote(note).filter(t => t.lost); }

  /** Drop what may not be kept any more: too old, or its note is now where AI is off (after a settings change). */
  prune() {
    for (const t of this.list()) if (!this.ok(t)) { this.talks.delete(t.key); this.touch(t.note); }
    // a note now where AI is off keeps what it has (spec v0.9: 已有痕迹保留，但不再新增)
  }

  /** Many kept (see ADVISE_TALKS): how many and how long in all; null = not many. */
  many(): { talks: number; chars: number } | null {
    const chars = charsOf(this.talks.values());
    return this.talks.size > ADVISE_TALKS || chars > ADVISE_CHARS ? { talks: this.talks.size, chars } : null;
  }

  /** Every file counts as changed (to write them all somewhere else), also one that only says what was deleted. */
  touchAll() {
    for (const f of this.gone.files()) this.touched.add(f);
    for (const t of this.talks.values()) this.touch(t.note); for (const a of this.adopts.values()) this.touch(a.note); this.more.touchAll(); }
  /** Forget everything (what AI wrote in too). */
  clear() { for (const t of this.list()) this.remove(t.key); this.clearAdopts(); this.more.clear(); }

  /**
   * The files that changed since last time, with their text ("" = nothing kept there: the file can go), and they
   * count as written. Checked once more on the way out. A locked file is not among them (it stays changed).
   */
  changes(): Map<string, string> {
    const out = new Map<string, string>();
    for (const f of this.takeChanged()) out.set(f, this.textOf(f));
    return out;
  }
  /** The names of the files changed since last time (not locked ones); they count as written. */
  takeChanged(): string[] {
    const names = [...this.touched].filter(f => !this.locked.has(f));
    for (const f of names) this.touched.delete(f);
    return names;
  }
  /** What one file holds now. */
  textOf(f: string): string {
    const talks = this.list().filter(t => this.ok(t) && fileOf(t.note) === f);
    const adopts = [...this.adopts.values()].filter(a => fileOf(a.note) === f).sort((a, b) => a.at - b.at);
    return fileText(talks, adopts, this.gone.of(f, this.now()), this.more.of(f));
  }
  /** Files that failed to be written: they are written again next time. */
  untouch(names: Iterable<string>) { for (const n of names) this.touched.add(n); }

  /** Discussions whose request or answers hold all these words (case ignored), newest first. */
  search(query: string): KeptTalk[] { return searchKept(this.list(), query); }
}
