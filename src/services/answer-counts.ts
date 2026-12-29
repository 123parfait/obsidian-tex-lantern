// How many there are ("每组 5 个样品", "3 次重复"): these have no unit, so the numbers with units (core/numbers.ts) leave
// them out, and "7 个样品" stood unquestioned beside a quoted "5 samples" (trial of 12-28). Only where AI quoted
// something for the sentence, and only where what it quoted says another number of the very same thing: counts are small,
// AI counts things itself ("三种材料" for "PLA, PETG and ABS"), and a wrong warning is worse than none. Pure.
import { chineseNumber } from "../core/chinese-number";

export interface Count { from: number; to: number; text: string; value: number; kind?: string }

/** What is counted, in both languages. */
const KINDS: [string, RegExp][] = [
  ["sample", /样品|样本|试样|试件|标本|样条|\b(?:samples?|specimens?|coupons?)\b/i],
  ["person", /患者|病人|病例|受试者|参与者|被试|志愿者|护士|学生|人员|女性|男性|成人|儿童|\b(?:patients?|participants?|subjects?|volunteers?|nurses?|students?|people|persons?|women|men|workers|adults?|children|respondents?)\b/i],
  ["animal", /大鼠|小鼠|动物|\b(?:mice|mouse|rats?|animals?|rabbits?)\b/i],
  ["cell", /电池|\b(?:cells?|batter(?:y|ies))\b/i],
  ["device", /器件|设备|\bdevices?\b/i],
  ["paper", /论文|文献|研究|\b(?:papers?|studies|articles?|trials?)\b/i],
  ["group", /组(?!成|织|装|合|分)|\bgroups?\b/i],
  ["time", /次|重复|平行|\b(?:times|replicates?|repetitions?|repeats?|experiments?|runs?|triplicates?|duplicates?)\b/i],
  ["round", /圈|循环|\bcycles?\b/i],
];
const kindOf = (s: string) => KINDS.map(([k, re]) => ({ k, at: s.search(re) })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at)[0]?.k;

const EN = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
const GROUPS: Record<string, number> = { single: 1, once: 1, pair: 2, both: 2, twice: 2, duplicate: 2, duplicates: 2, thrice: 3, triplicate: 3, triplicates: 3, quadruplicate: 4 };
const DIGITS = "\\d{1,3}(?:,\\d{3})+|\\d+", HAN = "[零〇一二两三四五六七八九十百千]+", EACH = "个|名|位|例|只|块|片|组|批|份|件|台|根|条|支|颗|粒|瓶|株|头|篇|人|次|轮|圈|枚|家|所|孔|袋|杯";
const SAID = new RegExp(`(${DIGITS}|${HAN})\\s*(${EACH})(?!\\s*[/／每]|月|小时|星期|百分点|钟头|数量级|方面|部分|问题|原因|步骤|阶段|角度|条件|因素|指标|参数|结论|理由|特点)`, "gu");
const ENGLISH = new RegExp(`\\b(${DIGITS}|${EN.slice(1).join("|")})\\s+((?:[a-z][\\w-]*\\s+){0,3}?)(samples?|specimens?|patients?|participants?|subjects?|volunteers?|nurses?|students?|mice|rats|animals|cells|devices|batteries|studies|papers|articles|trials|groups|times|replicates|repetitions|experiments|runs|cycles)\\b`, "gi");

const valueOf = (w: string) => { const i = EN.indexOf(w.toLowerCase()); return i >= 0 ? i + 1 : /^\d/.test(w) ? Number(w.replace(/,/g, "")) : chineseNumber(w); };
/** Is this which one, or a part of a longer number (第 3 组, 1.5 个, 图 2, 十几个)? */
const notCount = (s: string, at: number) => /(?:第|图|表|式|\b(?:fig(?:ure)?s?|tables?|refs?|groups?|cells?|no)\.?)\s*$|[\d.,:/A-Za-z_-]$|[零〇一二两三四五六七八九十百千几数]$/iu.test(s.slice(Math.max(0, at - 8), at));

