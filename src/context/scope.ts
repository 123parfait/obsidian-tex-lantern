// What part of THIS note goes along with a request from the box. Since user 12-22 you choose a range under the box,
// 「笔记范围：自动 / 这一篇 / 这个文件夹 / 整个笔记库」 (context/find-parts.ts finds passages of other notes for the last two
// and for auto): for this note all four send the whole note. The old parts (para, section, none) are still worked out
// here for older records and tests:
//   para     the paragraph you are in, or (on an empty line) the one right above: a formula, a table or a code block
//            is one paragraph, whole
//   section  the part under the heading above the place (to the next heading of the same or a higher level); no
//            heading above it → the note from its start ("未命名内容")
//   note     the whole note
// Never more than LIMIT characters: a longer part is cut around the place, on paragraph edges, so a formula, a table
// or a code block is never cut in half. The properties block at the top is never part of it. No editor here.
import { bodyStart } from "./identity";
import { DEEP_AFTER, DEEP_BEFORE } from "./prompts";
import type { NoteText } from "./request";

/** The range you choose under the box: where a request reads (see the top of the file). */
export type RefScope = "auto" | "note" | "folder" | "vault";
export const REF_SCOPES: readonly RefScope[] = ["auto", "note", "folder", "vault"];
/** A part of this note (the ranges all mean the whole note; the rest are kept for older records and tests). */
export type NotePart = RefScope | "none" | "para" | "section";
/** A range kept from before 12-22 (只有问题/这一段/这一节/整篇) read as one of today's. */
export const scopeOf = (v: unknown): RefScope => (REF_SCOPES.includes(v as RefScope) ? v as RefScope : v === "none" ? "auto" : "note");

/** At most this much of the note goes along (the same as a deep request around its place). */
export const LIMIT = DEEP_BEFORE + DEEP_AFTER;

/** What goes along: the text before the place and after it (both "" = only your words). */
export interface RefText { before: string; after: string; /** The part had to be cut around the place. */ cut: boolean; /** Where the two begin in the note. */ at?: [number, number] }

interface Lines { readonly length: number; readonly lines: number; line(n: number): { from: number; to: number; text: string }; lineAt(pos: number): { from: number; to: number; text: string; number: number } }

const isFence = (t: string) => /^\s*(```|~~~)/.test(t);
const isMathFence = (t: string) => t.trim() === "$$" || (/^\s*\$\$/.test(t) && !/\$\$\s*$/.test(t.trim().slice(2)));

/** The blocks of lines (paragraphs; a fenced code block or a $$ block is one, blank lines inside it too). */
function blocks(doc: Lines, from: number, to: number): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  let start = -1, fence = "", math = false;
  for (let n = doc.lineAt(from).number; n <= doc.lines; n++) {
    const l = doc.line(n);
    if (l.from > to) break;
    const blank = !l.text.trim();
    if (fence || math) {
      if (fence && isFence(l.text) && l.text.trim().startsWith(fence)) fence = "";
      else if (math && /\$\$\s*$/.test(l.text.trim())) math = false;
      continue;
    }
    if (blank) { if (start >= 0) { out.push({ from: start, to: doc.line(n - 1).to }); start = -1; } continue; }
    if (start < 0) start = l.from;
    if (isFence(l.text)) fence = l.text.trim().slice(0, 3);
    else if (isMathFence(l.text)) math = true;
  }
  if (start >= 0) out.push({ from: start, to: Math.min(to, doc.length) });
  return out;
}

const heading = (t: string) => /^(#{1,6})\s/.exec(t)?.[1].length ?? 0;

/** [from, to) of the part a scope means, before any cutting (null = nothing). */
export function scopeRange(doc: Lines, pos: number, scope: NotePart): { from: number; to: number } | null {
  const body = bodyStart(doc as unknown as NoteText);
  if (scope === "none" || doc.length <= body) return null;
  pos = Math.max(body, Math.min(pos, doc.length));
  if (scope === "note" || scope === "auto" || scope === "folder" || scope === "vault") return { from: body, to: doc.length };
  if (scope === "section") {
    const at = doc.lineAt(pos).number;
    let from = body, level = 0;
    for (let n = at; n >= 1; n--) { const l = doc.line(n); if (l.from < body) break; const h = heading(l.text); if (h) { from = l.from; level = h; break; } }
    let to = doc.length;
    for (let n = at + 1; n <= doc.lines; n++) {
      const h = heading(doc.line(n).text);
      if (h && (!level || h <= level)) { let m = n - 1; while (m > 1 && !doc.line(m).text.trim()) m--; to = doc.line(m).to; break; }
    }
    return to > from ? { from, to } : null;
  }
  // para: the block the place is in, else the last one that ends before it (looked for near the place only)
  const all = blocks(doc, Math.max(body, pos - LIMIT), Math.min(doc.length, pos + LIMIT));
  const inside = all.find(b => pos >= b.from && pos <= b.to);
  if (inside) return inside;
  const above = [...all].reverse().find(b => b.to <= pos);
  return above ?? null;
}

/** What of this note goes along. hole = the selected text a request changes: it is sent as such, so it is left out. */
export function refText(doc: Lines & NoteText, pos: number, scope: NotePart, hole?: { from: number; to: number }): RefText {
  const r = scopeRange(doc, pos, scope);
  if (!r) return { before: "", after: "", cut: false };
  let { from, to } = r, cut = false;
  if (to - from > LIMIT) {
    // around the place (as much as a deep request reads on each side), on the edges of whole blocks
    const p = Math.max(from, Math.min(pos, to));
    let a = Math.max(from, p - DEEP_BEFORE), b = Math.min(to, p + DEEP_AFTER);
    const inner = blocks(doc, from, to).filter(x => x.from >= a && x.to <= b);
    if (inner.length) { a = inner[0].from; b = inner[inner.length - 1].to; }
    from = a; to = b; cut = true;
  }
  const at = Math.max(from, Math.min(pos, to));
  const next = hole ? Math.min(to, Math.max(hole.to, from)) : at;
  return { before: doc.sliceString(from, hole ? Math.max(from, Math.min(hole.from, to)) : at), after: doc.sliceString(next, to), cut, at: [from, next] };
}

/** How many characters go along. */
export const refSize = (r: RefText) => r.before.length + r.after.length;
