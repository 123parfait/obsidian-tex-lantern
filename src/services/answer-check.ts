// What an answer rests on, checked by the plugin (user 12-24: nothing made up; sentences and numbers must be true):
//   a quoted sentence   has to stand word for word in the very text AI names (core/quote-check.ts)
//   a sum               is worked out again, from numbers those texts have (core/sum-check.ts)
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
import { type Num, numbersIn, sameNumber, turnedInto } from "../core/numbers";
import { unitSlip } from "../core/number-changes";
import { unitsNamed } from "../core/named-units";
import { yourWords } from "../core/your-words";
import { saysEnough } from "../core/quote-check";
import { ratioHolds, timesHold } from "../core/ratio";
import { saidOf } from "../core/spans";
import { type Mark, OF_NUMBER } from "../core/source";
import { isCount } from "../core/units";
import { pickItems } from "../tasks/pick";
import { type Sums, type Worked, workOut } from "./answer-sums";
import { type CheckWith, type Cited, Texts, same, typedNumbers } from "./answer-texts";
export type { CheckWith, Cited } from "./answer-texts";

/** A part of an answer that is checked as one: a sentence, a list item, a table, with the tags that came after it. */
export interface Piece { src: string; whole: boolean; para: number; tags: Tag[] }

/** The answer cut into its parts, each with its tags (a tag past the end of an answer that was cut short is dropped). */
export function piecesWithTags(answer: string, tags: readonly Tag[]): Piece[] {
  const out: Piece[] = pickItems(answer).map(i => ({ ...i, tags: [] })), ends: number[] = [];
  let n = 0;
  for (const p of out) ends.push(n += lettersIn(p.src));
  for (const t of tags) { const k = ends.findIndex(e => e >= Math.max(1, t.at)); if (k >= 0) out[k].tags.push(t); }
  return out;
}
export const textOf = (pieces: readonly Piece[]) => pieces.map(p => p.src).join("");

/** Something that did not match: which part of the answer, what kind of thing, and what is wrong (told to AI when it is asked again). */
export interface Wrong { piece: number; what: "quote" | "words" | "sum" | "number" | "other"; why: string }
export interface Checked { cited: Cited[]; marks: Mark[]; wrong: Wrong[]; /** Numbers nothing went along for: neither right nor wrong here, and no basis later. */ loose: [number, number][] }

