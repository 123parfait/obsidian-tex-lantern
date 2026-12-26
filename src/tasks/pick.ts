// Picking parts of an answer with the keyboard: the answer is cut into items that can be lit one at a time and
// kept. An item is one sentence of a paragraph, or a whole formula, table, code block, list item, quote or
// heading: never half of one. Put together in order, the items are exactly the answer (every empty line belongs
// to the item before it). What you kept goes into the note in the order of the answer. No Obsidian, no editor.
import { fenceAfter } from "./pieces";

/** One thing to light up and keep. para: which paragraph (or list, or block) of the answer it belongs to. */
export interface PickItem { src: string; para: number; whole: boolean }

const blank = (l: string) => !l.trim();
const LIST = /^\s*(?:[-*+]|\d{1,9}[.)])\s+\S/;
const QUOTE = /^\s{0,3}>/, TABLE = /^\s*\|/, HEAD = /^\s{0,3}#{1,6}\s/, RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/, FENCE = /^\s*(?:`{3,}|~{3,})/;
const indentOf = (l: string) => l.length - l.trimStart().length;
/** A line that starts something that is not running text. */
const startsBlock = (l: string) => FENCE.test(l) || l.trimStart().startsWith("$$") || TABLE.test(l) || HEAD.test(l) || QUOTE.test(l) || RULE.test(l) || LIST.test(l);

const PAIRS: Record<string, string> = { "“": "”", "‘": "’", "「": "」", "『": "』", "（": "）", "(": ")", "《": "》", "【": "】", "[": "]", '"': '"' };
const CLOSERS = "”’」』）)】》〉］]\"'";
/** Words that end with a dot and do not end a sentence (tested on what stands right before the dot). */
const SHORT = /(?:^|[^A-Za-z])(?:e\.g|i\.e|etc|vs|cf|al|Figs?|Eqs?|Sec|Ch|No|Dr|Mrs?|Ms|Prof|St|approx|resp|ca|[A-Z])$/;

/**
 * Where the stretch that starts at `i` ends, when it must stay in one piece: code, a formula, bold or highlighted
 * words, a link, something in brackets or quotes. -1 = nothing of that kind starts here.
 */
