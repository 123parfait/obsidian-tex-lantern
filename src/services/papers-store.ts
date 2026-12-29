// What 整理资料 keeps on this device while many documents are read (0.5.5): which files were looked at, what was read of
// each one but not accepted yet, and which ones you did not want. For this vault only, never written into a note, gone
// from here as soon as a card is made of it. Every document has its own entry: stopping loses at most the one being read.
import type { Seen } from "../papers/many";
import { CARD_WHOLE } from "../papers/sections";
import { loadLocal, saveLocal } from "../platform/vault-local";
import type { Result } from "./papers";

const BOOK = "tex-lantern-papers", ONE = (id: string) => `tex-lantern-paper-${id}`;
/** So many files outside the vault are remembered: they are not opened again to be counted. */
const OUTSIDE = 2000;
interface Book {
  /** path → what was found, as long as the file is the same one (its size and time). */
  seen: Record<string, Seen & { at: string }>;
  waiting: string[];
  no: string[];
  /** What the last ones really took, against what was guessed for them (0 = not known yet). */
  rate: number;
  /** Read whole or in parts when these were counted: counted anew when that changed. */
  whole: boolean | null;
}

export class PaperStore {
  private book: Book;
  /** Read since Obsidian was opened: there also when this device has no room left to keep it. */
  private now = new Map<string, Result>();
  constructor() { const b = loadLocal<Partial<Book>>(BOOK) ?? {}; const same = b.whole === CARD_WHOLE; this.book = { seen: (same && b.seen) || {}, waiting: b.waiting ?? [], no: b.no ?? [], rate: (same && b.rate) || 0, whole: CARD_WHOLE }; }
  private keep() { saveLocal(BOOK, this.book); }

  seen(path: string, at: string): Seen | null { const s = this.book.seen[path]; return s && s.at === at ? s : null; }
  /** Found on this device; files that are gone are forgotten. */
  look(list: readonly (Seen & { at: string })[], there: (path: string) => boolean) {
    for (const s of list) this.book.seen[s.path] = s;
    const old = Object.keys(this.book.seen), out = old.filter(p => this.book.seen[p].outside), drop = new Set(out.slice(0, Math.max(0, out.length - OUTSIDE)));
    for (const p of old) if (this.book.seen[p].outside ? drop.has(p) : !there(p)) delete this.book.seen[p];
    this.keep();
  }

  isWaiting(id: string) { return this.book.waiting.includes(id); }
  isNo(id: string) { return this.book.no.includes(id); }
  put(r: Result) { this.now.set(r.id, r); saveLocal(ONE(r.id), r); if (!this.isWaiting(r.id)) this.book.waiting.push(r.id); this.keep(); }
  get(id: string): Result | null {
    const r = this.isWaiting(id) ? this.now.get(id) ?? loadLocal<Result>(ONE(id)) : null;
    // (one kept by a version before the card had these parts)
    return r && { ...r, about: r.about ?? { say: "", quotes: [] }, flow: r.flow ?? [], keywords: r.keywords ?? [] };
  }
  /** Looked at: its card is made, or you did not want it. */
  drop(id: string, no = false) {
    this.book.waiting = this.book.waiting.filter(x => x !== id);
    this.book.no = this.book.no.filter(x => x !== id);
    if (no) this.book.no.push(id);
    this.now.delete(id); saveLocal(ONE(id), null);
    this.keep();
  }
  /** Topics of what waits: the next one may take one of them. */
  topics(): string[] { return [...new Set(this.book.waiting.map(id => this.get(id)?.topic ?? "").filter(Boolean))]; }
  get rate() { return this.book.rate; }
  used(rate: number) { if (rate > 0) { this.book.rate = Math.round(rate * 1e4) / 1e4; this.keep(); } }
}
