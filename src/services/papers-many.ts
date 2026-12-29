// 整理资料, many at once (0.5.5): the PDFs of a folder or the ones you picked, counted on this device first, then read one by one. Each one
// read is kept at once (papers-store.ts) and waits there until you look at it; only what you accept becomes a card.
import type { App } from "obsidian";
import { aiOffFor } from "../context/privacy";
import { type Count, type Seen, cardTakes, maybeSame, sortOut, workOf } from "../papers/many";
import type { Papers, Result } from "./papers";
import { PaperStore } from "./papers-store";
import type { Doc } from "./pdf-docs";

/** Of this one document, not of the AI: the others go on. Only when nothing comes back so many times in a row is it the AI after all. */
const ITS_OWN = /^(?:timeout|FILTERED)$/, SILENT = 3;

/** What is put in order: the PDFs of a folder of the vault, or the ones you picked on this computer. */
export interface Batch { key: string; name: string; docs(): Doc[]; /** Said under its numbers. */ note?: string; /** The window it was chosen in. */ back?: (() => void) | undefined }
export interface Failed { path: string; why: string }
export interface Row { r: Result; /** The name of the work it may be the same as. */ like: string }
export interface Went { read: number; failed: Failed[]; /** Why it stopped before the end ("" = it did not). */ why: string }
export interface Run { stopped(): boolean; step(done: number, now: string[]): void; onStop(f: () => void): void }

export class ManyPapers {
  readonly store = new PaperStore();
  /** Cards made just now: Obsidian takes a moment before it knows what they say. */
  private made = new Map<string, string>();
  constructor(private app: App, private papers: Papers, private h: { aiOffPaths(): string[]; /** Tokens used today. */ used(): number }) {}

  private off(d: Doc) { return !d.outside && aiOffFor(d.path, this.h.aiOffPaths()); }

  /** Looked through on this device: AI is not asked, nothing leaves. What was looked at before is not opened again. */
  async count(b: Batch, step: (n: number, of: number) => void, stopped: () => boolean): Promise<Count | null> {
    const docs = b.docs(), all: Seen[] = [], fresh: (Seen & { at: string })[] = [];
    const keep = () => { if (fresh.length) this.store.look(fresh.splice(0), p => !!this.app.vault.getAbstractFileByPath(p)); };
    for (const [i, d] of docs.entries()) {
      step(i, docs.length);
      const had = this.off(d) ? { path: d.path, is: "off" as const, id: "", tokens: 0 } : this.store.seen(d.path, d.stamp);
      if (had) { all.push(had); continue; }
      const s = await this.look(d, stopped);
      if (stopped()) { keep(); return null; }
      all.push(s); fresh.push({ ...s, at: d.stamp });
      if (fresh.length >= 20) keep();
    }
    keep();
    return this.sort(all);
  }
  private async look(d: Doc, stopped: () => boolean): Promise<Seen> {
    const about = { path: d.path, ...(d.outside ? { outside: true as const } : {}) }, pdf = await this.papers.open(d).catch(() => "broken" as const);
    if (pdf === "off") throw new Error("no-reader");
    if (typeof pdf === "string") return { ...about, is: pdf, id: "", tokens: 0 };
    try {
      // (what will be read of it, found the same way: the estimate is of these very documents)
      const { send } = await this.papers.parts(pdf, false, stopped);
      return { ...about, is: send.length ? "text" : "scan", id: pdf.id, tokens: cardTakes(send) };
    } finally { pdf.close(); }
  }
  /** Told apart again, after some were read or accepted (nothing is opened for it). */
  again(b: Batch): Count {
    return this.sort(b.docs().flatMap((d): Seen[] => { const had = this.off(d) ? { path: d.path, is: "off" as const, id: "", tokens: 0 } : this.store.seen(d.path, d.stamp); return had ? [had] : []; }));
  }
  private sort(all: Seen[]): Count {
    const known = this.papers.index();
    return sortOut(all, { card: s => (known.ids.has(s.id) || this.just(s.id) ? "same" : known.paths.has(s.path) ? "changed" : null), waiting: id => !!this.store.get(id), no: id => this.store.isNo(id) });
  }
  private just(id: string): boolean { const at = this.made.get(id); return !!at && !!this.app.vault.getAbstractFileByPath(at); }
  /** About how many tokens these take: a guess from the length of each, put right by what the last ones really took. */
  tokens(todo: readonly Seen[]): number { return Math.round(todo.reduce((n, s) => n + s.tokens, 0) * (this.store.rate || 1)); }