/** The counts an answer states; a count with no name beside it is of what its sentence names before it. */
export function countsIn(src: string): Count[] {
  const out: Count[] = [];
  for (const re of [SAID, ENGLISH]) for (const m of src.matchAll(re)) {
    const value = valueOf(m[1]), to = m.index + m[0].trimEnd().length;
    if (value === undefined || value < 2 || !Number.isInteger(value) || notCount(src, m.index)) continue;
    const after = src.slice(m.index + m[1].length, to + 10).split(/[，,。；;、（(\d]/)[0], unit = re === SAID ? m[2] : "";
    const before = src.slice(0, m.index), kind = kindOf(after.replace(/^\s*(?:个|只|块|片|件|根|条|支)/, "")) ?? (unit === "人" || unit === "名" || unit === "位" ? "person" : unit === "篇" ? "paper" : [...KINDS].map(([k, r]) => ({ k, at: [...before.matchAll(new RegExp(r.source, "gi"))].pop()?.index ?? -1 })).filter(x => x.at >= 0 && x.k !== "group" && x.k !== "time").sort((a, b) => b.at - a.at)[0]?.k);
    out.push({ from: m.index, to, text: src.slice(m.index, to), value, ...(kind ? { kind } : {}) });
  }
  return out;
}

/** Every whole number a quoted sentence has, in digits or words, with what it counts where that is named beside it. */
function inQuote(q: string): { value: number; kind?: string }[] {
  const words = new RegExp(`(\\bn\\s*=\\s*)?(?:(?:${DIGITS})(?![\\d.]*\\d)|\\b(?:${[...EN, ...Object.keys(GROUPS)].join("|")})\\b|${HAN})`, "giu");
  return [...q.matchAll(words)].flatMap(m => {
    const w = m[0].slice(m[1]?.length ?? 0).trim(), value = GROUPS[w.toLowerCase()] ?? valueOf(w), at = m.index;
    if (value === undefined || !Number.isInteger(value) || /[\d.]$/.test(q.slice(0, at))) return [];
    const after = q.slice(at + m[0].length).split(/[.,;:，。；()（）\d]/)[0].split(/\s+/).slice(0, 6).join(" ").slice(0, 60);
    return [{ value, ...(m[1] || notCount(q, at) || /^\s*\S?\s*[/／]/.test(q.slice(at + m[0].length)) ? {} : { kind: /^(?:dup|trip|quad|once|twice|thrice)/i.test(w) ? "time" : kindOf(after) }) }];
  });
}

/** Does a quoted sentence say this very number, whatever it is called there ("n = 61", "in triplicate")? */
export const countThere = (value: number, quotes: readonly string[]) => quotes.some(q => inQuote(q).some(x => x.value === value));

/**
 * The counts of this part that are not what its quoted sentences say: they name the same thing with another number.
 * known = what may stand there too: numbers of its sums, and your own.
 */
export function wrongCounts(src: string, quotes: readonly string[], known: (value: number) => boolean): (Count & { there: number[] })[] {
  if (!quotes.length) return [];
  const said = countsIn(src), all = quotes.flatMap(inQuote);
  if (!said.length) return [];
  return said.flatMap(c => {
    if (all.some(x => x.value === c.value) || known(c.value)) return [];
    // (nothing says what is counted: only where the quoted sentences count one thing)
    const named = [...new Set(all.filter(x => x.kind && x.kind !== "group" && x.value > 1).map(x => x.value))], there = c.kind ? [...new Set(all.filter(x => x.kind === c.kind).map(x => x.value))] : named.length === 1 && !/[组]$/.test(c.text) ? named : [], rest = [...new Set([...there, ...all.filter(x => x.kind).map(x => x.value), ...said.filter(x => x !== c).map(x => x.value)])];
    // "两组共 10 个" from "5 samples each": put together by AI, nothing to say against it
    if (!there.length || there.every(v => v < 2 || said.some(x => x.value === v)) || rest.some((a, i) => rest.some((b, j) => (i !== j && a + b === c.value) || a * b === c.value))) return [];
    return [{ ...c, there }];
  });
}
