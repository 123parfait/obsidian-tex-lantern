// What AI changed in a piece of text, one change at a time (spec v0.9 T4 逐处修改). The text is cut in units the way a
// reader sees it: English by words, Chinese by words (the browser's own word segmenter), and a formula, inline code,
// a link or a citation as one unit each. Changes one or two words apart are one change. When most of it changed (about
// six in ten) or the order of sentences changed, it is one change for the whole text (compared above/below).
// No editor here: offsets are into the old text.
import { importantOf } from "./important";
import { numberChanges } from "./number-changes";

export interface Change {
  /** [from, to) of the old text it replaces (from === to: words added there). */
  from: number;
  to: number;
  /** The old words and the new ones. */
  old: string;
  insert: string;
  /** Why it must be looked at (numbers, units, formulas, references, negation, comparison); empty = an ordinary one. */
  why: string[];
}

export interface Changes { changes: Change[]; /** One change for the whole text (most of it is new). */ whole: boolean }

/** A formula, inline code, a link, a citation, a footnote: one unit each. */
const ATOM = /\$\$[\s\S]*?\$\$|\$[^$\n]+\$|`[^`\n]+`|!?\[\[[^\]\n]+\]\]|\[@[^\]\n]+\]|\[\^[^\]\n]+\]|!?\[[^\]\n]*\]\([^)\n]*\)/g;

type Seg = { segment(s: string): Iterable<{ segment: string }> };
let seg: Seg | null | undefined;
function segmenter(): Seg | null {
  if (seg !== undefined) return seg;
  const S = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: string }) => Seg }).Segmenter;
  try { seg = S ? new S("zh", { granularity: "word" }) : null; } catch { seg = null; }
  return seg;
}

/** The units of a text, in order; joined they give the text back. */
export function units(text: string): string[] {
  const out: string[] = [];
  const words = (s: string) => {
    if (!s) return;
    const sg = segmenter();
    if (sg) { for (const p of sg.segment(s)) out.push(p.segment); return; }
    out.push(...(s.match(/[A-Za-z0-9_'’.-]+|\s+|[\u3400-\u9fff]|[^\sA-Za-z0-9_\u3400-\u9fff]/g) ?? [s]));
  };
  let last = 0;
  for (const m of text.matchAll(ATOM)) { words(text.slice(last, m.index)); out.push(m[0]); last = (m.index ?? 0) + m[0].length; }
  words(text.slice(last));
  return out;
}

/** Most cells the edit search may keep (about 32 MB): past it the text is taken as rewritten as a whole. */
const MAX_CELLS = 8_000_000;

/** Equal / delete / insert steps from a to b (Myers, the shortest edit); null = too far apart to say in time. */
function steps(a0: string[], b0: string[]): ("=" | "-" | "+")[] | null {
  // the same start and end are left out of the search (most rewrites touch the middle only)
  let p = 0, q = 0;
  while (p < a0.length && p < b0.length && a0[p] === b0[p]) p++;
  while (q < a0.length - p && q < b0.length - p && a0[a0.length - 1 - q] === b0[b0.length - 1 - q]) q++;
  const mid = myers(a0.slice(p, a0.length - q), b0.slice(p, b0.length - q));
  return mid && [...Array<"=">(p).fill("="), ...mid, ...Array<"=">(q).fill("=")];
}

function myers(a: string[], b: string[]): ("=" | "-" | "+")[] | null {
  const n = a.length, m = b.length, max = n + m, off = max + 1;
  const v = new Int32Array(2 * max + 3), trace: Int32Array[] = [];
  for (let d = 0; d <= max; d++) {
    if ((d + 1) * (2 * max + 3) > MAX_CELLS) return null;
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) {
        const out: ("=" | "-" | "+")[] = [];
        let cx = n, cy = m;
        for (let dd = d; dd > 0; dd--) {
          const pv = trace[dd], kk = cx - cy;
          const prevK = kk === -dd || (kk !== dd && pv[off + kk - 1] < pv[off + kk + 1]) ? kk + 1 : kk - 1;
          const px = pv[off + prevK], py = px - prevK;
          while (cx > px && cy > py) { out.push("="); cx--; cy--; }
          out.push(cx === px ? "+" : "-");
          if (cx === px) cy--; else cx--;
        }
        while (cx > 0 && cy > 0) { out.push("="); cx--; cy--; }
        return out.reverse();
      }
    }
  }
  return [];
}

/**
 * Why one change is important, read with the words right beside it: of "15 克" → "15 毫升" only the unit changed, and
 * "克" alone says nothing (12-26). The words beside are the same on both sides, so they add no reason of their own.
 */
function whyOf(text: string, from: number, to: number, insert: string): string[] {
  const left = /[^，。；、,;\n$[\]]{0,14}$/.exec(text.slice(Math.max(0, from - 14), from))![0], right = /^[^，。；、,;\n$[\]]{0,14}/.exec(text.slice(to, to + 14))![0];
  return importantOf(left + text.slice(from, to) + right, left + insert + right);
}

/** Longer texts than this are not compared as a whole first. */
const LONG = 4000;
/** The sentence a change stands in, or the row of a table: what a number there is said of does not reach further, and a long review stays quick. */
function around(text: string, from: number, to: number): [number, number] {
  const line = from ? text.lastIndexOf("\n", from - 1) + 1 : 0, ends = /^\s*\|/.test(text.slice(line, line + 20)) ? /\n/ : /[。；;!?！？\n]/;
  let a = from, b = to;
  while (a > 0 && !ends.test(text[a - 1])) a--;
  while (b < text.length && !ends.test(text[b])) b++;
  return [a, b];
}
/**
 * A change that leaves the digits and says them of something else (每公斤 10 元 → 每斤 10 元, 每天 and 每周 changed round)
 * must be looked at too: is it only this one that is taken, is a number of its sentence another one?
 */
function saidElse(old: string, neu: string): (r: { from: number; to: number; ins: string }) => boolean {
  if (old.length <= LONG && !numberChanges(old, neu)) return () => false;
  return r => { const [a, b] = around(old, r.from, r.to); return numberChanges(old.slice(a, b), old.slice(a, r.from) + r.ins + old.slice(r.to, b)) !== null; };
}
/** …and all of it as one change. */
const whyAll = (old: string, neu: string): string[] => { const why = importantOf(old, neu); return why.length || !numberChanges(old, neu) ? why : ["数字"]; };

const isWord = (u: string) => /\S/.test(u) && !/^[\s\p{P}]+$/u.test(u);

/** The changes from `old` to `neu`, one or two words apart joined into one. */
export function changesOf(old: string, neu: string): Changes {
  if (old === neu) return { changes: [], whole: false };
  const a = units(old), b = units(neu), ops = steps(a, b);
  if (!ops) return { changes: [{ from: 0, to: old.length, old, insert: neu, why: whyAll(old, neu) }], whole: true };
  // runs of changes, in old-text offsets
  type Run = { from: number; to: number; ins: string; gapAfter: string[] };
  const runs: Run[] = [];
  let i = 0, j = 0, pos = 0, cur: Run | null = null, gap: string[] = [];
  for (const op of ops) {
    if (op === "=") { if (cur) { gap.push(a[i]); } pos += a[i].length; i++; j++; continue; }
    if (cur && gap.length) {
      // one or two words (and the spaces or signs between them) apart: the same change
      const words = gap.filter(isWord).length, chars = gap.join("").length;
      // …within one clause: a comma or a full stop between them keeps them apart
      if (words <= 2 && chars <= 12 && !/[\n，。；！？、,;!?:：]|\.\s/.test(gap.join(""))) { cur.ins += gap.join(""); cur.to += chars; }
      else { runs.push(cur); cur = null; }
      gap = [];
    }
    if (!cur) cur = { from: pos, to: pos, ins: "", gapAfter: [] };
    if (op === "-") { cur.to += a[i].length; pos += a[i].length; i++; }
    else { cur.ins += b[j]; j++; }
  }
  if (cur) runs.push(cur);
  const changed = runs.reduce((s, r) => s + (r.to - r.from) + r.ins.length, 0);
  // most of it is new, or sentences moved (several sentences, every one of them touched): one change for the whole
  const sentences = old.split(/[.!?。！？]+\s*/).filter(s => s.trim()).length;
  const moved = sentences >= 3 && runs.length >= sentences && changed > (old.length + neu.length) * 0.45;
  // (one thing put in and every word of yours still there: only that is new, however long it is)
  const added = runs.length === 1 && runs[0].from === runs[0].to;
  if (!added && (changed > (old.length + neu.length) * 0.6 || moved)) return { changes: [{ from: 0, to: old.length, old, insert: neu, why: whyAll(old, neu) }], whole: true };
  const otherwise = saidElse(old, neu);
  return { changes: runs.map(r => { const why = whyOf(old, r.from, r.to, r.ins); return { from: r.from, to: r.to, old: old.slice(r.from, r.to), insert: r.ins, why: why.length || !otherwise(r) ? why : ["数字"] }; }), whole: false };
}
