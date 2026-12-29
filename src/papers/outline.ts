// How a document is laid out (0.5.5, card version 2; user 12-28): its headings with their pages, and its figures and
// tables with their captions. Found in the text of the pages by the plugin, never by AI, and never guessed: a heading
// counts when it is a usual one ("Methods") or when its number goes on from the one before (1, 2, 2.1, 3); a caption
// when its line begins with "Fig. 2" or "表 3" and goes on like a caption. What is not found is not there. Pure.
import { UNIT } from "../core/units";
import { CAPTION, running } from "./floats";
import { type Page, REFS } from "./pdf-text";

export interface Section { name: string; /** 2 = a part of the one before it. */ level: 1 | 2; page: number; to: number; /** The figures and tables whose captions stand in it. */ figs: Pick<Figure, "kind" | "n">[] }
export interface Figure { kind: "fig" | "table"; n: string; caption: string; page: number }
export interface Outline { sections: Section[]; figures: Figure[] }

const USUAL = /^(?:abstract|introduction|background|related works?|preliminaries|theory|(?:(?:materials?|patients|subjects|participants|data|study design) and )?(?:methods?|methodology)|experimental(?: (?:section|procedures?|details|methods?|set-?up))?|experiments?|results?(?: and discussions?)?|discussions?(?: and [a-z]+(?: [a-z]+)?)?|conclusions?(?: and [a-z]+(?: [a-z]+)?)?|concluding remarks|summary|outlook|limitations?|摘\s*要|引\s*言|绪\s*论|前\s*言|研究背景|(?:材料与|研究|实验)?方\s*法|实验(?:部分)?|结\s*果(?:与(?:讨论|分析))?|讨\s*论|结\s*论|总\s*结|结\s*语)$/i;
const NUMBERED = /^(\d{1,2}(?:\.\d{1,2}){0,2})\.?[ \t]+(\S.*)$/, ROMAN = /^([IVX]{1,5})\.[ \t]+(\S.*)$/, CHINESE = /^([一二三四五六七八九十]{1,3})[、.．][ \t]*(\S.*)$/;
const roman = (s: string) => { const v: Record<string, number> = { I: 1, V: 5, X: 10 }; return [...s].reduce((n, c, i, a) => n + (v[c] < (v[a[i + 1]] ?? 0) ? -v[c] : v[c]), 0); };
const chinese = (s: string) => { const d = "一二三四五六七八九", n = (c: string) => d.indexOf(c) + 1; return s === "十" ? 10 : s.startsWith("十") ? 10 + n(s[1]) : s.includes("十") ? n(s[0]) * 10 + (s[2] ? n(s[2]) : 0) : n(s); };
const UNITS = new RegExp(`(^|[^\\p{L}])(?:${UNIT})(?!\\p{L})`, "gu"), IN_UNIT = new RegExp(`[(（[]\\s*(?:${UNIT})\\s*[)）\\]]$`, "u");
/** "MPa", "K", "Temperature (°C)": an amount or the head of a column, no name of a part. */
const measure = (t: string) => IN_UNIT.test(t) || !/\p{L}{3}|[\u3400-\u9fff]{2}/u.test(t.replace(UNITS, "$1 "));
/** Words that can be the name of a part: short, beginning like a name, not a sentence and not a line of a table. */
const named = (t: string) => t.length >= 2 && t.length <= 80 && /^[\p{Lu}\u3400-\u9fff]/u.test(t) && !/[.。，,;；:：-]$/.test(t) && !/[=<>±]|\d\s*%|\.{3}/.test(t) && t.split(/\s+/).length <= 12 && !measure(t)
  && (/[\u3400-\u9fff]/.test(t) ? t.length <= 24 && !/[，。；]/.test(t) : (t.match(/\p{L}/gu) ?? []).length >= 0.7 * t.replace(/\s/g, "").length);

