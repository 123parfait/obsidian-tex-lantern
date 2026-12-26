// Pictures side by side, the text half (no Obsidian, no editor): which lines are rows of pictures, and what a move or
// a new width writes. A row is plain Markdown, "![[a.png|345]] ![[b.png|345]]": several pictures on one line, with
// Obsidian's own width numbers. Nothing else is ever written, so a note reads the same without TeX Lantern.

/** More than this on one line is left as Obsidian shows it, and nothing can be dropped into it. */
export const MAX_IN_ROW = 4;
/** Pictures this small (all of them) are icons in a line, not a row of pictures. */
const ICON = 64;
const PICTURE = /\.(?:png|jpe?g|gif|bmp|svg|webp|avif)$/i;
/** Web addresses Obsidian turns into players, not pictures. */
const PLAYER = /^https?:\/\/(?:[\w-]+\.)*(?:youtube\.com|youtu\.be|twitter\.com|x\.com)\//i;

export interface Pic {
  /** Its text, as written. */
  raw: string;
  /** The file or web address it shows. */
  link: string;
  /** Its width number, or null. */
  width: number | null;
}

const EMBED = /!\[\[([^[\]|\n]+)((?:\|[^[\]|\n]*)*)\]\]|!\[((?:\\.|[^[\]\\\n])*)\]\((<[^<>\n]+>|(?:[^\s()<>]|\([^\s()<>]*\))+)(\s+(?:"[^"\n]*"|'[^'\n]*'))?\)/y;
const SIZE = /^\s*(\d{1,5})(?:x\d{1,5})?\s*$/;

const plainLink = (link: string) => link.replace(/[#?].*$/, "").trim();
const decoded = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

/** The pictures of a line that holds nothing else (at most 3 spaces before them), or null. */
export function picsOf(line: string): Pic[] | null {
  if (!line.includes("![") || /^(?: {4}|\t)/.test(line)) return null;
  const out: Pic[] = [];
  let at = line.length - line.trimStart().length;
  const end = line.trimEnd().length;
  while (at < end) {
    EMBED.lastIndex = at;
    const m = EMBED.exec(line);
    if (!m) return null;
    const wiki = m[1] !== undefined;
    const link = wiki ? m[1].trim() : decoded(m[4].replace(/^<|>$/g, ""));
    const web = /^https?:\/\//i.test(link);
    if (web ? PLAYER.test(link) : !PICTURE.test(plainLink(link))) return null;
    const size = SIZE.exec((wiki ? m[2] : m[3].includes("|") ? m[3] : "|" + m[3]).split("|").pop() ?? "");
    out.push({ raw: m[0], link, width: size && +size[1] > 0 ? +size[1] : null });
    at = m.index + m[0].length;
    while (at < end && (line[at] === " " || line[at] === "\t")) at++;
  }
  return out.length ? out : null;
}

/** The pictures of a line shown side by side: 2 to MAX_IN_ROW of them, not all icons. */
export function rowOf(line: string): Pic[] | null {
  const pics = picsOf(line);
  return pics && isRow(pics.map(p => p.width)) ? pics : null;
}
export const isRow = (widths: (number | null)[]) =>
  widths.length >= 2 && widths.length <= MAX_IN_ROW && !widths.every(w => w !== null && w <= ICON);

/** The same picture with another width number (null = none). Its other words (a caption, a title) stay. */
export function withWidth(raw: string, width: number | null): string {
  const tail = width === null ? "" : "|" + Math.max(1, Math.round(width));
  const wiki = /^!\[\[([^|\]]+)(.*)\]\]$/.exec(raw);
  if (wiki) {
    const parts = wiki[2].split("|").slice(1);
    if (parts.length && SIZE.test(parts[parts.length - 1])) parts.pop();
    return `![[${wiki[1]}${parts.map(p => "|" + p).join("")}${tail}]]`;
  }
  const close = raw.lastIndexOf("](");
  let alt = raw.slice(2, close);
  if (SIZE.test(alt)) alt = "";
  else if (alt.includes("|") && SIZE.test(alt.slice(alt.lastIndexOf("|") + 1))) alt = alt.slice(0, alt.lastIndexOf("|"));
  return `![${alt}${tail}${raw.slice(close)}`;
}

/** The text of a row: its pictures with these widths (null = no numbers: the row shares its line at equal heights). */
export const rowText = (raws: string[], widths: number[] | null) => raws.map((r, i) => withWidth(r, widths ? widths[i] : null)).join(" ");

/** Widths at which pictures of these shapes (width ÷ height) are equally high and fill `total`; null = a shape is not known. */
export function equalWidths(shapes: (number | null)[], total: number): number[] | null {
  if (total < 40 * shapes.length || shapes.some(s => s === null || !(s > 0))) return null;
  const sum = (shapes as number[]).reduce((a, b) => a + b, 0);
  return (shapes as number[]).map(s => Math.max(1, Math.floor(total * s / sum)));
}

// ── Moves ──

/** What the edits need to know of a note (CodeMirror's Text fits). Lines count from 1. */
export interface Lines { lines: number; line(n: number): { from: number; to: number; text: string } }
/** A picture: the line it is on, and which one of that line. */
export interface At { line: number; index: number }
/** Where it goes: into the row on that line, before its picture number `index`; or a line of its own above / below it. */
export type Goal = { line: number; index: number } | { line: number; side: "above" | "below" };
export interface Edit { from: number; to: number; insert: string }

/** Whether that move would change anything, and may be done. */
export function canMove(doc: Lines, from: At, to: Goal): boolean {
  const src = picsOf(doc.line(from.line).text), dst = picsOf(doc.line(to.line).text);
  if (!src || !dst || !src[from.index]) return false;
  if ("side" in to) return from.line !== to.line || src.length > 1;
  if (from.line === to.line) return to.index !== from.index && to.index !== from.index + 1;
  return dst.length < MAX_IN_ROW;
}

/** Removes a line and one of the two empty lines that would then meet. */
function removeLine(doc: Lines, n: number): Edit {
  const blank = (k: number) => k < 1 || k > doc.lines || !doc.line(k).text.trim();
  const last = n < doc.lines && blank(n - 1) && blank(n + 1) ? n + 1 : n;
  if (last < doc.lines) return { from: doc.line(n).from, to: doc.line(last + 1).from, insert: "" };
  const first = last > n || n === 1 || !blank(n - 1) ? n : n - 1;
  return { from: first > 1 ? doc.line(first - 1).to : doc.line(first).from, to: doc.line(last).to, insert: "" };
}

/**
 * The edits of a move, or null when it may not be done. `widths` gives a row its numbers, from its pictures in their
 * new order; a picture alone on its line again has none (it shows at its own size).
 */
export function moveEdits(doc: Lines, from: At, to: Goal, widths: (pics: Pic[]) => number[] | null): Edit[] | null {
  if (!canMove(doc, from, to)) return null;
  const srcLine = doc.line(from.line), dstLine = doc.line(to.line);
  const src = picsOf(srcLine.text)!, moved = src[from.index];
  const rest = src.filter((_, i) => i !== from.index);
  const text = (pics: Pic[]) => rowText(pics.map(p => p.raw), pics.length > 1 ? widths(pics) : null);
  const whole = (l: { from: number; to: number }, insert: string): Edit => ({ from: l.from, to: l.to, insert });

  if (from.line === to.line) {
    if ("side" in to) return [whole(srcLine, to.side === "above" ? `${text([moved])}\n\n${text(rest)}` : `${text(rest)}\n\n${text([moved])}`)];
    const next = rest.slice();
    next.splice(to.index > from.index ? to.index - 1 : to.index, 0, moved);
    // The same pictures in another order keep the widths they have
    return [whole(srcLine, next.map(p => p.raw).join(" "))];
  }
  const leave = rest.length ? whole(srcLine, text(rest)) : removeLine(doc, from.line);
  let come: Edit;
  if ("side" in to) {
    // A line of its own, with an empty line on both sides, so the reading view shows it on its own too
    const alone = text([moved]);
    const near = to.line + (to.side === "above" ? -1 : 1);
    const gap = near >= 1 && near <= doc.lines && doc.line(near).text.trim() ? "\n" : "";
    come = to.side === "above"
      ? { from: dstLine.from, to: dstLine.from, insert: `${gap}${alone}\n\n` }
      : { from: dstLine.to, to: dstLine.to, insert: `\n\n${alone}${gap}` };
  } else {
    const next = picsOf(dstLine.text)!;
    next.splice(to.index, 0, moved);
    come = whole(dstLine, text(next));
  }
  return come.from < leave.from || (come.from === leave.from && come.to <= leave.from) ? [come, leave] : [leave, come];
}

/** The nearest line with pictures only at or above `n`, over empty lines; 0 = none. */
export function picLineAbove(doc: Lines, n: number): number {
  for (let k = n; k >= 1; k--) {
    const t = doc.line(k).text;
    if (picsOf(t)) return k;
    if (t.trim()) return 0;
  }
  return 0;
}

// ── Finding the rows of a note ──

/** What can start or end a part of the note where text is only text (code, formulas, comments, properties). */
export const AREA = /```|~~~|\$\$|%%|^---\s*$|<!--|-->/m;

/** The lines (from 1) shown as rows: not inside code, formulas, comments or the properties at the top. */
export function findRows(lines: Iterable<string>): { line: number; pics: Pic[] }[] {
  const out: { line: number; pics: Pic[] }[] = [];
  let n = 0, fence = "", closing: "$$" | "%%" | "-->" | "---" | "" = "";
  for (const t of lines) {
    n++;
    if (n === 1 && /^---\s*$/.test(t)) { closing = "---"; continue; }
    if (closing === "---") { if (/^(?:---|\.\.\.)\s*$/.test(t)) closing = ""; continue; }
    if (closing) { if (t.includes(closing)) closing = ""; continue; }
    if (t.includes("```") || t.includes("~~~")) {
      const f = /^\s*(?:>\s*)*(?:[-*+]\s+|\d+[.)]\s+)?(`{3,}|~{3,})(.*)$/.exec(t);
      if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = ""; continue; }
      if (f && !(f[1][0] === "`" && f[2].includes("`"))) { fence = f[1]; continue; }
    }
    if (fence) continue;
    if (t.includes("![")) { const pics = rowOf(t); if (pics) { out.push({ line: n, pics }); continue; } }
    for (const [open, close] of [["$$", "$$"], ["%%", "%%"], ["<!--", "-->"]] as const) {
      const at = t.indexOf(open);
      if (at < 0) continue;
      const odd = open === "<!--" ? t.lastIndexOf(open) > t.lastIndexOf(close) : (t.split(open).length - 1) % 2 === 1;
      if (odd) { closing = close; break; }
    }
  }
  return out;
}
