// Understand a one-line request ("帮我做一个三行五列的表格", "make a 3x5 table", "waiting list", "代办") as one of the
// structures in defs.ts plus its details. Only the whole line counts: a request inside a sentence is left alone.
import { editDistance, allowedEdits } from "../../core/fuzzy";
import { DEFS, DEF_BY_ID, Detail, MAX_COLS, MAX_ITEMS, MAX_MATRIX, MAX_ROWS, Params } from "./defs";
import { WORDS_ZH } from "./data/words-zh";
import { WORDS_EN } from "./data/words-en";
import { BARE_KINDS, CALLOUT_KINDS, CODE_LANGS, FOLD_WORDS, LEAD_EN, LEAD_ZH, TRAIL_EN, TRAIL_ZH, VERB_BEFORE_NUMBER_ZH } from "./data/extras";

export interface Match { id: string; params: Params; sure: boolean }

/** Same text whatever the width, case, spacing or end punctuation. */
export const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[。.!！?？~～,，、:：;；…]+$/, "").replace(/\s+/g, " ").trim();
const key = (s: string) => norm(s).replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();
const tight = (s: string) => key(s).replace(/\s/g, "");
const cjk = (s: string) => /[一-龥]/.test(s);

// phrase → ids, built once
const byKey = new Map<string, string[]>(), byTight = new Map<string, string[]>();
const enPhrases: string[] = [];
const allPhrases: string[] = [];
function addPhrase(id: string, p: string) {
  for (const [m, k] of [[byKey, key(p)], [byTight, tight(p)]] as const) {
    const l = m.get(k) ?? [];
    if (!l.includes(id)) l.push(id);
    m.set(k, l);
  }
  allPhrases.push(key(p));
  if (!cjk(p)) enPhrases.push(key(p));
}
for (const d of DEFS) for (const p of [...(WORDS_ZH[d.id] ?? []), ...(WORDS_EN[d.id] ?? [])]) addPhrase(d.id, p);

/** Extra intents from add-ons (registerPack): their words count too. */
export function addWords(id: string, words: string[]) { for (const w of words) addPhrase(id, w); }

const lookup = (core: string): string[] => {
  if (!core) return [];
  const k = key(core);
  const hit = byKey.get(k) ?? byTight.get(tight(k));
  if (hit) return hit;
  if (!cjk(k) && /s$/.test(k)) return byKey.get(k.slice(0, -1)) ?? byKey.get(k.replace(/es$/, "")) ?? [];
  return [];
};

// ---- the words around the request -------------------------------------------------------------------------------
const longestFirst = (l: string[]) => [...l].sort((a, b) => b.length - a.length);
const LEADS_ZH = longestFirst(LEAD_ZH), TRAILS_ZH = longestFirst(TRAIL_ZH), LEADS_EN = longestFirst(LEAD_EN), TRAILS_EN = longestFirst(TRAIL_EN);
const ZH_NUM = "零一二两三四五六七八九十";

/** The line with less and less of the words around it, least taken away first ("帮我做一个表格" → … → "表格"). */
export function peel(s: string): string[] {
  const out = [s];
  let cur = s;
  for (let guard = 0; guard < 8; guard++) {
    let next = cur;
    const zh = LEADS_ZH.find(w => next.startsWith(w) && next.length > w.length);
    if (zh) next = next.slice(zh.length).trim();
    else {
      const v = VERB_BEFORE_NUMBER_ZH.find(w => next.startsWith(w) && (/\d/.test(next[w.length] ?? "") || ZH_NUM.includes(next[w.length] ?? "")));
      if (v) next = next.slice(v.length).trim();
      else {
        const en = LEADS_EN.find(w => next.startsWith(w + " "));
        if (en) next = next.slice(en.length + 1).trim();
        else {
          const tz = TRAILS_ZH.find(w => next.endsWith(w) && next.length > w.length);
          const te = TRAILS_EN.find(w => next.endsWith(" " + w));
          if (tz) next = next.slice(0, -tz.length).trim();
          else if (te) next = next.slice(0, -te.length - 1).trim();
        }
      }
    }
    if (next === cur || !next) break;
    out.push(next);
    cur = next;
  }
  return out;
}