/** After 「表 1」 these words go on a sentence about it, not its caption. */
const ABOUT = /^(?:给出|显示|表明|为|是|所示|可见|可以|可知|中|列出|展示|说明|和|与|及|、|，|的)/;
/** The line before ends in the middle of a sentence that goes on with 「Fig. 2」: "…are shown in". */
const GOES_ON = /(?:\b(?:in|see|cf\.?)|[(（])$/i;
/** Where the first sentence of a caption ends (not after "vs.", "et al." or an initial). */
function firstSentence(t: string): string {
  for (const m of t.matchAll(/[.。!?！？](?=\s|$)/g)) {
    const before = /(\S+)$/.exec(t.slice(0, m.index))?.[1] ?? "";
    if (m[0] === "." && (/^(?:vs|al|figs?|e\.g|i\.e|cf|approx|ca|no|eqs?|refs?|resp|incl)$/i.test(before) || /^\p{Lu}$/u.test(before))) continue;
    if (m.index >= 8) return t.slice(0, m.index + 1);
  }
  return t;
}

/** Small capitals come out of a PDF with the first letter apart, "C ONCLUSION": put together where that is a word of the text, or the rest alone is none. */
function whole(pages: readonly Page[]): (line: string) => string {
  const words = new Set(pages.flatMap(p => p.text.match(/[a-z]{3,}/g) ?? []));
  // ("A METHOD" is two words: "A" is put together with a rest that is no word only where the line has others that stand apart)
  const join = (line: string, sure: boolean) => line.replace(/(^|[^\p{L}\p{N}])([A-Z]) ([A-Z]{2,})(?![a-z])/gu, (all, head: string, a: string, b: string) => (words.has((a + b).toLowerCase()) || ((sure || a !== "A") && !words.has(b.toLowerCase())) ? head + a + b : all));
  return line => { const once = join(line, false); return once === line ? line : join(once, true); };
}

interface Line { text: string; page: number; at: number }
function linesOf(pages: readonly Page[]): Line[] {
  const out: Line[] = [], one = whole(pages);
  for (const p of pages) for (const raw of p.text.split("\n")) { const text = one(raw.replace(/\s+/g, " ").trim()); if (text) out.push({ text, page: p.n, at: out.length }); }
  return out;
}

function figuresOf(lines: readonly Line[]): (Figure & { at: number })[] {
  const found = new Map<string, Figure & { at: number; sure: boolean }>();
  lines.forEach((l, i) => {
    const m = CAPTION.exec(l.text);
    if (!m) return;
    const kind = /^(?:t|表)/i.test(m[1]) ? "table" as const : "fig" as const, zh = /[图表]/.test(m[1]), n = m[2].toUpperCase(), sep = !!m[3];
    let rest = m[4];
    // (the label alone on its line: the caption follows)
    if (!rest && !sep) rest = lines[i + 1]?.page === l.page && !CAPTION.test(lines[i + 1].text) ? lines[i + 1].text : "";
    const before = lines[i - 1]?.page === l.page ? lines[i - 1].text : "";
    // "a Device structure…": the letter of its first panel
    if (!rest || GOES_ON.test(before) || (!sep && (!/^(?:\(?[a-z]\)?[ \t]+)?[\p{Lu}\u3400-\u9fff(（]/u.test(rest) || (zh && ABOUT.test(rest))))) return;
    // (a caption that fills its line goes on in the next one, which then does not begin like a new sentence)
    for (let k = i + 1; rest === firstSentence(rest) && !/[.。]$/.test(rest) && rest.length < 160 && k < i + 4 && lines[k]?.page === l.page && !CAPTION.test(lines[k].text) && /^[^\p{Lu}]/u.test(lines[k].text) && lines[k - 1].text.length >= 40; k++) rest += (/[\u3400-\u9fff]$/.test(rest) ? "" : " ") + lines[k].text;
    const one = firstSentence(rest).trim(), caption = one.length > 110 ? one.slice(0, 108).trimEnd() + "…" : one;
    const key = kind + n, had = found.get(key);
    if (!had || (sep && !had.sure)) found.set(key, { kind, n, caption, page: l.page, at: l.at, sure: sep });
  });
  const num = (f: Figure) => (/^\d+$/.test(f.n) ? Number(f.n) : /^S\d+$/.test(f.n) ? 1000 + Number(f.n.slice(1)) : roman(f.n));
  return [...found.values()].map(({ sure: _, ...f }) => f).sort((a, b) => (a.kind === b.kind ? num(a) - num(b) : a.kind === "fig" ? -1 : 1)).slice(0, 60);
}

/** The number a line begins with, and whether it is of a part of a part ("2.1"). */
const numberOf = (t: string | undefined) => { const m = t === undefined ? null : NUMBERED.exec(t), l = m?.[1].split("."); return l && { deep: l.length, last: Number(l[l.length - 1]) }; };
/** One of a list, of the rows of a table or of a table of contents: the next number stands right below it, or the one before right above. */
function inList(body: readonly Line[], i: number): boolean {
  const n = numberOf(body[i].text), next = numberOf(body[i + 1]?.text), prev = numberOf(body[i - 1]?.text);
  return !!n && ((next?.deep === n.deep && next.last === n.last + 1) || (prev?.deep === n.deep && prev.last === n.last - 1));
}
/** Among the rows of a table: between it and the caption above stands no running text. */
function inTable(body: readonly Line[], i: number): boolean {
  for (let k = i - 1; k >= 0 && i - k < 60 && body[k].page === body[i].page; k--) {
    const c = CAPTION.exec(body[k].text);
    if (c) return /^(?:t|表)/i.test(c[1]);
    if (running(body[k].text) && running(body[k + 1].text)) return false;
  }
  return false;
}

/** 「图 1」 / "Fig. 1". */
export const figName = (f: Pick<Figure, "kind" | "n">, zh: boolean) => (zh ? `${f.kind === "fig" ? "图" : "表"} ${f.n}` : `${f.kind === "fig" ? "Fig." : "Table"} ${f.n}`);

export function outlineOf(pages: readonly Page[]): Outline {
  const lines = linesOf(pages), figures = figuresOf(lines);
  const refs = lines.find(l => l.at > lines.length * 0.3 && REFS.test(l.text)), body = refs ? lines.slice(0, refs.at) : lines;
  const heads: { name: string; level: 1 | 2; page: number; at: number; num: boolean; dig: boolean }[] = [];
  let top = 0, sub = 0, rom = 0, chi = 0;
  // (a heading may stand right under a table: a line there is taken for a row where the same number stands before other words elsewhere)
  const numbered = body.filter(l => { const n = NUMBERED.exec(l.text); return !!n && (named(n[2]) || USUAL.test(n[2])) && !inList(body, l.at); }), rows = new Set(numbered.filter(l => inTable(body, l.at)));
  const open = new Set(numbered.filter(l => !rows.has(l) || !numbered.some(x => x !== l && !rows.has(x) && NUMBERED.exec(x.text)![1] === NUMBERED.exec(l.text)![1])));
  for (const l of body) {
    // (a word like "Method" alone in a table is no heading: under a heading the text goes on, or a part of it begins)
    const next = body[l.at + 1]?.text ?? "", led = running(next) || NUMBERED.test(next) || (named(next) && running(body[l.at + 2]?.text ?? ""));
    const usual = led && /^[\p{Lu}\u3400-\u9fff]/u.test(l.text) && USUAL.test(l.text.replace(/[.:：]$/, "")), n = NUMBERED.exec(l.text), r = ROMAN.exec(l.text), c = CHINESE.exec(l.text);
    const add = (name: string, level: 1 | 2, num: boolean, dig = false) => { if (!heads.some(h => h.name.toLowerCase() === name.toLowerCase())) heads.push({ name, level, page: l.page, at: l.at, num, dig }); };
    if (usual) { add(l.text.replace(/[.:：]$/, ""), 1, false); continue; }
    if (n && open.has(l)) {
      const [a, b, deeper] = n[1].split(".").map(Number);
      if (deeper !== undefined) continue;
      if (b === undefined && (a === top + 1 || (!top && a <= 2))) { top = a; sub = 0; add(n[2], 1, true, true); }
      else if (b !== undefined && a === top && b === sub + 1) { sub = b; add(n[2], 2, true, true); }
    } else if (r && named(r[2]) && roman(r[1]) === rom + 1) { rom++; add(r[2], 1, true); }
    else if (c && named(c[2]) && chinese(c[1]) === chi + 1) { chi++; add(c[2], 1, true); }
  }
  // (numbered in Roman: what begins with 1, 2 is a footnote or a list)
  // (one numbered line alone is a line of a list or of a table, not a part)
  const kept = heads.filter(h => !(rom >= 3 && h.dig)).filter(h => !h.num || heads.filter(x => x.num).length >= 2), last = body[body.length - 1]?.page ?? 0;
  const sections = kept.length >= 2 ? kept.map((h, i): Section => {
    // (a part runs to the next one of its own rank; what stands in a part of it is listed there)
    const next = kept[i + 1], after = kept.slice(i + 1).find(x => x.level <= h.level), until = next?.at ?? (refs?.at ?? Infinity);
    return { name: h.name, level: h.level, page: h.page, to: Math.max(h.page, after ? after.page : last), figs: figures.filter(f => f.at > h.at && f.at < until).map(f => ({ kind: f.kind, n: f.n })) };
  }) : [];
  return { sections, figures: figures.map(({ at: _, ...f }) => f) };
}
