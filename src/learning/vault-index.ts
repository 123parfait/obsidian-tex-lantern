// Keeps the Learner in step with the vault: one full read at start-up, then only the files that change.
// Every read is tagged with a "generation"; turning learning off (or a new full read) starts a new generation,
// so a read that was already running can never write into the index afterwards. Each note also has its own
// read number: deleting, renaming or editing it again makes an older read of that note stale (a deleted note
// never comes back because a read started before the delete finished after it).
import { Learner } from "./learner";

/** Learn from at most this many notes, so huge vaults stay fast. */
export const MAX_NOTES = 3000;

export interface NoteSource {
  list(): string[];                       // paths of the markdown notes
  read(path: string): Promise<string>;
  enabled(): boolean;                     // the "Learn from my notes" setting
}

export class VaultIndex {
  readonly learner = new Learner();
  private gen = 0;
  private reads = new Map<string, number>(); // per note: bumped on every new read, delete and rename

  private bump(path: string): number { const n = (this.reads.get(path) ?? 0) + 1; this.reads.set(path, n); return n; }
  private current(path: string, n: number) { return (this.reads.get(path) ?? 0) === n; }

  constructor(private src: NoteSource) {}

  /** Throw away everything and, if learning is on, read the whole vault again. */
  async rebuild() {
    const gen = ++this.gen;
    this.learner.clear();
    if (!this.src.enabled()) return;
    for (const path of this.src.list().slice(0, MAX_NOTES)) {
      const n = this.bump(path);
      const text = await this.src.read(path);
      if (gen !== this.gen || !this.src.enabled()) return; // turned off or restarted meanwhile
      if (this.current(path, n)) this.learner.setNote(path, text); // not deleted / renamed / re-read meanwhile
    }
  }

  /** Re-read one note (created or edited). */
  async update(path: string) {
    if (!this.src.enabled()) return;
    if (!this.learner.has(path) && this.learner.noteCount >= MAX_NOTES) return;
    const gen = this.gen, n = this.bump(path);
    const text = await this.src.read(path);
    if (gen !== this.gen || !this.src.enabled() || !this.current(path, n)) return;
    this.learner.setNote(path, text);
  }

  remove(path: string) { this.bump(path); this.learner.removeNote(path); }
  rename(from: string, to: string) { this.bump(from); this.bump(to); this.learner.renameNote(from, to); }

  /** Learning switched off: forget at once and cancel reads in progress. */
  stop() { this.gen++; this.learner.clear(); }
}