const isBlock = (src: string) => /^\s*(?:`{3,}|~{3,}|\$\$)/.test(src);
/**
 * All the numbers of an answer (not how many of something) are ones you typed in this discussion ("yours"), or that and
 * ones compared before ("before"). No number in it: words of yours, with what you typed (`said`).
 */
export function saidBefore(answer: string, c: CheckWith): Pick<Mark, "is" | "said"> | undefined {
  const all = numbersIn(answer).filter(n => !isCount(n.unit)), typed = c.typed ?? "", yours = numbersIn(typed, { words: true }), bare = typedNumbers(typed), checked = numbersIn(c.checked ?? "", { words: true });
  const mine = (n: Num) => yours.some(x => sameNumber(n, x)) || bare.some(x => sameNumber({ ...n, unit: undefined }, x));
  if (!all.length) { const said = yourWords(answer, typed); return said.length ? { is: "yours", said: said.slice(0, 2) } : undefined; }
  if (!all.every(n => mine(n) || checked.some(x => sameNumber(n, x)))) return undefined;
  return { is: all.every(mine) ? "yours" : "before" };
}

/** Parts AI gave nothing for, between others it did, that only say again what you typed. */
export function yourParts(pieces: readonly Piece[], marks: readonly Mark[], c: CheckWith): Mark[] {
  let at = 0;
  return pieces.flatMap(p => {
    const from = at, to = at += p.src.length;
    if (isBlock(p.src) || marks.some(m => m.from < to && m.to > from)) return [];
    const said = yourWords(p.src, c.typed ?? "", true);
    return said.length ? [{ from, to, is: "yours", said }] : [];
  });
}

/** What one part of the answer rests on. */
interface Basis { /** All of them; quoted = those AI pointed at itself. */ cited: Cited[]; quoted: Cited[]; sums: string[]; /** Its own sums. */ made: Worked[]; is?: "guess" | "known"; lost?: "quote" | "words" }

/** The numbers of part `k` that hold: nothing is said against them. */
export function holding(pieces: readonly Piece[], k: number, got: Checked): Num[] {
  const at = pieces.slice(0, k).reduce((n, p) => n + p.src.length, 0);
  return isBlock(pieces[k].src) ? [] : numbersIn(pieces[k].src).filter(n => !isCount(n.unit) && !got.marks.some(m => OF_NUMBER.has(m.is) && m.from < at + n.to && at + n.from < m.to));
}

/** Check every part of an answer. */
export function checkAnswer(pieces: readonly Piece[], c: CheckWith): Checked {
  const texts = new Texts(c), cited: Cited[] = [], marks: Mark[] = [], wrong: Wrong[] = [], loose: [number, number][] = [], claimed = numbersIn(c.claimed ?? "", { words: true });
  const sums = workOut(pieces, texts), plain = pieces.some(p => p.tags.some(t => t.kind === "plain"));
  const basis: Basis[] = pieces.map((p, k) => basisOf(p, k, texts, sums, wrong));
  coverBefore(pieces, basis);
  handBack(pieces, basis, texts);
  sameSentence(pieces, basis, texts);
  const idOf = (x: Cited) => { let i = cited.findIndex(y => same(x, y)); if (i < 0) i = cited.push(basis.some(b => b.quoted.some(y => same(x, y))) || x.seen ? x : { ...x, found: true }) - 1; return i + 1; };
  const made = basis.flatMap(b => b.made), named = unitsNamed(c.typed ?? "");
  let at = 0;
  pieces.forEach((p, k) => {
    const b = basis[k], from = at + p.src.length - p.src.trimStart().length, to = at + p.src.trimEnd().length, bad: Mark[] = [];
    b.quoted.forEach(idOf); // (these have the first numbers)
    const nums = isBlock(p.src) ? [] : numbersIn(p.src);
    for (const n of nums) {
      if (!c.sent.length && b.is !== "known" && !accounted(n, nums, b, made, texts)) loose.push([at + n.from, at + n.to]);
      if (b.is === "known" || !c.sent.length || (isCount(n.unit) && (b.is || plain || /^\s*#/.test(p.src)))) continue;
      const from = accounted(n, nums, b, made, texts);
      if (from === true) continue;
      if (from === "unsure") { bad.push({ from: at + n.from, to: at + n.to, is: c.rewriting ? "new" : "number" }); continue; }
      if (from) {
        bad.push({ from: at + n.from, to: at + n.to, is: "other", ...(from.length ? { ids: from.map(idOf) } : {}) });
        wrong.push({ piece: k, what: "other", why: `${n.text} neither stands in what you quoted for it nor comes from it${from.length ? `, but from text [${from[0].sent + 1}]: "${from[0].quote}"` : ""}. Is it the wrong number for this sentence, put the right one; is it right, quote the sentence that has it too` });
        continue;
      }
      const slip = unitSlip(n, texts.kept), wanted = slip && n.unit && named.has(n.unit);
      // In a rewrite of your own text you see every change before it goes in: such a number is pointed out, not kept out
      bad.push({ from: at + n.from, to: at + n.to, is: wanted ? "unit" : c.rewriting ? "new" : "number", ...(slip ? { said: slip } : {}) });
      if (wanted) continue;
      wrong.push({ piece: k, what: "number", why: `${n.text} stands in none of the texts and was not worked out from them${n.ratio || n.unit === "倍" ? " (show it with <calc>: the one number divided by the other)" : ""}${claimed.some(x => sameNumber(n, x)) ? "; an earlier answer of yours is no source for it: if it is general knowledge, put <known/> after it" : ""}` });
    }
    const ids = [...new Set(b.cited.map(idOf))];
    if (ids.length) marks.push({ from, to, is: "source", ids, ...(b.sums.length ? { sums: b.sums } : {}) });
    else if (b.sums.length) marks.push({ from, to, is: "sum", sums: b.sums });
    else if (b.is) marks.push({ from, to, is: b.is });
    if (b.lost === "words" || (b.lost && !b.quoted.length)) marks.push({ from, to, is: "lost" });
    marks.push(...bad);
    at += p.src.length;
  });
  if (plain && !marks.some(m => !OF_NUMBER.has(m.is))) marks.unshift({ from: 0, to: at, is: "plain" });
  // A quotation that was not copied well is let go where another one holds
  return { cited, marks, loose, wrong: wrong.filter(w => w.what !== "quote" || !basis[w.piece].quoted.length) };
}

/** What AI said a part rests on, as far as it holds. */
function basisOf(p: Piece, k: number, texts: Texts, sums: Sums, wrong: Wrong[]): Basis {
  const b: Basis = { cited: [], quoted: [], sums: [], made: [] };
  for (const t of p.tags) {
    if (t.kind === "guess" || t.kind === "known") b.is ??= t.kind;
    if (t.kind !== "src") continue;
    const got = texts.quoted(t.n, t.text);
    // "粉 15 g" is short, but it stands there once, and it has the number of this part: that is what AI pointed at
    if ("why" in got && got.near && numbersIn(p.src).some(n => texts.inside(n, [got.near!]))) b.quoted.push(got.near);
    else if ("why" in got) { b.lost ??= "quote"; wrong.push({ piece: k, what: "quote", why: got.why }); } else b.quoted.push(got);
  }
  b.cited.push(...b.quoted);
  for (const t of p.tags) {
    if (t.kind !== "calc") continue;
    const sum = sums.get(t)!;
    if ("bad" in sum) { wrong.push({ piece: k, what: "sum", why: sum.bad === "from" ? `the sum "${t.text}" uses a number that stands in none of the texts (a change of unit is written without its factor: 2 km = 2000 m)` : sum.bad === "value" ? `the sum "${t.text}" does not come to that` : `the sum "${t.text}" cannot be read: only + - * / and brackets, with "= result"` }); continue; }
    b.sums.push(...sum.shown.filter(s => !b.sums.includes(s)));
    b.made.push(sum);
    for (const n of sum.used) { const c = (texts.find(n) ?? texts.find(n, turnedInto))?.cite; if (c && !b.cited.some(x => same(x, c))) b.cited.push(c); }
  }
  // Words between quotation marks in a sentence that comes from a text are said to be that text's own
  if (b.cited.length || b.lost) for (const m of p.src.matchAll(/[“「『]([^”」』\n]+)[”」』]/g)) {
    if (!saysEnough(m[1]) || texts.has(m[1])) continue;
    b.lost = "words";
    wrong.push({ piece: k, what: "words", why: `"${m[1]}" is between quotation marks but stands in none of the texts like that` });
  }
  return b;
}

/** <guess/> and <known/> also stand for the sentences right before them in the same paragraph that have nothing. */
function coverBefore(pieces: readonly Piece[], basis: Basis[]) {
  for (let k = pieces.length - 1; k > 0; k--) {
    const b = basis[k], a = basis[k - 1];
    if (b.is && pieces[k - 1].para === pieces[k].para && !pieces[k - 1].tags.length && !isBlock(pieces[k - 1].src)) a.is ??= b.is;
  }
}

/**
 * "早上 15 g；下午 18 g。" with both sentences named at the end: the morning's belongs to the part before. A sentence that
 * has no number of this part, but all those of one before it in the paragraph, is what that one rests on.
 */
function handBack(pieces: readonly Piece[], basis: Basis[], texts: Texts) {
  const nums = pieces.map(p => (isBlock(p.src) ? [] : numbersIn(p.src).filter(n => !isCount(n.unit)))), has = (n: Num, x: Cited) => !!(texts.inside(n, [x]) ?? texts.inside(n, [x], turnedInto));
  basis.forEach((b, k) => {
    if (b.quoted.length < 2 || !nums[k].length) return;
    for (const x of [...b.quoted]) {
      if (b.quoted.length < 2 || nums[k].some(n => has(n, x))) continue;
      for (let j = k - 1; j >= 0 && pieces[j].para === pieces[k].para; j--) {
        const to = basis[j], there = to.quoted.some(y => same(x, y));
        if (!nums[j].length || (!there && pieces[j].tags.length) || !nums[j].every(n => has(n, x))) continue;
        if (!there) { to.quoted.push(x); to.cited.push(x); }
        b.quoted = b.quoted.filter(y => y !== x);
        b.cited = b.cited.filter(y => y !== x);
        break;
      }
    }
  });
}

/**
 * "水温低 4 ℃；用时多 35 秒。" and then the tag: AI names what the sentence rests on at its end, it was only cut at the
 * semicolon. The parts before belong to it too, unless they have a number that is neither there nor in its sums.
 */
function sameSentence(pieces: readonly Piece[], basis: Basis[], texts: Texts) {
  for (let k = pieces.length - 1; k > 0; k--) {
    const b = basis[k], a = basis[k - 1], p = pieces[k - 1];
    if (!b.quoted.length || a.cited.length || a.is || p.tags.length || p.para !== pieces[k].para || !/[；;]\s*$/.test(p.src)) continue;
    const nums = numbersIn(p.src).filter(n => !isCount(n.unit)), sums = b.made.flatMap(w => w.derived);
    if (!nums.every(n => texts.inside(n, b.quoted) ?? sums.some(y => sameNumber(n, y)))) continue;
    a.cited.push(...b.quoted.filter(x => !nums.length || nums.some(n => texts.inside(n, [x]))));
  }
}

/**
 * Was all of this worked out from numbers of somewhere else, where the sentences AI quoted have others of the same kind
 * ("早上的粉是 18000 mg", from the afternoon's 18 g, with the morning's sentence quoted)? One number of theirs in it is
 * enough: a difference or a share of two sentences is no mistake.
 */
function elsewhere(w: Worked, all: readonly Num[], b: Basis, texts: Texts): boolean {
  if (!b.quoted.length || !w.roots.length) return false;
  return w.roots.every(n => {
    if (texts.inside(n, b.quoted) ?? texts.inside(n, b.quoted, turnedInto)) return false;
    const x = n.unit || n.ratio ? n : texts.find(n)?.num, rival = x && texts.rival(x, b.quoted);
    return !!rival && !(texts.yours(n) && all.some(m => sameNumber(m, rival)));
  });
}

/** "20*240/15" with your 20 g in it: a number of the sum without a unit is the one of the texts it was read as. */
function readAs(n: Num, y: Num, texts: Texts): boolean { const got = texts.find(y)?.num; return !!got?.unit && sameNumber(n, got); }

/**
 * Where a number of the answer comes from; what is found for it is added to what its part rests on. A list = AI quoted
 * something for this part, and it is not in there: the places it stands in instead (none = in your own words).
 */
function accounted(n: Num, all: readonly Num[], b: Basis, made: readonly Worked[], texts: Texts): boolean | Cited[] | "unsure" {
  const got = basisFor(n, all, b, made, texts);
  // A right sum, only the answer says it of a time that sum has nothing of ("每周 40 小时" from 8 小时 × 5 天): you look, AI is not asked to take it back
  return got === false && made.some(w => w.derived.some(y => sameNumber(n, y) && saidOf(n, y) === "unsure")) ? "unsure" : got;
}
function basisFor(n: Num, all: readonly Num[], b: Basis, made: readonly Worked[], texts: Texts): boolean | Cited[] {
  const right = made.filter(w => !elsewhere(w, all, b, texts)), derived = right.flatMap(w => w.derived), quotients = right.flatMap(w => w.quotients);
  if (texts.inside(n, b.quoted) || derived.some(y => sameNumber(n, y) && saidOf(n, y) === "yes") || right.some(w => b.made.includes(w) && w.used.some(y => sameNumber(n, y) || (y.unit === undefined && readAs(n, y, texts))))) return true;
  const turn = (from: Num) => { const say = `${from.text} = ${n.text}`; if (!b.sums.includes(say)) b.sums.push(say); return true; }, came = derived.find(r => turnedInto(n, r) && saidOf(n, r) === "yes"), there = texts.inside(n, b.quoted, turnedInto);
  if (there) return turn(there);
  if (timesHold(n, quotients) || ratioHolds(n, quotients, b.quoted.map(x => numbersIn(x.quote, { words: true })))) return true;
  const add = (c?: Cited) => { if (c && !b.cited.some(x => same(x, c))) b.cited.push(c); return true; }, got = texts.find(n);
  if (!b.quoted.length || got?.cite?.seen) {
    if (got) return add(got.cite);
    const turned = texts.find(n, turnedInto);
    return turned ? turn(turned.num) && add(turned.cite) : !!came && turn(came);
  }
  if (came) return turn(came);
  // Your own number next to what a note says is fine; in place of what the quoted sentence says it is not
  const yours = texts.yours(n), rival = yours && texts.rival(n, b.quoted);
  if (yours && (!rival || all.some(m => m !== n && sameNumber(m, rival)))) return true;
  const places = texts.places(n);
  if (places.length || got) return places;
  const turned = texts.places(n, turnedInto);
  if (turned.length) return turned;
  // Worked out rightly, only not from what AI quoted: where its numbers stand
  const from = made.find(w => !right.includes(w) && (w.derived.some(y => sameNumber(n, y) || turnedInto(n, y)) || timesHold(n, w.quotients) || ratioHolds(n, w.quotients, [])));
  return !!from && from.roots.flatMap(x => { const at = texts.places(x); return at.length ? at : texts.places(x, turnedInto); }).filter((x, i, l) => l.findIndex(y => same(x, y)) === i).slice(0, 2);
}
