// Where is the cursor? Every rule asks this one place, so "stay quiet here" is decided once.
//
// Places where TeX Lantern stays quiet (no gray text, Tab keeps its normal job):
//   - inside a code block (``` or ~~~), including its closing ``` line
//   - inside `inline code` (only the "close it with `" nudge is allowed)
//   - money: "价格是 $5", "costs $3.50" — a $ followed by a plain number is not a formula,
//     and a new $ typed after an amount on the same line ("$5 和 $") is taken as the next amount
//   - an escaped \$
// Not quiet: the opening ``` line itself (that is where the language is chosen).
export type Mode = "none" | "inline" | "display";

/**
 * text      ordinary note text
 * math      inside $...$ or $$...$$ (see mode / start)
 * fence     inside a code block → quiet
 * fenceHead on the opening ```lang line → only code block rules
 * code      inside `inline code` → quiet except closing it
 */
export type Zone = "text" | "math" | "fence" | "fenceHead" | "code";

export type MathCtx = { mode: Mode; start: number; zone: Zone };

/** "$5", "$3.50", "$1,000 和" — a dollar amount, not the start of a formula. */
export function isMoney(after: string): boolean {
  const m = after.match(/^\d[\d,.]*(.*)$/);
  if (!m) return false;
  const rest = m[1];
  // The formula would end at the next $ on this line; up to there it must look like prose, not TeX
  const until = rest.split("$")[0];
  return !/[\\^_{}=+*/<>|]/.test(until) && (rest === "" || /^[\s,.，。、！？!?)）]/.test(rest) || rest.charCodeAt(0) > 127);
}

/** A document that gives its text before a position (a CodeMirror document: immutable, so one object = one version). */
export interface DocLike { sliceString(from: number, to?: number): string }
const ctxCache = new WeakMap<DocLike, Map<number, MathCtx>>();

/** What carries over from one line to the next: a display formula ($$) or a code block still open. */
interface LineState { mode: Mode; start: number; fence: string }
/** The state at the start of a line, remembered every STEP characters or so (sorted by position). */
interface Point { pos: number; st: LineState }
const STEP = 2000;
const START: LineState = { mode: "none", start: 0, fence: "" };
const points = new WeakMap<DocLike, Point[]>();

/**
 * A new version of a document after an edit whose first change starts at `from` (in the old version): the line states
 * remembered before it still hold (the text before them did not change), so a long note is not scanned from the top
 * again on every keystroke, only from the last remembered line before the cursor. Called by the editor for each edit.
 */
export function carryContext(oldDoc: DocLike, newDoc: DocLike, from: number) {
  const p = points.get(oldDoc);
  if (!p || points.has(newDoc)) return;
  let k = 0;
  while (k < p.length && p[k].pos <= from) k++;
  points.set(newDoc, p.slice(0, k));
}

/**
 * mathContext at pos of this document version, scanned once and then shared by every part of the plugin that asks on
 * the same keystroke (gray text, AI gate, formula preview, Tab out, line checks…). Treat the result as read-only.
 * The scan starts at the last remembered line start before pos (see carryContext), not at the top of the note.
 */
export function contextAt(doc: DocLike, pos: number): MathCtx {
  let m = ctxCache.get(doc);
  if (!m) { m = new Map(); ctxCache.set(doc, m); }
  let c = m.get(pos);
  if (!c) {
    if (m.size >= 16) m.clear();
    c = scanDoc(doc, pos);
    m.set(pos, c);
  }
  return c;
}

function scanDoc(doc: DocLike, pos: number): MathCtx {
  let p = points.get(doc);
  if (!p) { p = []; points.set(doc, p); }
  // The last remembered line start at or before pos
  let lo = 0, hi = p.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (p[mid].pos <= pos) lo = mid + 1; else hi = mid; }
  const at = lo - 1, from = at >= 0 ? p[at].pos : 0;
  const found: Point[] = [];
  let last = from;
  const c = scan(doc.sliceString(from, pos), from, at >= 0 ? p[at].st : START, (abs, st) => {
    if (abs - last >= STEP) { found.push({ pos: abs, st }); last = abs; }
  });
  if (found.length) p.splice(at + 1, 0, ...found);
  return c;
}

/** Scan text up to the cursor once: math mode, where the math started, and which zone the cursor is in. */
export function mathContext(text: string): MathCtx {
  return scan(text, 0, START);
}

/**
 * The scan itself, over text that starts at a line start (absolute position `offset`) in state `from`.
 * lineAt(abs, state) is told the state at each line start it passes.
 */
function scan(text: string, offset: number, from: LineState, lineAt?: (abs: number, st: LineState) => void): MathCtx {
  let mode: Mode = from.mode, start = from.start - offset, fence = from.fence, code = false, lineStart = true, money = false, onFenceLine: "" | "open" | "close" = "";
  let i = 0;
  const n = text.length;
  const mark = () => { if (lineAt && i < n) lineAt(offset + i, { mode, start: start + offset, fence }); };
  while (i < n) {
    if (lineStart) {
      const lead = /^[ \t>]*/.exec(text.slice(i, i + 40))![0].length; // fences may be indented (lists) or quoted
      const marker = text.startsWith("```", i + lead) ? "```" : text.startsWith("~~~", i + lead) ? "~~~" : "";
      if (marker && (!fence || fence === marker)) {
        fence = fence ? "" : marker;
        mode = "none"; code = false;
        const nl = text.indexOf("\n", i);
        if (nl < 0) { onFenceLine = fence ? "open" : "close"; i = n; break; }
        i = nl + 1;
        mark();
        continue;
      }
    }
    lineStart = false;
    const c = text[i];
    if (c === "\n") {
      lineStart = true; code = false; money = false;
      if (mode === "inline") mode = "none";
      i++; mark(); continue;
    }
    if (fence) { i++; continue; }
    if (c === "\\") { i += text[i + 1] === "\n" ? 1 : 2; continue; }
    if (mode === "none" && c === "`") { code = !code; i++; continue; }
    if (code) { i++; continue; }
    if (c === "$") {
      if (text[i + 1] === "$" && i + 1 < n) {
        if (mode === "display" || mode === "inline") mode = "none";
        else { mode = "display"; start = i + 2; }
        i += 2; continue;
      }
      if (mode === "none") {
        const eol = text.indexOf("\n", i);
        const rest = text.slice(i + 1, eol < 0 ? n : eol);
        if (isMoney(rest)) money = true;
        // "$5 和 $" — right after an amount, a fresh $ is most likely the next amount
        else if (!(money && rest === "")) { mode = "inline"; start = i + 1; }
      } else if (mode === "inline") mode = "none";
      i++; continue;
    }
    i++;
  }
  const zone: Zone = onFenceLine === "open" ? "fenceHead" : onFenceLine === "close" || fence ? "fence"
    : code ? "code" : mode !== "none" ? "math" : "text";
  return { mode, start: Math.min(start + offset, offset + n), zone };
}

/** True where no suggestion should appear at all. */
export const isQuiet = (ctx: MathCtx) => ctx.zone === "fence";