// ---- numbers ------------------------------------------------------------------------------------------------------
function zhToInt(s: string): number {
  const d = (c: string) => (c === "两" ? 2 : "零一二三四五六七八九".indexOf(c));
  if (s === "十") return 10;
  if (s.startsWith("十")) return 10 + d(s[1]);
  if (s.includes("十")) { const [a, b] = s.split("十"); return d(a) * 10 + (b ? d(b) : 0); }
  return d(s);
}
const EN_NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const COUNT_AFTER = "行列个条级阶项件乘x×*✕";
/** 三行五列 → 3行5列, "three rows" → "3 rows". "一个/一条" stay words (they mean "a", not a count). */
export function numbers(s: string): string {
  s = s.replace(new RegExp(`([${ZH_NUM}]+)(?=\\s*[${COUNT_AFTER}])`, "g"), (m, _r, off: number) => {
    const next = s.slice(off + m.length).trimStart()[0];
    if (m === "一" && (next === "个" || next === "条")) return m;
    return String(zhToInt(m));
  });
  s = s.replace(/([乘x×*✕]\s*)([零一二两三四五六七八九十]+)/g, (_m, a: string, n: string) => a + zhToInt(n));
  return s.replace(new RegExp(`\\b(${EN_NUM.join("|")})\\b`, "g"), w => String(EN_NUM.indexOf(w)));
}

// ---- details -----------------------------------------------------------------------------------------------------
interface Taken { rest: string; params: Params; used: Detail[] }
const SIZE: [RegExp, (m: RegExpMatchArray) => Params][] = [
  [/(\d+)\s*行\s*[,，、和]?\s*(\d+)\s*列/, m => ({ rows: +m[1], cols: +m[2] })],
  [/(\d+)\s*列\s*[,，、和]?\s*(\d+)\s*行/, m => ({ cols: +m[1], rows: +m[2] })],
  [/(\d+)\s*rows?\s*(?:and|by|x|,|×)?\s*(\d+)\s*(?:columns?|cols?)/, m => ({ rows: +m[1], cols: +m[2] })],
  [/(\d+)\s*(?:columns?|cols?)\s*(?:and|by|x|,|×)?\s*(\d+)\s*rows?/, m => ({ cols: +m[1], rows: +m[2] })],
  [/(\d+)\s*(?:x|×|\*|✕|乘|by)\s*(\d+)/, m => ({ rows: +m[1], cols: +m[2] })],
  [/(\d+)\s*阶/, m => ({ rows: +m[1], cols: +m[1] })],
  [/(\d+)\s*行/, m => ({ rows: +m[1] })],
  [/(\d+)\s*列/, m => ({ cols: +m[1] })],
  [/(\d+)\s*rows?\b/, m => ({ rows: +m[1] })],
  [/(\d+)\s*(?:columns?|cols?)\b/, m => ({ cols: +m[1] })],
];
const LEVEL: [RegExp, string][] = [
  [/\bh\s*([1-6])\b/, " heading "], [/([1-6])\s*级/, ""], [/(?:heading|header|title)\s*([1-6])\b/, " heading "],
  [/level\s*([1-6])\b/, ""], [/([1-6])(?:st|nd|rd|th)?\s*level\b/, ""], [/标题\s*([1-6])/, "标题"], [/([1-6])\s*号/, ""],
];
const LEVEL_WORDS: Record<string, number> = { "大标题": 1, "主标题": 1, "副标题": 2, "小标题": 3, title: 1, subtitle: 2, subheading: 3, "sub heading": 3, h1: 1, h2: 2, h3: 3 };
const COUNT = /(\d+)\s*(?:个|条|项|件|行|items?|entries|things|lines)?/;

function details(s: string): Taken | null {
  const params: Params = {}, used: Detail[] = [];
  let rest = s;
  for (const [re, f] of SIZE) {
    const m = rest.match(re);
    if (m) { Object.assign(params, f(m)); used.push("size"); rest = rest.replace(re, " "); break; }
  }
  for (const [re, put] of LEVEL) {
    const m = rest.match(re);
    if (m) { params.level = +m[1]; used.push("level"); rest = rest.replace(re, put); break; }
  }
  const m = rest.match(COUNT);
  if (m) { params.n = +m[1]; used.push("n"); rest = rest.replace(COUNT, " "); }
  if (/\d/.test(rest)) return null;
  if ((params.rows ?? 1) > MAX_ROWS || (params.cols ?? 1) > MAX_COLS || (params.n ?? 1) > MAX_ITEMS) return null;
  if ([params.rows, params.cols, params.n, params.level].some(v => v === 0)) return null;
  // Joining words only go when a detail was taken out ("table with 3 rows" → "table"), so "list of" stays a sentence
  return { rest: used.length ? tidy(rest) : rest.trim(), params, used };
}

/** Joining words left over once the details are out ("table with", "的表格"). */
function tidy(s: string): string {
  let t = s.replace(/\s+/g, " ").trim(), prev = "";
  while (t !== prev) {
    prev = t;
    t = t.replace(/^(的|个|张|条|项|with|of|and|by|in|a|an|the|for|having|containing)(\s+|$)/, "").replace(/(^|\s+)(with|of|and|by|in|for|having|containing)$/, "").trim();
    t = t.replace(/^的/, "").trim();
  }
  return t;
}

