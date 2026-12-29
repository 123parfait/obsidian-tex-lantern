// What each part of an answer rests on (services/answer-check.ts asks): the sentences AI quoted for it as far as they
// stand there, its sums, and for a number where it comes from. Pure.
import { type Tag } from "../context/cite";
import { type Num, numbersIn, sameNumber, turnedInto } from "../core/numbers";
import { saysEnough } from "../core/quote-check";
import { ratioHolds, timesHold } from "../core/ratio";
import { saidOf } from "../core/spans";
import { isCount } from "../core/units";
import type { Sums, Worked } from "./answer-sums";
import { type Cited, type Texts, same } from "./answer-texts";

/** A part of an answer that is checked as one: a sentence, a list item, a table, with the tags that came after it. */
export interface Piece { src: string; whole: boolean; para: number; tags: Tag[] }

/** Something that did not match: which part of the answer, what kind of thing, and what is wrong (told to AI when it is asked again). */
export interface Wrong { piece: number; what: "quote" | "words" | "sum" | "number" | "other"; why: string }
export const isBlock = (src: string) => /^\s*(?:`{3,}|~{3,}|\$\$)/.test(src);

/** What one part of the answer rests on. */
export interface Basis { /** All of them; quoted = those AI pointed at itself. */ cited: Cited[]; quoted: Cited[]; sums: string[]; /** Its own sums. */ made: Worked[]; is?: "guess" | "known" | "none"; /** What the sums that do not hold really come to. */ right: { shown: string; text: string }[]; lost?: "quote" | "words" }

/** What AI said a part rests on, as far as it holds. */
export function basisOf(p: Piece, k: number, texts: Texts, sums: Sums, wrong: Wrong[]): Basis {
  const b: Basis = { cited: [], quoted: [], sums: [], made: [], right: [] };
  for (const t of p.tags) {
    if (t.kind === "guess" || t.kind === "known" || t.kind === "none") b.is ??= t.kind;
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
    if ("bad" in sum && sum.right) b.right.push(sum.right);
    if ("bad" in sum) { wrong.push({ piece: k, what: "sum", why: sum.bad === "from" ? `the sum "${t.text}" uses a number that stands in none of the texts (a change of unit is written without its factor: 2 km = 2000 m)` : sum.bad === "value" ? `the sum "${t.text}" does not come to that${sum.right ? ` but to ${sum.right.text}` : ""}` : `the sum "${t.text}" cannot be read: only + - * / and brackets, with "= result"` }); continue; }
    b.sums.push(...sum.shown.filter(s => !b.sums.includes(s)));
    b.made.push(sum);
    for (const [i, n] of sum.as.entries()) { if (sum.bare.includes(sum.used[i])) continue; const c = (texts.find(n) ?? texts.find(n, turnedInto))?.cite; if (c && !b.cited.some(x => same(x, c))) b.cited.push(c); }
  }
  // Words between quotation marks in a sentence that comes from a text are said to be that text's own
  if (b.cited.length || b.lost) for (const m of p.src.matchAll(/[“「『]([^”」』\n]+)[”」』]/g)) {
    if (!saysEnough(m[1]) || texts.has(m[1]) || texts.foreign(m[1])) continue;
    b.lost = "words";
    wrong.push({ piece: k, what: "words", why: `"${m[1]}" is between quotation marks but stands in none of the texts like that` });
  }
  return b;
}

/** <guess/> and <known/> also stand for the sentences right before them in the same paragraph that have nothing. */
export function coverBefore(pieces: readonly Piece[], basis: Basis[]) {
  for (let k = pieces.length - 1; k > 0; k--) {
    const b = basis[k], a = basis[k - 1];
    if (b.is && b.is !== "none" && pieces[k - 1].para === pieces[k].para && !pieces[k - 1].tags.length && !isBlock(pieces[k - 1].src)) a.is ??= b.is;
  }
}

/**
 * "早上 15 g；下午 18 g。" with both sentences named at the end: the morning's belongs to the part before. A sentence that
 * has no number of this part, but all those of one before it in the paragraph, is what that one rests on.
 */
export function handBack(pieces: readonly Piece[], basis: Basis[], texts: Texts) {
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
export function sameSentence(pieces: readonly Piece[], basis: Basis[], texts: Texts) {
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
export function accounted(n: Num, all: readonly Num[], b: Basis, made: readonly Worked[], texts: Texts): boolean | Cited[] | "unsure" {
  const got = basisFor(n, all, b, made, texts);
  // A right sum, only the answer says it of a time that sum has nothing of ("每周 40 小时" from 8 小时 × 5 天): you look, AI is not asked to take it back
  if (got === true || !(got === false ? made : made.filter(w => b.made.includes(w) && !elsewhere(w, all, b, texts))).some(w => w.derived.some(y => sameNumber(n, y) && saidOf(n, y) === "unsure"))) return got;
  // (a text that goes along says "每周用粉 165 g" too: nothing to look at)
  return got && texts.given().some(x => sameNumber(n, x) && n.each?.every(e => x.each?.includes(e))) ? true : "unsure";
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
  if (n.unit === "年" && texts.dated(n, b.quoted)) return true;
  const places = texts.places(n), instead = texts.rival(n, b.quoted);
  // Not in the quoted sentence, but close by it: fine, unless it stands where that sentence has another one of its kind
  if (places.length && (!instead || all.some(m => m !== n && sameNumber(m, instead))) && texts.beside(n, b.quoted)) return true;
  if (places.length || got) return places;
  const turned = texts.places(n, turnedInto);
  if (turned.length) return turned;
  // Worked out rightly, only not from what AI quoted: where its numbers stand
  const from = made.find(w => !right.includes(w) && (w.derived.some(y => sameNumber(n, y) || turnedInto(n, y)) || timesHold(n, w.quotients) || ratioHolds(n, w.quotients, [])));
  return !!from && from.roots.flatMap(x => { const at = texts.places(x); return at.length ? at : texts.places(x, turnedInto); }).filter((x, i, l) => l.findIndex(y => same(x, y)) === i).slice(0, 2);
}
