// Keeps the Learner in step with the notes you work on. A note is read when you open it or a moment after you stop
// editing it; never the whole vault at start-up (user, 0.4.4: start-up time must not grow with the number of notes;
// edits made by sync tools to notes you don't have open are ignored). What was learned is kept on disk with each
// note's change stamp, so an unchanged note is never read twice, not even after a restart. Reading every note is
// only done when you ask for it ("Learn from the whole vault once" in the settings).
// Every read is tagged with a "generation"; turning learning off starts a new one, so a read that was already
// running can never write into the index afterwards. Each note also has its own read number: deleting, renaming or
// editing it again makes an older read of that note stale.
import { Learner, SavedStats } from "./learner";
import { NO_SLICING, Slicing } from "./slices";

/** Learn from at most this many notes, so huge vaults stay fast (and the file on disk stays small). */
export const MAX_NOTES = 3000;

export interface NoteSource {
  list(): string[];                       // paths of the markdown notes
  read(path: string): Promise<string>;
  enabled(): boolean;                     // the "Learn from my notes" setting
  /** Changes whenever the file changes (modified time + size); "" = unknown (always read). */
  stamp?(path: string): string;
}

/** On disk: at most this many notes (the ones learned most recently), split over SHARDS small files. */
export const MAX_SAVED = 1000;
export const SHARDS = 16;
/** Which file a note is kept in (a change rewrites only that one). */
export const shardOf = (path: string) => { let h = 0; for (let i = 0; i < path.length; i++) h = (h * 31 + path.charCodeAt(i)) | 0; return (h >>> 0) % SHARDS; };

/** Where what was learned is kept between sessions (small files next to the plugin's settings). "" = remove. */
export interface IndexStore { load(shard: number): Promise<string | null>; save(shard: number, text: string): Promise<void> }

interface SavedIndex { v: 1; notes: Record<string, { s: string; t: number; d: SavedStats }> }

export class VaultIndex {
  readonly learner = new Learner();
  private gen = 0;
  private reads = new Map<string, number>(); // per note: bumped on every new read, delete and rename
  private stamps = new Map<string, string>(); // per note: the change stamp it was learned at
  private learnedAt = new Map<string, number>(); // per note: when it was learned (the newest are kept on disk)
  /** Files on disk that changed since the last save. */
  private changed = new Set<number>();
  get dirty() { return this.changed.size > 0; }
  private touch(path: string) { this.changed.add(shardOf(path)); }

  private bump(path: string): number { const n = (this.reads.get(path) ?? 0) + 1; this.reads.set(path, n); return n; }
  private current(path: string, n: number) { return (this.reads.get(path) ?? 0) === n; }

  /** slicing: how long work may hold the editor up at a time, and how to let it run (slices.ts). */
  constructor(private src: NoteSource, private store?: IndexStore, private slicing: Slicing = NO_SLICING) {}