function spanEnd(t: string, i: number): number {
  const ch = t[i], next = t[i + 1] ?? "";
  if (ch === "\\") return Math.min(t.length, i + 2);
  if (ch === "`") { let k = 1; while (t[i + k] === "`") k++; const j = t.indexOf("`".repeat(k), i + k); return j < 0 ? -1 : j + k; }
  if (ch === "$") {
    if (next === "$") { const j = t.indexOf("$$", i + 2); return j < 0 ? -1 : j + 2; }
    if (!next || /\s/.test(next)) return -1;
    for (let j = i + 1; j < t.length; j++) if (t[j] === "$" && t[j - 1] !== "\\" && !/\s/.test(t[j - 1])) return j + 1;
    return -1;
  }
  if ((ch === "*" || ch === "_" || ch === "=" || ch === "~") && next === ch) { const j = t.indexOf(ch + ch, i + 2); return j < 0 ? -1 : j + 2; }
  if (ch === "*" && next && !/\s/.test(next)) { const j = t.indexOf("*", i + 1); return j < 0 || j - i > 200 || /\s/.test(t[j - 1]) ? -1 : j + 1; }
  if (ch === "!" && next === "[") return spanEnd(t, i + 1);
  if (ch === "[" && next === "[") { const j = t.indexOf("]]", i + 2); return j < 0 ? -1 : j + 2; }
  if (ch === "<" && /[a-zA-Z/]/.test(next)) { const j = t.indexOf(">", i + 1); return j < 0 ? -1 : j + 1; }
  const close = PAIRS[ch];
  if (!close) return -1;
  // A straight quote after a letter is an apostrophe or closes something: not the start of a quotation
  if (ch === '"' && i > 0 && /\S/.test(t[i - 1]) && !/[（(「『“]/.test(t[i - 1])) return -1;
  let depth = 0;
  for (let j = i + 1; j < t.length; j++) {
    if (t[j] === close && depth === 0) {
      // "[words](address)": the address belongs to it
      if (ch === "[" && t[j + 1] === "(") { const k = t.indexOf(")", j + 2); return k < 0 ? j + 1 : k + 1; }
      return j + 1;
    }
    if (t[j] === ch && close !== ch) depth++; else if (t[j] === close) depth--;
  }
  return -1;
}

/** A paragraph cut into its sentences (each keeps the space after it, so together they are the paragraph). */
export function sentencesOf(t: string): string[] {
  const out: string[] = [], n = t.length;
  let start = 0, i = 0;
  while (i < n) {
    const skip = spanEnd(t, i);
    let ch = t[i], j = i + 1;
    if (skip > i) {
      // Quoted, bracketed or bold words that end with a full stop of their own: the sentence ends with them
      // (a Latin stop only before a space and a capital, or at the very end)
      const two = "*_=~".includes(t[skip - 1]), last = '"”’」』）)*_=~'.includes(t[skip - 1]) ? t[skip - (two ? 3 : 2)] ?? "" : "";
      const whole = !!last && ("。！？".includes(last) || (".!?".includes(last) && /^(\s+[A-Z]|\s*$)/.test(t.slice(skip, skip + 8))));
      if (!whole) { i = skip; continue; }
      ch = "！"; j = skip;
    }
    let ends = "。！？；!?".includes(ch);
    if (ch === "." && t[i + 1] !== "." && t[i - 1] !== ".") ends = !SHORT.test(t.slice(Math.max(0, i - 8), i));
    if (!ends) { i++; continue; }
    while (j < n && "。！？；!?…".includes(t[j])) j++;
    while (j < n && CLOSERS.includes(t[j])) j++;
    const m = /^\[\^[^\]\s]+\]/.exec(t.slice(j, j + 24));
    if (m) j += m[0].length;
    // A Latin mark ends a sentence only before a space (not "3.14", "a.b", "v1.2"), and not when small letters go on
    if (".!?".includes(ch)) {
      const after = /^(\s*)(\S?)/.exec(t.slice(j, j + 40));
      const gap = after?.[1] ?? "", then = after?.[2] ?? "";
      if (then && ((!gap && !/[\u3000-\u9fff\uff00-\uffef]/.test(then)) || (ch === "." && /[a-z]/.test(then)))) { i = j; continue; }
    }
    while (j < n && /\s/.test(t[j])) j++;
    out.push(t.slice(start, j));
    start = i = j;
  }
  if (start < n) { if (out.length && !t.slice(start).trim()) out[out.length - 1] += t.slice(start); else out.push(t.slice(start)); }
  return out;
}

/** The answer cut into the items you can light up and keep. */
export function pickItems(answer: string): PickItem[] {
  const lines = answer.split("\n"), n = lines.length, out: PickItem[] = [];
  const text = (a: number, b: number) => lines.slice(a, b).map((l, k) => l + (a + k < n - 1 ? "\n" : "")).join("");
  let para = -1, i = 0, lead = "";
  const put = (src: string, whole: boolean) => { out.push({ src: lead + src, para, whole }); lead = ""; };
  /** The empty lines after an item belong to it. */
  const close = (j: number) => { let k = j; while (k < n && blank(lines[k])) k++; if (out.length) out[out.length - 1].src += text(j, k); else lead += text(j, k); return k; };
  while (i < n) {
    const l = lines[i];
    if (blank(l)) { i = close(i); continue; }
    let j = i + 1;
    if (FENCE.test(l)) { let f = fenceAfter("", l); while (j < n && f) { f = fenceAfter(f, lines[j]); j++; } para++; put(text(i, j), true); }
    else if (l.trimStart().startsWith("$$")) {
      let open = (l.split("$$").length - 1) % 2 === 1;
      while (j < n && open) { if ((lines[j].split("$$").length - 1) % 2 === 1) open = false; j++; }
      para++; put(text(i, j), true);
    }
    else if (TABLE.test(l)) { while (j < n && TABLE.test(lines[j])) j++; para++; put(text(i, j), true); }
    else if (QUOTE.test(l)) { while (j < n && QUOTE.test(lines[j])) j++; para++; put(text(i, j), true); }
    else if (HEAD.test(l) || RULE.test(l)) { para++; put(text(i, j), true); }
    else if (LIST.test(l)) {
      // One list is one paragraph; each of its top items (with what hangs under it) is an item
      const base = indentOf(l);
      para++;
      for (;;) {
        j = i + 1;
        let more = false;
        while (j < n) {
          if (blank(lines[j])) {
            let k = j; while (k < n && blank(lines[k])) k++;
            if (k < n && indentOf(lines[k]) > base) { j = k + 1; continue; } // still under this item
            more = k < n && LIST.test(lines[k]) && indentOf(lines[k]) <= base;
            break;
          }
          if (LIST.test(lines[j]) && indentOf(lines[j]) <= base) { more = true; break; }
          if (indentOf(lines[j]) <= base && startsBlock(lines[j])) break;
          j++;
        }
        put(text(i, j), true);
        j = close(j);
        if (!more) break;
        i = j;
      }
    }
    else {
      while (j < n && !blank(lines[j]) && !startsBlock(lines[j])) j++;
      para++;
      for (const s of sentencesOf(text(i, j))) put(s, false);
    }
    i = close(j);
  }
  return out;
}

