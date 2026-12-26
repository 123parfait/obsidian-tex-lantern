// What was deleted here or on another device (discussions by key, records of what AI wrote in by ADOPT_MARK + id): when,
// and in which file that is said, so a synced copy does not bring it back. Pure.
import type { GoneMark } from "./history-format";

/** How long a deleted discussion is remembered as deleted. */
export const GONE_DAYS = 90;

export class GoneBook {
  private marks = new Map<string, { at: number; file: string }>();
  /** Deleted at this time or later than `at`. */
  since(key: string, at: number): boolean { return this.at(key) >= at; }
  add(key: string, at: number, file: string) { this.marks.set(key, { at, file }); }
  /** A mark read from a file: the latest one counts. */
  read(key: string, at: number, file: string) { if (!this.since(key, at)) this.add(key, at, file); }
  /** When it was deleted (-1 = it was not). */
  at(key: string): number { return this.marks.get(key)?.at ?? -1; }
  files(): string[] { return [...this.marks.values()].map(g => g.file); }
  delete(key: string) { this.marks.delete(key); }
  clear() { this.marks.clear(); }
  /** The marks a file holds (the ones too old are forgotten). */
  of(file: string, now: number): GoneMark[] {
    const since = now - GONE_DAYS * 86_400_000, out: GoneMark[] = [];
    for (const [key, g] of [...this.marks]) { if (g.at < since) this.marks.delete(key); else if (g.file === file) out.push([key, g.at]); }
    return out;
  }
}
