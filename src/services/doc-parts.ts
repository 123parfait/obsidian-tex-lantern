// A document of 整理资料 as something an answer can rest on (0.5.5, 继续讨论): the parts of it that matter, each page with
// its link before it. Read again from the file when it is needed, so a sentence kept in an answer can still be found, and
// a click on it goes to its page. Only the documents of your cards; one in a folder where AI is off is never read.
import type { App } from "obsidian";
import { aiOffFor } from "../context/privacy";
import { SOURCE_LINKS, type Found, foundLink, isOutside, readOutside, targetOf } from "../papers/link";
export { isDoc } from "../papers/link";
import { outsideDoc, vaultPdf } from "./lost-pdf";
import { vaultDoc } from "./pdf-docs";
import type { Doc } from "./pdf-docs";

export async function docOf(app: App, path: string): Promise<Doc | null> {
  if (!isOutside(path)) { const f = vaultPdf(app, path); return f && vaultDoc(app, f); }
  return outsideDoc(readOutside(path)?.id ?? "");
}

export interface DocText { text: string; /** Every page of it, but its list of references. */ whole: boolean; pages: number; /** …also of one too long to go whole: searched on this computer, never sent as it is. */ every?: string }
/** So many characters of documents are kept at once (a paper has some 60,000). */
const KEEP = 3_000_000;
/** The texts there were asked for (null = no reader here: the plugin is off, or a test). */
export class DocTexts {
  private had = new Map<string, DocText & { stamp: string }>();
  constructor(private app: App, private aiOff: () => readonly string[], private build: (doc: Doc, path: string) => Promise<DocText | null>, /** Where these words stand on that page. */ private place?: (doc: Doc, page: number, words: string, end?: number) => Promise<string>) {}
  /** The text at this moment (null = it cannot be read: gone, changed, no computer). */
  async text(path: string): Promise<string | null> { const d = await this.full(path); return d && (d.every ?? d.text); }
  async full(path: string): Promise<DocText | null> {
    if (!isOutside(path) && aiOffFor(path, this.aiOff())) return null;
    const doc = await docOf(this.app, path), was = this.had.get(path);
    if (!doc) return null;
    if (was?.stamp === doc.stamp) return was;
    const got = await this.build(doc, path).catch(() => null);
    if (got) {
      this.had.delete(path); this.had.set(path, { ...got, stamp: doc.stamp });
      let size = 0; // (the ones read last stay)
      for (const [p, d] of [...this.had].reverse()) { size += d.text.length + (d.every?.length ?? 0); if (size > KEEP && p !== path) this.had.delete(p); }
    }
    return got;
  }
  /** Where a click on these words of its text goes: their page, and there the very sentence. */
  async target(path: string, [from, to]: readonly [number, number]): Promise<string> {
    const text = await this.text(path), at = text === null ? null : pageLink(text, from);
    if (!text || !at) return path;
    // (words that run over to the next page have its link between them)
    const marks = [...text.slice(from, to).matchAll(SOURCE_LINKS())], words = marks.length ? text.slice(from, from + marks[0].index) : text.slice(from, to), rest = marks.length ? text.slice(from + marks[0].index + marks[0][0].length, to) : "";
    const doc = this.place && await docOf(this.app, path), spot = doc ? await this.place!(doc, at.page, words + rest, rest ? at.page + 1 : undefined).catch(() => "") : "";
    return targetOf({ link: at.link, page: at.page, spot });
  }
  /** The place of these words on a page, for a link that lights them up ("" = not sure). */
  async spot(path: string, page: number, words: string): Promise<string> {
    const doc = this.place && await docOf(this.app, path);
    return doc ? await this.place!(doc, page, words).catch(() => "") : "";
  }
  /** Something else after it changed (one outside is looked at when it is read). */
  stamp(path: string): unknown { const f = isOutside(path) ? null : vaultPdf(this.app, path); return isOutside(path) ? path : f && `${f.stat.mtime}:${f.stat.size}`; }
}
let texts: DocTexts | null = null;
export const docTexts = () => texts;
export const setDocTexts = (t: DocTexts | null) => { texts = t; };

/** The link to the page this place of its text stands on. */
export function pageLink(text: string, at: number): Found | null {
  let last: Found | null = null;
  for (const m of text.matchAll(SOURCE_LINKS())) { if (m.index > at) break; const f = foundLink(m); if (f.page) last = f; }
  return last;
}
