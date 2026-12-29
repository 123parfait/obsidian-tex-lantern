// What an answer rests on, checked by the plugin (user 12-24: nothing made up; sentences and numbers must be true):
//   a quoted sentence   has to stand word for word in the very text AI names (core/quote-check.ts)
//   a sum               is worked out again, from numbers those texts have (core/sum-check.ts)
//   a number without    (「得分 0.92」) has to stand somewhere in all that (answer-bare.ts)
//   a number with unit  has to be in a text that was sent, in your own words, or be such a sum (a table cell without
//                       a unit: its value has to stand there, with or without a unit)
//   a sentence AI quoted for a number has to have that number. It stands somewhere else (the morning's 92 ℃, said of
//                       the afternoon): that is no source, it is said ("other"). A place AI did not point at, found by
//                       the plugin because a number stands there, is never shown as compared (Cited.found). A sum does
//                       not get around that: worked out from the afternoon's numbers only, it is the afternoon's
// AI's own 推断 / 常识 are only passed on: nobody can check those here. Whatever does not match is said (Wrong), so it
// can be asked again once (services/task-check.ts) and is marked if it still does not. Nothing here changes the answer.
// Pure: no Obsidian, no editor, nothing is sent.
import { type Tag, lettersIn } from "../context/cite";
import { numbersInDrawings } from "../core/drawing-numbers";
import { type Replaced, calledOld, replacedBy } from "../core/old-values";
import { type Num, numbersIn, sameNumber } from "../core/numbers";
import { unitSlip } from "../core/number-changes";
import { unitsNamed } from "../core/named-units";
import { oneKind } from "../core/owner";
import { wordsBefore } from "../core/value-names";
import { withoutUnchecked } from "../core/unchecked";
import { saidOf } from "../core/spans";
import { type Mark, OF_NUMBER } from "../core/source";
import { isCount, isHowMany } from "../core/units";
import { pickItems } from "../tasks/pick";
import { nowhere } from "./answer-bare";
import { workOut } from "./answer-sums";
import { type CheckWith, type Cited, Texts, same } from "./answer-texts";
import { assumed, roundly, simpleSum } from "./answer-ease";
import { correctedBy, correctedIn, ofEach, whyNot } from "./answer-why";
import { countThere, wrongCounts } from "./answer-counts";
import { meansOf, spreadHolds } from "./answer-spread";
import { type Basis, type Piece, type Wrong, accounted, basisOf, coverBefore, handBack, isBlock, sameSentence } from "./answer-basis";
export { type CheckWith, type Cited, typedNumbers } from "./answer-texts";
export { type Piece, type Wrong, isBlock } from "./answer-basis";

/** The answer cut into its parts, each with its tags (a tag past the end of an answer that was cut short is dropped). */
export function piecesWithTags(answer: string, tags: readonly Tag[]): Piece[] {
  const out: Piece[] = pickItems(answer).map(i => ({ ...i, tags: [] })), ends: number[] = [];
  let n = 0;
  for (const p of out) ends.push(n += lettersIn(p.src));
  for (const t of tags) {
    let k = ends.findIndex(e => e >= Math.max(1, t.at));
    // 「…不显著。（[[论文，第 5 页]]）<src>」: what names the place after the full stop belongs to the sentence before it, and so does its tag
    while (k > 0 && out[k - 1].para === out[k].para && !out[k - 1].whole && ONLY_PLACE.test(upTo(out[k].src, t.at - ends[k - 1]))) k--;
    if (k >= 0) out[k].tags.push(t);
  }
  return out;
}
/** Only links and brackets: no words of its own. */
const ONLY_PLACE = /^[\s（(]*(?:(?:见|参见|出自|来自|see)?\s*!?\[\[[^\]\n]*\]\][\s、，,；;]*)+[\s）)。.]*$/i;
/** The beginning of a text with so many letters and digits. */
function upTo(s: string, letters: number): string {
  let i = 0;
  for (let n = 0; i < s.length && (n < letters || !lettersIn(s[i])); i++) if (lettersIn(s[i])) n++;
  return s.slice(0, i);
}
export const textOf = (pieces: readonly Piece[]) => pieces.map(p => p.src).join("");

