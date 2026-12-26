// What AI wrote into notes (spec v0.9 T5), by record id, as History keeps it: in the file of the note it went into, next
// to that note's discussions. Pure.
import { GoneBook } from "./gone-book";
import { ADOPT_MARK, type KeptAdopt, fileOf } from "./history-format";

export abstract class AdoptBook {
  protected adopts = new Map<string, KeptAdopt>();
  /** Deleted ones (a discussion's key, or ADOPT_MARK + id) → when, and the file that says so. */
  protected gone = new GoneBook();
  /**
   * What you chose this session (an import), by key or ADOPT_MARK + id: "new" until its file is written, when a copy
   * in a file never changes it. Nothing that was deleted before it deletes it again.
   */
  protected chosen = new Map<string, "new" | "written">();
  protected abstract opts: { mayKeep: (paths: readonly string[]) => boolean };
  protected abstract now(): number;
  abstract touch(note: string): void;

  adopt(id: string): KeptAdopt | undefined { return this.adopts.get(id); }
  /** What AI wrote into this note. */
  adoptsIn(note: string): KeptAdopt[] { return [...this.adopts.values()].filter(a => a.note === note).sort((a, b) => a.at - b.at); }
  /** Where a discussion was used (found from the records, never kept twice). */
  adoptsOf(talk: string): KeptAdopt[] { return [...this.adopts.values()].filter(a => a.talk === talk).sort((a, b) => a.at - b.at); }
  allAdopts(): KeptAdopt[] { return [...this.adopts.values()]; }
  /** Keep (or replace) one. False = its note may not be kept (AI is off there): nothing is kept. */
  putAdopt(a: KeptAdopt): boolean {
    if (!a.parts.length || !this.opts.mayKeep([a.note])) { this.dropAdopt(a.id); return false; }
    const was = this.adopts.get(a.id);
    if (was && was.note !== a.note) this.touch(was.note);
    this.adopts.set(a.id, { ...a, parts: a.parts.map(p => ({ ...p })) });
    this.touch(a.note);
    return true;
  }
  dropAdopt(id: string) { const a = this.adopts.get(id); if (a && this.adopts.delete(id)) { this.gone.add(ADOPT_MARK + id, Math.max(this.now(), a.at), fileOf(a.note)); this.touch(a.note); } }
  /** Records brought in from a backup: one already here is never replaced. How many came in. chosen = an import you made. */
  mergeAdopts(list: readonly KeptAdopt[], rename: ReadonlyMap<string, string> = new Map(), chosen = false): number {
    let n = 0;
    for (const a of list) {
      if (this.adopts.has(a.id)) continue;
      const talk = a.talk !== undefined ? rename.get(a.talk) ?? a.talk : undefined;
      if (chosen) { this.chosen.set(ADOPT_MARK + a.id, "new"); this.gone.delete(ADOPT_MARK + a.id); }
      if (this.putAdopt({ ...a, ...(talk !== undefined ? { talk } : {}) })) n++;
    }
    return n;
  }
  /** A discussion was deleted: what it wrote in stays (「原讨论已删除」), or goes too when you asked for that. */
  talkDeleted(key: string, withTraces: boolean) {
    for (const a of this.adoptsOf(key)) { if (withTraces) this.dropAdopt(a.id); else { a.talkGone = true; this.touch(a.note); } }
  }
  /** 清除 AI 痕迹: every record of what AI wrote in goes (the discussions stay). */
  clearAdopts() { for (const a of [...this.adopts.values()]) this.dropAdopt(a.id); }
  /** A note was renamed: what AI wrote into it goes along, and leaves if the new place may not be kept. */
  protected adoptsRenamed(from: string, to: string) {
    for (const a of [...this.adopts.values()]) if (a.note === from) { this.touch(from); a.note = to; if (this.opts.mayKeep([to])) this.touch(to); else { this.adopts.delete(a.id); this.gone.add(ADOPT_MARK + a.id, Math.max(this.now(), a.at), fileOf(from)); } }
  }
}