  /** Changes to the learner, one at a time (a note being learned in slices is never mixed with another change). */
  private lock: Promise<unknown> = Promise.resolve();
  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const run = this.lock.then(job, job);
    this.lock = run.catch(() => undefined);
    return run;
  }
  /** A job given up halfway because everything was thrown away: clear what it left behind. */
  private abandoned(gen: number) { if (gen !== this.gen) this.learner.clear(); }

  /** What was learned in earlier sessions, from disk (no note is read). Returns how many notes came back. */
  async restore(): Promise<number> {
    const job = this.restoreNow();
    this.restoring = job;
    try { return await job; } finally { if (this.restoring === job) this.restoring = null; }
  }
  /** A restore still running (a save waits for it, so it never writes over notes not loaded yet). */
  private restoring: Promise<number> | null = null;
  private async restoreNow(): Promise<number> {
    if (!this.store || !this.src.enabled()) return 0;
    await this.writing; // learning just switched off and on again: the files are cleared first, never read half-cleared
    const gen = this.gen;
    if (!this.src.enabled()) return 0;
    let n = 0;
    for (let k = 0; k < SHARDS; k++) {
      let saved: SavedIndex | null = null;
      try { saved = JSON.parse((await this.store.load(k)) || "null") as SavedIndex | null; } catch { saved = null; }
      if (gen !== this.gen || !this.src.enabled()) return n;
      if (!saved || saved.v !== 1 || typeof saved.notes !== "object") continue;
      this.onDisk.set(k, new Set(Object.keys(saved.notes)));
      for (const [path, e] of Object.entries(saved.notes)) {
        if (n >= MAX_NOTES || this.learner.has(path) || !e || typeof e.s !== "string" || !e.d) continue; // read this session already: newer
        const done = await this.exclusive(async () => {
          if (gen !== this.gen || this.learner.has(path)) return gen === this.gen;
          const ok = await this.learner.restoreSliced(path, e.d, this.slicing, () => gen !== this.gen);
          if (!ok) { this.abandoned(gen); return false; }
          this.stamps.set(path, e.s);
          this.learnedAt.set(path, typeof e.t === "number" ? e.t : 0);
          return true;
        });
        if (!done) return n;
        n++;
      }
    }
    return n;
  }

  /** Learn one note (opened, or edited and left alone for a moment). Unchanged since it was learned: skipped. */
  async update(path: string): Promise<boolean> {
    if (!this.src.enabled()) return false;
    const stamp = this.src.stamp?.(path) ?? "";
    if (stamp && this.stamps.get(path) === stamp && this.learner.has(path)) { this.learnedAt.set(path, Date.now()); return false; } // used again: stays
    const gen = this.gen, n = this.bump(path);
    const text = await this.src.read(path);
    const stale = () => gen !== this.gen || !this.src.enabled() || !this.current(path, n);
    if (stale()) return false;
    return this.exclusive(async () => {
      if (stale()) return false;
      // Full: the note not used for the longest time makes room (what you are writing now always gets in)
      if (!this.learner.has(path) && this.learner.noteCount >= MAX_NOTES) await this.evictOldest();
      // read in slices; given up while reading if it went stale (deleted, edited again, learning off)
      if (!(await this.learner.setNoteSliced(path, text, this.slicing, () => gen !== this.gen || !this.current(path, n)))) {
        this.abandoned(gen);
        return false;
      }
      this.stamps.set(path, stamp);
      this.learnedAt.set(path, Date.now());
      this.touch(path);
      return true;
    });
  }

  private async evictOldest() {
    let oldest: string | null = null, t = Infinity;
    for (const p of this.learner.paths()) { const at = this.learnedAt.get(p) ?? 0; if (at < t) { t = at; oldest = p; } }
    if (oldest !== null) this.removeNow(oldest);
  }

  /** Every note in the vault, once (only when you ask). Unchanged notes are skipped. Returns how many were read. */
  async learnAll(): Promise<number> {
    const gen = this.gen;
    let n = 0;
    for (const path of this.src.list().slice(0, MAX_NOTES)) {
      if (gen !== this.gen || !this.src.enabled()) break; // turned off meanwhile
      if (await this.update(path)) n++;
    }
    return n;
  }

  /** Throw away everything and read the whole vault again (tests; the settings button uses learnAll). */
  async rebuild() {
    this.gen++;
    this.learner.clear(); this.stamps.clear(); this.learnedAt.clear();
    await this.learnAll();
  }

  /** A note deleted: forget it (after a note being learned right now). */
  remove(path: string): Promise<void> { this.bump(path); return this.exclusive(async () => this.removeNow(path)); }
  private removeNow(path: string) {
    if (this.learner.has(path)) this.touch(path);
    this.learner.removeNote(path); this.stamps.delete(path); this.learnedAt.delete(path);
  }
  /** A note renamed: what was learned moves with it. */
  rename(from: string, to: string): Promise<void> {
    this.bump(from); this.bump(to);
    return this.exclusive(async () => {
      if (!this.learner.has(from)) return;
      this.learner.renameNote(from, to);
      for (const m of [this.stamps, this.learnedAt] as Map<string, string | number>[]) { const v = m.get(from); m.delete(from); if (v != null) m.set(to, v); }
      this.touch(from); this.touch(to);
    });
  }

  /** The plugin stops: cancel reads in progress and drop what is in memory (what is on disk stays). */
  stop() { this.gen++; this.learner.clear(); this.stamps.clear(); this.learnedAt.clear(); this.changed.clear(); }

  /**
   * Learning switched off: forget everything, on disk too. Runs after any write already on its way, and a write
   * that had not started yet is dropped, so nothing written before can come back.
   */
  async forget() {
    this.stop();
    this.onDisk.clear();
    const wipe = ++this.wipes;
    await this.queue(async () => { for (let k = 0; k < SHARDS; k++) if (wipe === this.wipes) await this.store?.save(k, ""); });
  }

  /** Times everything was forgotten: a write from before that is dropped. */
  private wipes = 0;
  /** Writes to disk, one after another (a removal never overtakes a write started before it). */
  private writing: Promise<void> = Promise.resolve();
  private queue(job: () => Promise<void>): Promise<void> {
    this.writing = this.writing.then(job, job);
    return this.writing;
  }

  /** Which notes each file on disk holds now (so a file is rewritten when one of its notes has to go). */
  private onDisk = new Map<number, Set<string>>();

  /** The notes to keep on disk: the MAX_SAVED learned most recently. */
  private keepSet(): Set<string> {
    return new Set([...this.learnedAt].filter(([p]) => this.learner.has(p)).sort((a, b) => b[1] - a[1]).slice(0, MAX_SAVED).map(([p]) => p));
  }

  /** What to keep on disk in one file now ("" = nothing: the file goes). */
  serialize(shard: number, keep = this.keepSet()): { text: string; paths: Set<string> } {
    const notes: SavedIndex["notes"] = {};
    for (const path of keep) {
      if (shardOf(path) !== shard) continue;
      const d = this.learner.saved(path);
      if (d) notes[path] = { s: this.stamps.get(path) ?? "", t: this.learnedAt.get(path) ?? 0, d };
    }
    const paths = new Set(Object.keys(notes));
    return { text: paths.size ? JSON.stringify({ v: 1, notes } satisfies SavedIndex) : "", paths };
  }

  /**
   * Write the files that changed, and every file that holds a note no longer among the ones kept (pushed out by
   * newer notes, or removed). One file at a time, letting the editor run in between; final (the plugin closing):
   * everything to write is taken at once, before the first wait.
   */
  async flush(final = false) {
    if (this.restoring && !final) await this.restoring;
    if (!this.dirty || !this.store || !this.src.enabled()) return;
    const keep = this.keepSet();
    const want = new Map<number, Set<string>>();
    for (const p of keep) { const k = shardOf(p); if (!want.has(k)) want.set(k, new Set()); want.get(k)!.add(p); }
    const same = (a?: Set<string>, b?: Set<string>) => (a?.size ?? 0) === (b?.size ?? 0) && [...(a ?? [])].every(x => b?.has(x));
    for (let k = 0; k < SHARDS; k++) if (!same(want.get(k), this.onDisk.get(k))) this.changed.add(k);
    const shards = [...this.changed];
    this.changed.clear();
    const wipe = this.wipes, store = this.store;
    const ok = () => wipe === this.wipes && this.src.enabled(); // learning still on, nothing forgotten meanwhile
    if (final) {
      const out = shards.map(k => [k, this.serialize(k, keep)] as const);
      for (const [k, o] of out) this.onDisk.set(k, o.paths);
      await this.queue(async () => { for (const [k, o] of out) if (ok()) await store.save(k, o.text); });
      return;
    }
    await this.queue(async () => {
      for (const k of shards) {
        if (!ok()) return;
        const o = this.serialize(k, keep);
        this.onDisk.set(k, o.paths);
        await store.save(k, o.text);
        await this.slicing.pause();
      }
    });
  }
}
