// What a newer version keeps in a note's file besides the discussions and records this one knows (extra.ts): it stays
// in that file, goes along when the note is renamed, and goes when everything is cleared. A file that holds only this
// is never removed. Pure.
import type { Extra } from "./extra";

export class FileMore {
  private held = new Map<string, Extra>();
  files(): string[] { return [...this.held.keys()]; }
  /** changed: this file has to be written again. */
  constructor(private changed: (file: string) => void) {}
  of(file: string): Extra | undefined { return this.held.get(file); }
  /** The file as it is there now (it has the latest: nothing of it is ever changed here). */
  read(file: string, extra: Extra | undefined) { if (extra) this.held.set(file, extra); }
  /** The note of `from` is now that of `to`; keep = something may be kept for it there. */
  moved(from: string, to: string, keep: boolean) {
    const x = this.held.get(from);
    if (!x || from === to || (keep && this.held.has(to))) return;
    this.held.delete(from);
    this.changed(from);
    if (keep) { this.held.set(to, x); this.changed(to); }
  }
  touchAll() { for (const f of this.held.keys()) this.changed(f); }
  clear() { this.touchAll(); this.forget(); }
  forget() { this.held.clear(); }
}
