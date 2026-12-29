// 重要变化 (spec v0.9 T4): a change that must be looked at, found by local rules (AI is never asked about it). Only
// what really changed counts: "一种方法" → "一种新的方法" leaves "一" as it was, so it is not a change of a number.
//   数字   a number or a percentage changed, went or came (Chinese numerals too)
//   单位   a unit changed: % → 个百分点, ms → s, A → mA
//   公式   a formula changed;  引用  a citation, a footnote, a [[link]], an abbreviation (EEG, LSTM)
//   待查   a number AI wrote that is in none of the notes: it goes in with 〔待查〕 after it, never as if it were true
//   否定   不 / 没有 / 无法 / not / no … added or taken away;  比较  高于 ↔ 低于, increase ↔ decrease …

import { UNIT as KNOWN, unitOf } from "./units";

/** What stands after a number AI wrote that was found nowhere (discuss/to-note.ts), and what stood for one before 0.5.5. */
const CHECK_ME = /〔(?:待查|unverified)〕|\[(?:数字待查|number\?)\]/g;
const NUM = /\d+(?:[.,]\d+)*|[零〇一二三四五六七八九十百千万亿两]{2,}|[零〇一二三四五六七八九十两](?=[个倍成次年月日天元项条位名点%％克斤吨米升秒分时度伏安瓦]|毫|厘|千|公)/g;
/** A unit right after a number (the unit is the second group): every one core/units.ts knows, in any language. */
const UNIT = new RegExp(`(\\d\\s?|[零〇一二两三四五六七八九十百千万亿])(${KNOWN})`, "gu");
const FORMULA = /\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g;
const REF = /!?\[\[[^\]\n]+\]\]|\[@[^\]\n]+\]|\[\^[^\]\n]+\]|\b[A-Z][A-Z0-9]{1,}s?\b/g;
const NEG = /不|没有|没|无法|未|并非|非|无|\bnot\b|\bno\b|\bnever\b|\bcannot\b|n't\b|\bwithout\b/gi;
const COMPARE = /高于|低于|大于|小于|多于|少于|优于|劣于|增加|减少|增大|减小|提高|降低|上升|下降|升高|更高|更低|更多|更少|\bhigher\b|\blower\b|\bgreater\b|\bsmaller\b|\bmore\b|\bless\b|\bfewer\b|\bincreases?d?\b|\bdecreases?d?\b|\babove\b|\bbelow\b|\bbetter\b|\bworse\b/gi;

/** Words with 不 / 无 / 非 that say no "no" (不错 = good, 非常 = very). */
const NOT_NEG = /不错|不少|不断|不仅|不过|不同|不久|无论|无数|非常|未来|并不难/g;

const bag = (s: string, re: RegExp) => (s.match(re) ?? []).map(x => x.replace(/\s+/g, "").toLowerCase()).sort().join("\u0000");

/** Why the change from `old` to `neu` must be looked at (empty = an ordinary change). */
export function importantOf(old: string, neu: string): string[] {
  const why: string[] = [];
  // numbers in formulas and references are theirs (a changed formula is 公式, not 数字)
  const bare = (s: string) => s.replace(FORMULA, " ").replace(REF, " ");
  if (bag(neu, CHECK_ME) !== bag(old, CHECK_ME)) why.push("待查");
  // …in their order: "15 g 粉, 240 g 水" with the two changed round has the same numbers, and says something else
  const inOrder = (s: string) => (s.match(NUM) ?? []).join("\u0000");
  if (inOrder(bare(old)) !== inOrder(bare(neu))) why.push("数字");
  const units = (s: string) => [...s.matchAll(UNIT)].map(m => unitOf(m[2])).sort().join("\u0000");
  if (units(old) !== units(neu)) why.push("单位");
  if (bag(old, FORMULA) !== bag(neu, FORMULA)) why.push("公式");
  if (bag(old, REF) !== bag(neu, REF)) why.push("引用");
  if (bag(old.replace(NOT_NEG, " "), NEG) !== bag(neu.replace(NOT_NEG, " "), NEG)) why.push("否定");
  if (bag(old, COMPARE) !== bag(neu, COMPARE)) why.push("比较");
  return why;
}
