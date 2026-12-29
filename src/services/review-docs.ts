// The material a second look goes through (services/review.ts): the notes and documents an answer was written from,
// read again as they are now. A document goes whole where it is not too long (without its list of references), else
// the parts its card was made from, and it is said which. A card of 整理资料 stands for its document: what AI wrote on
// the card is no evidence for what AI says. Never a note where AI is off.
import { aboutTokens } from "../context/attached";
import { aiOffFor } from "../context/privacy";
import { SOURCE_LINKS, foundLink } from "../papers/link";
import { docTexts, isDoc } from "./doc-parts";
import type { Material } from "./review-judge";

export interface DocsHost {
  settings(): { aiOffPaths: readonly string[] };
  readNote?(path: string): Promise<string | null>;
  noteStamp?(path: string): unknown;
  /** The document a card of 整理资料 is about ("" = it is not there any more; null = this note is no card). */
  docOfCard?(path: string): string | null;
}

export interface Wanted { path: string; name: string }

/** A note goes whole up to this many characters; of a longer one its beginning, and it is said so. */
export const NOTE_MAX = 60_000;
/** All of the material together, in tokens: what does not fit any more is named as not looked through. */
export const MATERIAL_MAX = 60_000;

/** The pages of a document out of its text as answers get it (each page after the link to it, doc-parts.ts). */
export function pagesIn(text: string): { text: string; pages: { at: number; n: number }[] } {
  const marks = [...text.matchAll(SOURCE_LINKS())].filter(m => (m.index === 0 || text[m.index - 1] === "\n") && text[m.index + m[0].length] === "\n" && foundLink(m).page > 0), pages: { at: number; n: number }[] = [];
  let out = "";
  marks.forEach((m, i) => {
    const body = text.slice(m.index + m[0].length + 1, marks[i + 1]?.index ?? text.length).trim();
    if (!body) return;
    if (out) out += "\n\n";
    pages.push({ at: out.length, n: foundLink(m).page });
    out += body;
  });
  return { text: out, pages };
}

async function docOf(h: DocsHost, w: Wanted): Promise<Material | null> {
  const got = await docTexts()?.full(w.path).catch(() => null) ?? null, read = got && pagesIn(got.text);
  if (!got || !read?.pages.length) return null;
  const stamp = h.noteStamp?.(w.path);
  return { path: w.path, name: w.name, kind: "doc", text: read.text, pages: read.pages, count: got.pages, whole: got.whole, ...(typeof stamp === "string" && stamp ? { stamp } : {}) };
}

async function noteOf(h: DocsHost, w: Wanted): Promise<Material | null> {
  if (aiOffFor(w.path, h.settings().aiOffPaths)) return null;
  const raw = await h.readNote?.(w.path).catch(() => null) ?? null;
  if (raw === null || !raw.trim()) return null;
  const md = raw.replace(/\r\n?/g, "\n"), cut = md.length > NOTE_MAX, end = cut ? Math.max(md.lastIndexOf("\n", NOTE_MAX), NOTE_MAX >> 1) : md.length;
  return { path: w.path, name: w.name, kind: "note", text: md.slice(0, end), ...(cut ? { cut: true } : {}) };
}

/** Read what is wanted, in this order, as far as one request holds. skipped = what could not be read or did not fit, by name. */
export async function gather(h: DocsHost, wanted: readonly Wanted[], stopped: () => boolean = () => false): Promise<{ docs: Material[]; skipped: string[] }> {
  const docs: Material[] = [], skipped: string[] = [], seen = new Set<string>();
  let used = 0;
  for (const w0 of wanted) {
    const card = isDoc(w0.path) ? null : h.docOfCard?.(w0.path) ?? null, w = card ? { path: card, name: w0.name } : w0;
    if (card === "") { skipped.push(w0.name); continue; }
    if (!w.path || seen.has(w.path)) continue;
    seen.add(w.path);
    if (stopped()) break;
    const m = isDoc(w.path) ? await docOf(h, w) : await noteOf(h, w), size = m ? aboutTokens(m.text) : 0;
    if (!m || (docs.length && used + size > MATERIAL_MAX)) { skipped.push(w.name); continue; }
    used += size;
    docs.push(m);
  }
  return { docs, skipped: [...new Set(skipped)] };
}