export interface Checked { cited: Cited[]; marks: Mark[]; wrong: Wrong[]; /** Numbers nothing went along for: neither right nor wrong here, and no basis later. */ loose: [number, number][]; /** Values you gave twice, differently: to be looked at, neither right nor wrong. */ maybe: Mark[] }

/** The numbers of part `k` that hold: nothing is said against them. */
export function holding(pieces: readonly Piece[], k: number, got: Checked): Num[] {
  const at = pieces.slice(0, k).reduce((n, p) => n + p.src.length, 0);
  return isBlock(pieces[k].src) ? [] : numbersIn(pieces[k].src).filter(n => !isCount(n.unit) && !got.marks.some(m => OF_NUMBER.has(m.is) && m.from < at + n.to && at + n.from < m.to));
}

/** The words that say what a number is of. */
const before = (src: string, n: Num) => wordsBefore(src, n.from, numbersIn(src, { words: true }).filter(x => x.to <= n.from).pop()?.to);

/** "±0.21" of values that spread by 0.57: said with what is right. */
function notSpread(x: { shown: string; right: string; there?: true }, n: Num, at: number, piece: number, c: CheckWith, bad: Mark[], wrong: Wrong[]): void {
  bad.push({ from: at + n.from, to: at + n.to, is: c.rewriting ? "new" : "number", ...(c.rewriting ? {} : { why: { is: x.there ? "each" : "sum", text: x.shown, right: [x.right] } }) });
  wrong.push({ piece, what: "number", why: `${n.text} is not how far these values spread: ${x.shown}` });
}

/** "7 个样品" where the quoted sentence has 5 of them. */
function countsOf(p: Piece, piece: number, at: number, b: Basis, bad: Mark[], wrong: Wrong[]): void {
  for (const x of wrongCounts(p.src, b.quoted.map(q => q.quote), v => b.made.some(w => [...w.derived, ...w.used].some(y => y.value === v)))) {
    if (bad.some(m => m.from < at + x.to && at + x.from < m.to)) continue;
    bad.push({ from: at + x.from, to: at + x.to, is: "other" });
    wrong.push({ piece, what: "other", why: `"${x.text}" is not what you quoted for it: that says ${x.there.join(", ")}. Put the right number, or quote the sentence that has this one` });
  }
}
/** Numbers without a unit that stand nowhere. */
function bareOf(piece: number, at: number, lost: readonly Num[], bad: Mark[], wrong: Wrong[]): void {
  for (const n of lost) {
    if (bad.some(m => m.from < at + n.to && at + n.from < m.to)) continue;
    bad.push({ from: at + n.from, to: at + n.to, is: "number" });
    wrong.push({ piece, what: "number", why: `${n.text} stands in none of the texts and was not worked out from them` });
  }
}
/** "61 人" for "(n = 61)", "2518 名" for a table's 2518: how many there are, with a word only the answer has. */
const countHolds = (n: Num, b: Basis, texts: Texts): boolean => isHowMany(n.unit) && (countThere(n.value, b.quoted.map(x => x.quote)) || (!b.quoted.length && n.value >= 100 && !!texts.find({ ...n, unit: undefined })));
/** "95% 置信区间": which interval it is, said once in a paper and not again beside each number. */
const isInterval = (src: string, n: Num, texts: Texts): boolean => n.unit === "%" && /^\s*(?:的?\s*置信|CI\b|confidence)/i.test(src.slice(n.to)) && !!texts.find(n);

/** The mark of a whole part: what it rests on, or what AI calls it. */
function restsOn(b: Basis, ids: number[], from: number, to: number, marks: Mark[]): void {
  const sums = b.sums.length ? { sums: b.sums } : {};
  if (b.is === "guess") marks.push({ from, to, is: "guess", ...(ids.length ? { ids } : {}), ...sums });
  else if (ids.length) marks.push({ from, to, is: "source", ids, ...sums });
  else if (b.sums.length) marks.push({ from, to, is: "sum", ...sums });
  else if (b.is) marks.push({ from, to, is: b.is === "none" ? "absent" : b.is });
  if (b.lost === "words" || (b.lost && !b.quoted.length)) marks.push({ from, to, is: "lost" });
}