/** Sentences next to each other in Latin letters need a space between them; Chinese ones do not. */
const latinEdge = (a: string, b: string) => /[\x21-\x7e]$/.test(a) && /^[\x21-\x7e]/.test(b);

/** The kept items as one text, in the order of the answer: what stood together stays together as it was. */
/** `asGiven`: in the order given (待插入 reordered by you), else in the order of the answer. */
export function joinPicked(items: readonly PickItem[], picked: Iterable<number>, asGiven = false): string {
  // an item edited down to nothing ("Ignore" on the answer bar) is left out
  const order = [...new Set(picked)].filter(k => k >= 0 && k < items.length && items[k].src.trim());
  if (!asGiven) order.sort((a, b) => a - b);
  let out = "", last = -1;
  for (const k of order) {
    const it = items[k], before = last < 0 ? null : items[last];
    if (!before) out = it.src;
    else if (last === k - 1) out += it.src;
    else {
      const a = out.trimEnd(), b = it.src.trimStart();
      out = a + (before.para !== it.para ? "\n\n" : it.whole || before.whole ? "\n" : latinEdge(a, b) ? " " : "") + b;
    }
    last = k;
  }
  return out.trim();
}

/** Where the light is, what is kept, and (while Shift extends) where the stretch began and what was kept before it. */
/** whole: ←/→ lit the whole paragraph of `at` (Space keeps it all, Enter puts it all in); ↑/↓ go back to items. */
export interface Picking { at: number; picked: ReadonlySet<number>; anchor?: number; base?: ReadonlySet<number>; whole?: boolean }
export type PickDir = "up" | "down" | "left" | "right";

/** The kept items: those you put in order first, as you put them, then any kept since, in the answer's order. */
export const inOrder = (picked: ReadonlySet<number>, order: readonly number[]): number[] =>
  [...order.filter(k => picked.has(k)), ...[...picked].filter(k => !order.includes(k)).sort((a, b) => a - b)];

/** The items of the paragraph item `at` is in. */
export const paraOf = (items: readonly PickItem[], at: number): number[] => items.flatMap((x, k) => (x.para === items[at]?.para ? [k] : []));

/** What is lit: the item, or its whole paragraph. */
export const litOf = (items: readonly PickItem[], s: Picking): number[] => (s.whole ? paraOf(items, s.at) : [s.at]);

/**
 * An arrow (user, 12-18): ←/→ light a whole paragraph (the first press lights the one the light is in, the next go
 * to the paragraph before / after, never out of this answer). ↑/↓ are items again: from a lit paragraph ↓ starts at
 * its first item and ↑ at its last; else the item before / after (-1 or items.length = out of this answer).
 */