/** "python 代码块", "warning callout", "可折叠的提示框": a word for the detail, then (or after) the thing. */
function sideWord(core: string, words: string[]): { word: string; rest: string } | null {
  const letter = (c: string | undefined) => !!c && /[a-z0-9+#]/.test(c);
  for (const w of longestFirst(words)) {
    let rest: string;
    if (core === w) return { word: w, rest: "" };
    if (core.startsWith(w) && !(letter(w[w.length - 1]) && letter(core[w.length]))) rest = core.slice(w.length);
    else if (core.endsWith(w) && !(letter(w[0]) && letter(core[core.length - w.length - 1]))) rest = core.slice(0, -w.length);
    else continue;
    rest = rest.trim().replace(/^(的|类|型|风格|格式|语言|language|type|style|in|for|of|written in)(\s+|$)/, "").replace(/(^|\s+)(的|类|型|in|for|of|written in)$/, "").trim();
    return { word: w, rest: tidy(rest.replace(/^的|的$/g, "")) };
  }
  return null;
}

const KIND_OF: Record<string, string> = {};
for (const [k, v] of Object.entries(CALLOUT_KINDS)) for (const w of v.words) KIND_OF[w] = KIND_OF[w] ?? k;
const isCallout = (s: string) => lookup(s).some(id => id === "callout" || id === "fold-callout");
const isCode = (s: string) => lookup(s).includes("code");

/** The request in s (already peeled), with details checked against what each structure takes. */
function exact(s: string, atTop: boolean): Match[] {
  const t = details(numbers(s));
  if (!t) return [];
  const out: Match[] = [];
  const push = (id: string, extra: Params = {}, extraUsed: Detail[] = []) => {
    const d = DEF_BY_ID.get(id);
    if (!d || (d.atTop && !atTop)) return;
    const used = [...t.used, ...extraUsed];
    const params = { ...t.params, ...extra };
    if (id === "heading" && params.level === undefined && LEVEL_WORDS[t.rest] !== undefined) params.level = LEVEL_WORDS[t.rest];
    if (id === "matrix" || id === "determinant") { if ((params.rows ?? 1) > MAX_MATRIX || (params.cols ?? 1) > MAX_MATRIX) return; }
    if (used.some(u => !(d.takes ?? []).includes(u))) return;
    if (!out.some(o => o.id === id)) out.push({ id, params, sure: true });
  };
  for (const id of lookup(t.rest)) {
    // A callout word that is also a color ("警告", "warning"): that color
    if (id === "callout" && KIND_OF[t.rest]) push(id, { kind: KIND_OF[t.rest] }, ["kind"]);
    else push(id);
  }
  if (out.length) return out;
  // Callout with a color and/or foldable: "警告框", "warning callout", "可折叠的提示框", "foldable tip"
  const fold = sideWord(t.rest, FOLD_WORDS);
  if (fold && (isCallout(fold.rest) || ["框", "box"].includes(fold.rest))) { push("callout", { fold: true }, ["fold"]); return out; }
  const afterFold = fold ? fold.rest : t.rest;
  const kind = sideWord(afterFold, Object.keys(KIND_OF));
  if (kind && (isCallout(kind.rest) || (!kind.rest && (fold || (BARE_KINDS.includes(kind.word) && afterFold === kind.word))) || ["框", "box"].includes(kind.rest)))
    push("callout", { kind: KIND_OF[kind.word], ...(fold ? { fold: true } : {}) }, ["kind", ...(fold ? ["fold" as const] : [])]);
  if (out.length) return out;
  // Code in a language: "python代码块", "code block in python", "js snippet"
  const lang = sideWord(t.rest, Object.keys(CODE_LANGS));
  if (lang && isCode(lang.rest)) push("code", { lang: CODE_LANGS[lang.word] }, ["lang"]);
  return out;
}

/** Small typing mistakes in English words ("tabel", "cheklist"): the nearest word, if close enough. */
function nearest(s: string, atTop: boolean): Match[] {
  const t = details(numbers(s));
  if (!t || cjk(t.rest) || t.rest.length < 4) return [];
  const k = key(t.rest);
  let best: string | null = null, bestD = Infinity;
  for (const p of enPhrases) {
    if (Math.abs(p.length - k.length) > 2 || p.split(" ").length !== k.split(" ").length) continue;
    const d = editDistance(k, p);
    if (d < bestD) { best = p; bestD = d; }
  }
  if (!best || bestD === 0 || bestD > allowedEdits(k.length)) return [];
  return exact(s.replace(t.rest, best), atTop).map(m => ({ ...m, sure: false }));
}

// "个人清单", "旅行清单", "读书计划", "guest list", "budget table": a short word in front of a known thing is that thing
const HEADS_ZH = ["清单", "列表", "表格", "待办", "任务", "计划", "书单"];
const HEADS_EN = ["checklist", "todo list", "to-do list", "list", "table", "todos", "plan"];
function headed(s: string, atTop: boolean): Match[] {
  const t = details(numbers(s));
  if (!t || !t.rest) return [];
  const k = key(t.rest);
  const zh = HEADS_ZH.find(h => k.endsWith(h) && k.length > h.length);
  if (zh) {
    const front = k.slice(0, -zh.length).replace(/的$/, "");
    // A longer topic ("三相异步电机参数表格") only when it cannot be the start of a sentence ("我觉得这个表格")
    if (/^[一-龥]{1,4}$/.test(front) || (/^[一-龥]{5,8}$/.test(front) && !SENTENCE_STARTS.includes(front[0]) && !/[了吗呢吧很太不没就都也还]|变成|改成|设为|换成|转成|做成/.test(front)))
      return exact(s.replace(t.rest, zh), atTop);
    return [];
  }
  const en = HEADS_EN.find(h => k.endsWith(" " + h));
  if (en) {
    const front = k.slice(0, -en.length - 1);
    if (/^[a-z]+( [a-z]+)?$/.test(front)) return exact(s.replace(t.rest, en), atTop);
  }
  return [];
}

const SENTENCE_STARTS = "第首我你他她它这那今明昨在一有是不但因所如和对从把被让用当每其另还先再";
/** Still typing: the start of a known word ("待" → 待办, "tab" → table), at most two guesses. */
function started(s: string, atTop: boolean): Match[] {
  const t = details(numbers(s));
  if (!t || !t.rest) return [];
  const k = key(t.rest);
  if (cjk(k) ? k.length === 1 && SENTENCE_STARTS.includes(k) : k.length < 3) return [];
  if (/^[零一二两三四五六七八九十百\d\s]+$/.test(k)) return []; // a number alone is not the start of a request
  const out: Match[] = [];
  for (const p of allPhrases) {
    if (p.length <= k.length || !p.startsWith(k) || k.length * 2 < p.length) continue; // at least half of the word typed
    for (const m of exact(s.replace(t.rest, p), atTop)) if (!out.some(o => o.id === m.id)) out.push({ ...m, sure: false });
    if (out.length >= 2) break;
  }
  return out;
}

// Short structure words ("计划", "清单", "matrix", "list"): what is left of a request once they are out is its topic
const SHORT_ZH = longestFirst(Object.values(WORDS_ZH).flat().filter(w => cjk(w) && w.length <= 2));
const SHORT_EN = new Set(Object.values(WORDS_EN).flat().filter(w => !/\s/.test(w)).map(w => key(w)));
/**
 * Does the request name a topic, not only a structure? "学习计划", "购物清单", "study plan" → yes (they want
 * content); "待办", "三阶矩阵", "3x5 table", "代办清单" → no (an empty structure is the answer).
 */
export function hasTopic(request: string): boolean {
  const forms = peel(norm(request));
  const t = details(numbers(forms[forms.length - 1]));
  if (!t) return true;
  let rest = key(t.rest);
  if (cjk(rest)) {
    for (const w of SHORT_ZH) rest = rest.split(w).join(" ");
    rest = rest.replace(/[的个张条份]/g, " ");
    return rest.replace(/[\s\d]/g, "").length >= 2;
  }
  return rest.split(" ").filter(w => w && !SHORT_EN.has(w) && !/^(a|an|the|of|for|with|my|me)$/.test(w)).length > 0;
}

/** The words of a request once filler words, sizes and counts are out ("请帮我做个电机控制表格" → "电机控制表格"). */
export function requestWords(request: string): string {
  const forms = peel(norm(request));
  const last = forms[forms.length - 1];
  return details(numbers(last))?.rest ?? last;
}

/** What a whole line asks for, best first ([] = nothing, keep quiet). */
/** Structures whose words are the whole line ("表格", "biaoge", "todo list"): sure the moment they are typed. */
export const wholeWords = (line: string, atTop = false) => new Set(exact(norm(line), atTop).map(m => m.id));

export function understand(line: string, atTop = false): Match[] {
  const forms = peel(norm(line));
  for (const f of forms) { const m = exact(f, atTop); if (m.length) return m; }
  const last = forms[forms.length - 1];
  const head = headed(last, atTop);
  if (head.length) return head;
  return nearest(last, atTop).length ? nearest(last, atTop) : started(last, atTop);
}