/** Check every part of an answer. */
export function checkAnswer(pieces: readonly Piece[], c: CheckWith): Checked {
  const texts = new Texts(c), cited: Cited[] = [], marks: Mark[] = [], wrong: Wrong[] = [], loose: [number, number][] = [], maybe: Mark[] = [], claimed = numbersIn(c.claimed ?? "", { words: true });
  const ifs = pieces.map(p => (isBlock(p.src) ? [] : assumed(p.src))), noted = correctedIn(texts.plain);
  texts.assume(ifs.flat().flatMap(x => x.nums));
  const sums = workOut(pieces, texts), means = meansOf(sums), plain = pieces.some(p => p.tags.some(t => t.kind === "plain"));
  const basis: Basis[] = pieces.map((p, k) => basisOf(p, k, texts, sums, wrong));
  coverBefore(pieces, basis);
  handBack(pieces, basis, texts);
  sameSentence(pieces, basis, texts);
  texts.point(basis.flatMap(b => b.quoted));
  const idOf = (x: Cited) => { let i = cited.findIndex(y => same(x, y)); if (i < 0) i = cited.push(basis.some(b => b.quoted.some(y => same(x, y))) || x.seen ? x : { ...x, found: true }) - 1; return i + 1; };
  const made = basis.flatMap(b => b.made), named = unitsNamed(c.typed ?? "");
  let at = 0;
  pieces.forEach((p, k) => {
    const b = basis[k], from = at + p.src.length - p.src.trimStart().length, to = at + p.src.trimEnd().length, bad: Mark[] = [];
    b.quoted.forEach(idOf); // (these have the first numbers)
    // A value you changed since: said to be the old one it may stand, else it is marked, whatever AI says it rests on
    const old = (n: Num): boolean => {
      const note = correctedBy(n, before(p.src, n), noted), g: (Replaced & { round?: string; note?: true }) | undefined = note ?? (c.gone?.length ? texts.gone(n, before(p.src, n)) : undefined);
      if (!g || (!note && texts.sends(n)) || (g.calc && basis.some(x => x.made.some(w => [...w.derived, ...w.used].some(y => sameNumber(n, y)))))) return false;
      if (calledOld(p.src, g)) return true;
      bad.push({ from: at + n.from, to: at + n.to, is: "number", was: { now: g.now, ...(g.round ? { round: g.round } : {}), ...(g.calc ? { calc: g.calc } : {}), ...(g.note ? { note: true } : {}) } });
      wrong.push({ piece: k, what: "number", why: g.calc ? `${n.text} was worked out from ${g.calc}, and the user changed that to ${g.now} since. Work it out again from the new value and show it with <calc>` : `${n.text} is an old value: ${g.note ? `the note itself corrects it to ${g.now}` : `the user changed it to ${g.now} later in the discussion`}. Use the new value, or say plainly that this is the old one` });
      return true;
    };
    // In a drawing only its words and its data are compared. Not asked again: a fixed sentence can be put in, not a piece of code
    const drawn = isBlock(p.src), nums = drawn ? numbersInDrawings(p.src) : numbersIn(p.src);
    for (const n of nums) {
      if (old(n) || ifs[k].some(x => x.nums.some(y => sameNumber(n, y)))) continue;
      const m = !drawn && c.maybe?.length && !texts.sends(n) ? replacedBy(n, before(p.src, n), c.maybe) : undefined;
      if (m && !numbersIn(p.src, { words: true }).some(x => sameNumber(x, m.nowNum))) maybe.push({ from: at + n.from, to: at + n.to, is: "maybe", was: { now: m.now, ...(m.round ? { round: m.round } : {}) } });
      const known = b.is === "known";
      if (!drawn && !c.sent.length && b.is !== "known" && !accounted(n, nums, b, made, texts)) loose.push([at + n.from, at + n.to]);
      if (known || !c.sent.length || (isCount(n.unit) && (b.is || plain || /^\s*#/.test(p.src)))) continue;
      if (countHolds(n, b, texts) || isInterval(p.src, n, texts)) continue;
      const from = accounted(n, nums, b, made, texts), came = made.flatMap(w => w.derived), near = b.quoted.length ? b.quoted : b.cited, quotes = near.map(x => withoutUnchecked(x.quote)), cells = texts.cells(near), asIs = drawn || c.rewriting !== undefined;
      const spread = drawn ? undefined : spreadHolds(p.src, n, means, texts.plain, from === true);
      if (from === true && !spread) continue;
      if (spread) { if (!spread.is) notSpread(spread, n, at, k, c, bad, wrong); continue; }
      if (!asIs && from !== "unsure" && roundly(p.src, n, quotes, cells, came, texts.plain)) continue;
      // (AI wrote a sum for such a number here: that one counts, no other is looked for)
      const sum = asIs || from === "unsure" || [...b.made.flatMap(w => w.derived), ...b.right.flatMap(x => numbersIn(x.text))].some(y => oneKind(y, n)) ? undefined : simpleSum(p.src, n, quotes, cells);
      if (sum?.is === "yes") continue;
      if (from === "unsure" || sum) {
        const y = sum?.result ?? came.find(x => sameNumber(n, x) && saidOf(n, x) === "unsure")!, by = basis.flatMap(x => x.made).find(w => w.derived.includes(y)), made1 = sum?.shown ?? by?.shown[0];
        const got = ofEach(p.src, n, y, sum?.used ?? by?.used ?? [], texts, b.cited.map(x => x.quote), ifs.slice(0, k + 1).flatMap((l, j) => (pieces[j].para === p.para ? l : [])));
        if (got === "assumed") continue;
        bad.push("words" in got && !c.rewriting ? { from: at + got.words[0], to: at + got.words[1], is: "soft", why: got.why, ...(made1 ? { sums: [made1] } : {}) } : { from: at + n.from, to: at + n.to, is: c.rewriting ? "new" : "number", ...("why" in got && got.why ? { why: got.why } : {}) });
        continue;
      }
      const why = drawn ? undefined : whyNot(p.src, n, b.right, came, texts);
      if (from && from !== true) {
        bad.push({ from: at + n.from, to: at + n.to, is: "other", ...(from.length ? { ids: from.map(idOf) } : {}) });
        if (!drawn) wrong.push({ piece: k, what: "other", why: `${n.text} neither stands in what you quoted for it nor comes from it${from.length ? `, but from text [${from[0].sent + 1}]: "${from[0].quote}"` : ""}. Is it the wrong number for this sentence, put the right one; is it right, quote the sentence that has it too` });
        continue;
      }
      const slip = unitSlip(n, texts.kept), wanted = slip && n.unit && named.has(n.unit);
      // In a rewrite of your own text you see every change before it goes in: such a number is pointed out, not kept out
      bad.push({ from: at + n.from, to: at + n.to, is: wanted ? "unit" : c.rewriting ? "new" : "number", ...(slip ? { said: slip } : {}), ...(why && !c.rewriting ? { why } : {}) });
      if (wanted) continue;
      if (!drawn) wrong.push({ piece: k, what: "number", why: `${n.text} stands in none of the texts and was not worked out from them${n.ratio || n.unit === "倍" ? " (show it with <calc>: the one number divided by the other)" : ""}${claimed.some(x => sameNumber(n, x)) ? "; an earlier answer of yours is no source for it: if it is general knowledge, put <known/> after it" : ""}` });
    }
    if (!drawn && c.rewriting === undefined && c.sent.length && b.is !== "known") bareOf(k, at, nowhere(p.src, texts, [...made.flatMap(w => [...w.derived, ...w.used]), ...ifs[k].flatMap(x => x.nums)], b.quoted.map(x => x.quote)), bad, wrong);
    if (!drawn && c.rewriting === undefined && !b.is && !plain && !/^\s*#/.test(p.src)) countsOf(p, k, at, b, bad, wrong);
    // What AI calls its own conclusion is never one that a source says: a sentence it quoted for it is still named, one the plugin found by a number is not
    const ids = [...new Set((b.is === "guess" || b.is === "none" ? b.quoted : b.cited).map(idOf))];
    restsOn(b, ids, from, to, marks);
    marks.push(...bad);
    at += p.src.length;
  });
  if (plain && !marks.some(m => !OF_NUMBER.has(m.is))) marks.unshift({ from: 0, to: at, is: "plain" });
  // A quotation that was not copied well is let go where another one holds
  return { cited, marks, loose, maybe, wrong: wrong.filter(w => w.what !== "quote" || !basis[w.piece].quoted.length) };
}