export function pickMove(items: readonly PickItem[], s: Picking, dir: PickDir): Picking | number {
  const para = paraOf(items, s.at), head = para[0] ?? s.at, last = para[para.length - 1] ?? s.at;
  if (dir === "left" || dir === "right") {
    if (!s.whole) return { at: head, picked: s.picked, whole: true };
    const to = dir === "left" ? head - 1 : last + 1;
    return to < 0 || to >= items.length ? { at: head, picked: s.picked, whole: true } : { at: paraOf(items, to)[0], picked: s.picked, whole: true };
  }
  if (s.whole) return { at: dir === "down" ? head : last, picked: s.picked };
  const to = dir === "up" ? s.at - 1 : s.at + 1;
  return to < 0 || to >= items.length ? to : { at: to, picked: s.picked };
}

/** One step of the light. up/down: the item before/after (-1 or items.length = out of this answer). left/right: by paragraph, never out. */
export function pickStep(items: readonly PickItem[], at: number, dir: PickDir): number {
  if (dir === "up") return at - 1;
  if (dir === "down") return at + 1;
  const first = (p: number) => items.findIndex(x => x.para === p), para = items[at]?.para ?? 0;
  if (dir === "left") { const head = first(para); return at > head ? head : para > 0 ? first(para - 1) : at; }
  const next = first(para + 1);
  return next >= 0 ? next : items.length - 1;
}

/** The light moves on (not while extending): what is kept stays. */
export const pickTo = (s: Picking, at: number): Picking => ({ at, picked: s.picked });

/** Shift + a step: everything from where the stretch began to the light is kept, on top of what was kept before. */
export function pickExtend(s: Picking, to: number): Picking {
  const anchor = s.anchor ?? s.at, base = s.base ?? s.picked, picked = new Set(base);
  for (let k = Math.min(anchor, to); k <= Math.max(anchor, to); k++) picked.add(k);
  return { at: to, picked, anchor, base };
}

/** Space: the lit item is kept, or let go again. A lit paragraph: all of it (let go when all of it was kept). The light stays. */
export function pickToggle(s: Picking, items?: readonly PickItem[]): Picking {
  const picked = new Set(s.picked);
  if (s.whole && items) {
    const para = paraOf(items, s.at), all = para.every(k => picked.has(k));
    for (const k of para) { if (all) picked.delete(k); else picked.add(k); }
    return { at: s.at, picked, whole: true };
  }
  if (!picked.delete(s.at)) picked.add(s.at);
  return { at: s.at, picked };
}

/** Everything is kept; when it already is, nothing is. */
export function pickAll(items: readonly PickItem[], s: Picking): Picking {
  return { at: s.at, picked: s.picked.size >= items.length ? new Set() : new Set(items.map((_, k) => k)) };
}

/** The next item (the one before with back) that has these words, around the end and on from the start. -1 = none has them. */
export function pickFind(items: readonly PickItem[], words: string, from: number, back = false): number {
  const q = words.trim().toLowerCase(), n = items.length;
  if (!q || !n) return -1;
  for (let step = 0; step < n; step++) {
    const k = (((from + (back ? -step : step)) % n) + n) % n;
    if (items[k].src.toLowerCase().includes(q)) return k;
  }
  return -1;
}

/** What goes into the note: what is kept, or with nothing kept the lit item alone. */
/** `order`: the kept ones in the order you put them in the preview (待插入 ⠿ / Alt+↑↓); left out = the answer's. */
export const pickedText = (items: readonly PickItem[], s: Picking, order?: readonly number[]): string => (s.picked.size ? (order ? joinPicked(items, inOrder(s.picked, order), true) : joinPicked(items, s.picked)) : s.whole ? joinPicked(items, paraOf(items, s.at)) : (items[s.at]?.src ?? "").trim());

/** Enter (keep) or Shift+Enter (skip): the lit item, or the lit paragraph, is kept or let go; the light goes on to the next one (it stays on the last). */
export function pickTake(items: readonly PickItem[], s: Picking, keep: boolean): Picking {
  const ks = litOf(items, s), picked = new Set(s.picked);
  for (const k of ks) { if (keep) picked.add(k); else picked.delete(k); }
  const next = Math.max(...ks) + 1, whole = s.whole ? { whole: true } : {};
  return { at: next < items.length ? next : s.at, picked, ...whole };
}
