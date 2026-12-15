// One note's numbers: what it contributes to learning (formulas, words, phrases, the words before formulas…).
// Read in slices for big notes (slices.ts). Used by learner.ts; no Obsidian here.
import { styleMarks } from "./style";

export type Counts = Map<string, number>;
/** How many characters a Chinese phrase completion adds at most. */
export const PHRASE_LEN = 4;
/** A word before more different formulas than this tells nothing about which one comes (see apply). */
export const MAX_PER_WORD = 300;
/** What one note contributes; kept per file so an edit only re-reads that file. */
export interface NoteStats { formulas: Counts; words: Counts; keys: Counts; tags: Counts; cmds: Counts; phrases: Counts; near: Counts; style: Counts }
/** Between the words before a formula and the formula in a "near" key. */
export const NEAR = "\u0001";

export const bump = (map: Counts, k: string, by = 1) => {
  const n = (map.get(k) ?? 0) + by;
  if (n > 0) map.set(k, n); else map.delete(k);
};

export const emptyStats = (): NoteStats => ({ formulas: new Map(), words: new Map(), keys: new Map(), tags: new Map(), cmds: new Map(), phrases: new Map(), near: new Map(), style: new Map() });

/** Reads one note at once (small notes, tests). */
export function readNote(text: string): NoteStats {
  const st = emptyStats();
  const steps = readSteps(text, st);
  while (!steps.next().done) { /* all at once */ }
  return st;
}

/**
 * Reads one note into st: formulas (+ each right-hand side), long English words, property names, tags,
 * \\commands. Yields every few formulas / lines so a big note can be read in slices (slices.ts).
 */
/** The longest part read in one step. */
const PART_MAX = 4000;
/** Where to cut a long line near `at`: right after the next space or sign (a word or a run of characters stays whole), or at `at` + 200. */
function cutAt(text: string, at: number): number {
  if (at >= text.length) return text.length;
  for (let i = at; i < Math.min(text.length, at + 200); i++) if (/[\s，。、；：！？,.;:!?()（）]/.test(text[i])) return i + 1;
  const hard = Math.min(text.length, at + 200);
  return /[\udc00-\udfff]/.test(text[hard] ?? "") ? hard + 1 : hard; // never between the two halves of one character
}

export function* readSteps(text: string, st: NoteStats): Generator<void> {
  // The properties block, a line at a time (a very long one is read a part at a time too)
  const head = /^---\r?\n/.test(text) ? text.indexOf("\n") + 1 : -1, close = head > 0 ? text.indexOf("\n---", head - 1) : -1;
  if (close >= head && head > 0) {
    let inTags = false, n = 0;
    for (let at = head; at <= close;) {
      const nl = text.indexOf("\n", at), line = text.slice(at, nl).replace(/\r$/, "");
      at = nl + 1;
      if (++n % 200 === 0) yield;
      const kv = line.match(/^([\w-]+):\s*(.*)$/);
      if (kv) {
        bump(st.keys, kv[1]);
        inTags = /^tags$/i.test(kv[1]);
        if (inTags && kv[2]) kv[2].replace(/[[\]]/g, "").split(/[,\s]+/).filter(Boolean).forEach(t => bump(st.tags, t.replace(/^#/, "")));
      } else if (inTags) {
        const item = line.match(/^\s*-\s*(.+)$/);
        if (item) bump(st.tags, item[1].trim().replace(/^#/, ""));
      }
    }
  }
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let m: RegExpExecArray | null;
  let k = 0, last = 0;
  const pieces: string[] = []; // the text without formulas (each formula becomes a space)
  while ((m = re.exec(text))) {
    pieces.push(text.slice(last, m.index), " ");
    last = m.index + m[0].length;
    if (++k % 20 === 0) yield;
    const f = (m[1] ?? m[2]).trim();
    for (const c of f.match(/\\[a-zA-Z]+/g) ?? []) bump(st.cmds, c.slice(1));
    for (const [k, n] of Object.entries(styleMarks(f))) bump(st.style, k, n);
    if (f.length > 300) continue;
    // the whole formula, plus each right-hand side so "y = \frac{1}{N}..." also completes after any "="
    for (const p of [f, ...rightHandSides(f)]) if (p.length >= 4) bump(st.formulas, p);
    // words just before the formula, so "由电压方程可得 $" can bring back the formula you wrote after those words
    // (kept as the text itself, small on disk; split into words when added, see apply)
    if (f.length >= 4 && f.length <= 200) bump(st.near, text.slice(Math.max(0, m.index - 60), m.index) + NEAR + f);
  }
  yield;
  pieces.push(text.slice(last));
  // the text without formulas, a part at a time (cut at line ends: no word or run of characters crosses one)
  const prose = pieces.join("");
  yield;
  for (let at = 0; at < prose.length;) {
    const nl = prose.indexOf("\n", at + 2000);
    // A very long line is cut too (else one step could take tens of ms): after a space or a sign, not inside a word
    const end = nl >= 0 && nl - at <= PART_MAX ? nl + 1 : cutAt(prose, at + 1000), part = prose.slice(at, end);
    at = end;
    for (const t of part.match(/(?:^|\s)#[\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*/gu) ?? []) bump(st.tags, t.trim().slice(1));
    for (const w of part.match(/[A-Za-z][A-Za-z-]{5,}/g) ?? []) bump(st.words, w);
    // Chinese: for every 2 characters, what usually comes next (up to 4 characters, within one clause)
    for (const run of part.match(/[\u4e00-\u9fff]{3,}/g) ?? [])
      for (let i = 0; i + 2 < run.length; i++) bump(st.phrases, run.slice(i, i + 2) + "|" + run.slice(i + 2, i + 2 + PHRASE_LEN));
    yield;
  }
}

/** One note's numbers as kept on disk (see VaultIndex). */
export type SavedStats = Record<keyof NoteStats, [string, number][]>;

export function fromSaved(saved: SavedStats): NoteStats {
  const m = (k: keyof SavedStats): Counts => new Map((Array.isArray(saved[k]) ? saved[k] : []).filter(e => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "number"));
  return { formulas: m("formulas"), words: m("words"), keys: m("keys"), tags: m("tags"), cmds: m("cmds"), phrases: m("phrases"), near: m("near"), style: m("style") };
}

/** Words that describe what a formula is about: Chinese character pairs and English words of 4+ letters. */
export function contextTokens(text: string): string[] {
  const out = new Set<string>();
  for (const run of text.match(/[\u4e00-\u9fff]{2,}/g) ?? []) for (let i = 0; i + 2 <= run.length; i++) out.add(run.slice(i, i + 2));
  for (const w of text.toLowerCase().match(/[a-z]{4,}/g) ?? []) out.add(w);
  return [...out];
}

/** Parts after each top-level "=" (not the ones inside braces like \sum_{i=1}). */
function rightHandSides(f: string): string[] {
  const out: string[] = [];
  let depth = 0;
  for (let i = 0; i < f.length; i++) {
    const c = f[i];
    if (c === "{") depth++;
    else if (c === "}") depth = Math.max(0, depth - 1);
    else if (c === "=" && depth === 0) out.push(f.slice(i + 1).trim());
  }
  return out;
}
