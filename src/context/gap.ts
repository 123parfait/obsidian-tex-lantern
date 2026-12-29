// A sentence that lost its words with its tag (real Claude Code, 12-26: 「山雨那一段写的是：」, 「本次的记录是。」): AI had
// put the quoted words only inside <src>, and tags are never shown. The prompt asks for whole sentences (cite.ts); where
// one still stops short right at a tag, the quoted words are shown there. So too where the sentence goes on after a colon
// with nothing behind it (12-28: 「只给出了设置：并给出阈值：这些都不是…」). Pure.

import { bareNumbers, numbersIn } from "../core/numbers";

/** It stops short: after a colon, after 是 or "is" with nothing behind it, or between empty quotation marks. */
const SHORT = /[：:]$|(?:^|[^不\s])是$|\b(?:is|are|was|were|says?|reads?|said)$/i, OPENED = /[「『“"]$/, CLOSES = /^[」』”"]/;
/** 「灯的辐照度为 」, 「原文称 」: a word that only makes sense with what comes after it (not 认为, 因为, 称为 …). */
const WANTS = /(?:^|[^认因以成作视分称名改行])为$|(?:原文|文中|作者|论文|文章|摘要|正文|[他她])们?(?:也|还|则|都|曾)?(?:称|说|写道|写着|写的是|指出|提到|报告|表示)$/;
/** …and nothing does: another sentence begins there. */
const ANEW = /^(?:[ \t]+[\p{L}\d]|\s*(?:但|而|不过|然而|因此|所以|并|同时|另外|此外))/u;
const ENDS = /^[ \t]*(?:[。．.；;，,！!？?）)]|\n|$)/, BLOCK = /^\s*(?:[-*+>|]|\d+[.)]|`{3}|~{3}|\$\$|!\[)/;
const letters = (s: string) => (s.match(/[\p{L}\p{N}]/gu) ?? []).join("").toLowerCase();

/** A table row or list item, as words in a sentence. */
function asWords(q: string): string {
  const s = q.replace(/\s*\n\s*/g, " ").trim();
  return s.startsWith("|") ? s.split("|").map(x => x.trim()).filter(Boolean).join(", ") : s.replace(/^(?:[-*+]|\d+[.)]|#{1,6}|>)\s+(?:\[.\]\s+)?/, "");
}

/** Do these words say what the quoted ones say (all of its numbers, or most of its words)? */
function saysIt(words: string, q: string): boolean {
  const n = q.match(/\d+(?:[.,]\d+)*/g) ?? [], a = letters(words), b = letters(q);
  if (n.length) return n.every(x => new RegExp(`(?:^|[^\\d.])${x.replace(/\./g, "\\.")}(?![\\d]|\\.\\d)`).test(words));
  const two = Array.from({ length: Math.max(0, b.length - 1) }, (_, i) => b.slice(i, i + 2));
  return two.length > 0 && two.filter(x => a.includes(x)).length >= two.length * .6;
}

/**
 * What to show where a tag with the words `quoted` stood: "" = nothing is missing. before / after = the answer around it
 * without its tags; more = the answer is still being written, so its end says nothing yet; spaced = a space stood after the tag.
 */
export function gapWords(before: string, after: string, quoted: readonly string[], more: boolean, spaced = false): string {
  // (**bold** around the tag says nothing)
  const bold = /[*_]+$/.exec(before)?.[0] ?? "", inBold = !!bold && after.startsWith(bold), line = (bold ? before.slice(0, -bold.length) : before).trimEnd(), rest = inBold ? after.slice(bold.length) : after;
  const open = OPENED.test(line) && CLOSES.test(rest.trimStart()), q = quoted.map(asWords).filter(x => letters(x));
  const colon = !open && /(?:^|[^\d\s])\s*[：:]$/.test(line) && !ENDS.test(rest), wants = !open && WANTS.test(line) && (ENDS.test(rest) || (ANEW.test((spaced ? " " : "") + rest) && !/^\s*[\d$*「“"]/.test(rest))), goesOn = colon || (wants && !ENDS.test(rest)), next = goesOn ? /^[^。！？!?\n]*/.exec(rest)?.[0] ?? "" : "";
  if (!q.length || (!open && !goesOn && !wants && (!SHORT.test(line) || !ENDS.test(rest)))) return "";
  if (colon && ((more && next === rest) || q.every(x => saysIt(next, x)))) return ""; // (said right after its tag)
  if (!open && (more && !rest.trim() || BLOCK.test(rest))) return "";
  // Said in this very sentence, or right on the next line after a colon: nothing was lost. (Somewhere else in the answer
  // is not enough: 「本次的记录是。」 stayed empty because the sentence before it had the same words, 12-26)
  const all = letters((line.split(/[。！？!?\n）)]/).pop() ?? "") + (/^\s*\n/.test(rest) ? rest.trimStart().split("\n")[0] : ""));
  if (q.every(x => all.includes(letters(x)))) return "";
  const stop = /^[ \t]*[。．.；;，,！!？?]/.test(rest) || open || goesOn, text = q.map(x => (stop ? x.replace(/[。．.；;，,]+$/, "") : x));
  if (open) return text.join("；");
  const han = /[\p{Script=Han}：]$/u.test(line), row = quoted.some(x => x.trim().startsWith("|"));
  return (han || inBold || /\s$/.test(before) ? "" : " ") + (row ? text.join("; ") : text.map(x => (han ? `「${x}」` : `“${x}”`)).join(han ? "、" : ", ")) + (goesOn && !/^\s*[（(]/.test(rest) ? (wants ? (han ? "。" : ".") : han ? "，" : ",") + (han || /^\s/.test(rest) ? "" : " ") : "");
}

/** Where a part of a sentence ends: the number of a sum is looked for in the part its tag stands in. */
const PART = /[，；。！？\n]|[,;!?.](?=\s|$)/g;
const everyIn = (t: string) => [...numbersIn(t, { words: true }), ...bareNumbers(t)], valuesOf = (t: string) => everyIn(t).map(n => n.value);
/** 「高出 1.3 个标准差<calc>… = 1.33</calc>」: said already, rounded (a bare 1 may count something else: 1 号样品). */
const rounds = (t: string, value: number) => everyIn(t).some(n => (n.step < 1 || Math.abs(n.value) >= 10) && Math.abs(n.value - value) <= n.step / 2 + 1e-9);
/**
 * 「比值为 <calc>0.43/0.25 = 1.72</calc>，即…」, 「容量在 <calc>110-20 = 90</calc> 到 <calc>110+20 = 130</calc> mAh/g 之间」
 * (exam 12-28: shown as 「在 到 mAh/g 之间」): the number stood only in the sum. What the sum comes to is put there, when
 * the tag stands where a number would (after a word, not after a number or the end of a sentence) and that part of the
 * sentence does not have the number. Told by the numbers, not by the words around them.
 */
export function gapSum(before: string, after: string, sum: string, spaced = false): string {
  const line = before.trimEnd(), to = /[=＝≈]\s*([^=＝≈]+)$/.exec(sum)?.[1].trim() ?? "", value = valuesOf(to)[0];
  if (value === undefined || !/[\p{L}（(：:=＝≈]$/u.test(line)) return "";
  const head = line.slice(Math.max(0, ...[...line.matchAll(PART)].map(m => m.index + 1))), tail = after.slice(0, after.search(PART) < 0 ? after.length : after.search(PART));
  // (「约 20 g<calc>…= 20.1 g</calc>」: its number stands right before it, rounded or not)
  if (numbersIn(head, { words: true }).some(n => n.to >= head.length) || valuesOf(`${head} ${tail}`).includes(value) || rounds(`${head} ${tail}`, value)) return "";
  return (!/\s$/.test(before) && /[\p{Script=Han}：]$/u.test(line) ? "" : " ") + to + (spaced && /^[^\s，；。！？,;!?.）)]/.test(after) ? " " : "");
}