  /** Read these, one after the other. What went wrong with one is said at the end; what is wrong with the AI itself stops it. */
  async read(b: Batch, todo: readonly Seen[], run: Run): Promise<Went> {
    const out: Went = { read: 0, failed: [], why: "" }, before = this.h.used(), docs = new Map(b.docs().map(d => [d.path, d]));
    let over = false, silent = 0, asked = 0, guessed = 0, stop: (() => void) | null = null;
    run.onStop(() => { over = true; stop?.(); });
    const say = (now: string[]) => run.step(out.read + out.failed.length, now);
    for (const s of todo) {
      if (over || run.stopped()) break;
      const doc = docs.get(s.path);
      if (!doc) continue;
      say([s.path]);
      try {
        const r = await this.one(doc, f => { stop = f; });
        if (typeof r !== "string") { this.store.put(r); out.read++; silent = 0; if (r.read.length) asked++; }
        else if (r === "no-ai") { out.why = r; break; } else if (r !== "stopped") out.failed.push({ path: s.path, why: r });
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        if (over) break;
        silent = why === "timeout" ? silent + 1 : 0;
        if (ITS_OWN.test(why) && silent < SILENT) out.failed.push({ path: s.path, why }); else { out.why = why; break; }
      } finally { stop = null; if (!over && !out.why) guessed += s.tokens; say([]); }
    }
    const used = this.h.used() - before;
    if (asked && guessed && used > 0) this.store.used(used / guessed);
    return out;
  }
  private async one(doc: Doc, onStop: (f: () => void) => void) {
    const pdf = await this.papers.open(doc).catch(() => "broken" as const);
    if (typeof pdf === "string") return pdf;
    try { return await this.papers.read(doc, pdf, { onStop, topics: this.store.topics() }); } finally { pdf.close(); }
  }

  /** What waits for you, in the order of the folder; one that may be the same work as another says which. */
  rows(b: Batch, c: Count): Row[] {
    const works = this.papers.works(), docs = new Map(b.docs().map(d => [d.path, d]));
    const all = c.waiting.flatMap(s => {
      const had = this.store.get(s.id), doc = docs.get(s.path);
      if (!had || !doc) return [];
      // (it may have been moved or renamed since it was read)
      const r = { ...had, path: s.path, link: this.papers.link(doc, s.id) }, w = workOf(r), like = maybeSame(w, works);
      works.push({ name: w.name || r.path, doi: w.doi });
      return [{ r, like: like?.name ?? "" }];
    });
    // (what you have to decide stands first)
    return [...all.filter(x => x.like), ...all.filter(x => !x.like)];
  }

  /** The ticked ones become cards; the others are not asked again. How many could not be written. */
  async accept(rows: readonly Row[], ticked: (id: string) => boolean): Promise<{ made: number; failed: number }> {
    const out = { made: 0, failed: 0 }, known = this.papers.index().ids;
    for (const { r } of rows) {
      if (!ticked(r.id)) { this.store.drop(r.id, true); continue; }
      try { if (!known.has(r.id) && !this.just(r.id)) this.made.set(r.id, (await this.papers.save(r)).path); this.store.drop(r.id); out.made++; } catch { out.failed++; }
    }
    return out;
  }
}
