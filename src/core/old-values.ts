// Values you gave in a discussion and changed later ("水温 95 ℃" … "不对，水温改成 90 ℃"): the old one appeared before,
// but it does not hold any more (0.5.5 long discussions: rather nothing than an old value taken for the present one).
// Told from your own words only, by how a change is said (改成, 应该是, 不是 … 是 …, instead of) and by the unit and the
// names before the number (value-names.ts). Said too vaguely: only that it may not hold (maybe), so that nothing right is
// ever called old. Also here: a number you only ask back about ("是 93 ℃ 吗") is not one you gave. Pure.
import { type Num, bareNumbers, numbersIn, sameNumber, turnedInto } from "./numbers";
import { convert, isCount, sameUnit } from "./units";
import { type Names, akin, names, namesOf, sameThing, tellsApart, wordsBefore } from "./value-names";

/** A value that was replaced: what it was, what you changed it to (as you wrote it), and in which of the texts. */
export interface Replaced { old: Num; now: string; nowNum: Num; by: number; of: Names; /** The same number also stands for something else: it is this one only after these names. */ only?: Names; /** It may not hold any more: only a reminder. */ maybe?: true; /** It was worked out from this value, and that one was replaced. */ calc?: string }

/** "95 改成 90", "from 95 to 90": what stands between the old and the new one. */
const TO = /(?:改|换|变|更正|调整|调|修正)(?:成|为|到|回)|(?:应该|应当)(?:是|为)|应[是为]|→|->|=>|\b(?:changed?|corrected|updated) to\b/i;
/** Between a new one and the old one after it. */
const NOT = /(?:而不是|(?:^|[,，、\s])不是|instead of|rather than|,\s*not)\s*$/i;
/** Before an old one, whose new one follows ("不是 95 ℃，是 90 ℃"). */
const WAS_NOT = /(?:不是|并非|\bnot)\s*$/i, BUT = /是|\bbut\b|\bit'?s\b/i;
/** Says that something is put right, with the new value alone. */
const RIGHT = new RegExp(TO.source + "|不对|错了|弄错|写错|说错|记错|更正|纠正|\\b(?:wrong|correction|actually|should be|make it|change)\\b", "i");
const ASKS = /[?？]|[吗么呢]\s*[。.]?\s*$|是不是|对不对|是否|为什么|多少/;
/** Asks for an amount ("两倍是多少"): what is said before it in the sentence is given, not asked. */
const HOW_MUCH = /多少|几倍|\bhow (?:much|many)\b/i;
/** Only thought of ("如果用 90 ℃，要几分钟"), or a change that may be only thought of ("改成 90 ℃，要多少分钟"). */
const IF = /如果|假如|假设|假定|要是|若|的话|\b(?:if|suppose|assuming)\b/i, SURELY = /更正|纠正|不对|错了|弄错|写错|说错|记错|\b(?:wrong|correction)\b/i;
/** Said of a value: it is the one from before. */
const CALLED_OLD = /原来|原先|原本|旧|最初|一开始|起初|当时|不再|已经?改|(?:之前|以前|早先|先前)(?:是|说|写|定|用|给|按|记|的)|\b(?:previous(?:ly)?|original(?:ly)?|old|former(?:ly)?|initially|used to|no longer|instead of)\b/i;
/** Said of an amount more or less, a limit, a difference: not another value for the same thing. */
const APART = /再|加|减|增|降低|各|每|差|比|超过|低于|高于|至少|最多|以上|以下|误差|±|其中|\b(?:more|less|than|per|each|plus|minus|above|below|at least|at most)\b/i;

/** The sentences of a text with where they begin, their end sign included. */
export function sentences(text: string): { at: number; s: string }[] {
  const out: { at: number; s: string }[] = [];
  for (const m of text.matchAll(/(?:[^。！？!?；;\n.]|\.(?!\s|$))+(?:[。！？!?；;.]|\n|$)/g)) out.push({ at: m.index, s: m[0] });
  return out;
}

/** What a sentence says: all of it, or, where it asks for an amount, the part before that ("电压是 120 mV，两倍是多少"). */
export function saidIn(s: string): string {
  if (!ASKS.test(s)) return s;
  const parts = s.match(/[^，,]*[，,]|[^，,]+$/g) ?? [], k = parts.findIndex(p => ASKS.test(p)), lead = parts.slice(0, Math.max(0, k)).join("");
  return k > 0 && HOW_MUCH.test(parts[k]) && !IF.test(s) && (!RIGHT.test(lead) || SURELY.test(lead)) ? lead : "";
}

/** Every number of a sentence, also one without a unit. */
export function numbersOf(s: string): Num[] {
  const all = numbersIn(s, { words: true });
  return [...all, ...bareNumbers(s).filter(b => !all.some(n => b.from < n.to && n.from < b.to))].filter(n => !isCount(n.unit) && !n.ratio).sort((a, b) => a.from - b.from);
}

const oneKind = (a: Num, b: Num) => a.unit !== undefined && b.unit !== undefined && (sameUnit(a.unit, b.unit) || convert(1, a.unit, b.unit) !== null);
const equal = (a: Num, b: Num) => (a.unit !== undefined && b.unit !== undefined ? sameNumber(a, b) || turnedInto(a, b) : a.value === b.value);
interface Stands { num: Num; of: Names; by: number }

/** The old and the new one, where a sentence names both. */
export function pairIn(s: string, nums: readonly Num[]): [Num, Num] | undefined {
  for (let i = 0; i + 1 < nums.length; i++) {
    const [a, b] = [nums[i], nums[i + 1]], mid = s.slice(a.to, b.from), before = s.slice(0, a.from);
    const got: [Num, Num] | undefined = NOT.test(mid) ? [b, a] : TO.test(mid) || (WAS_NOT.test(before) && BUT.test(mid)) || (/^\s*to\s*$/i.test(mid) && /\bchange|\bfrom\s*$/i.test(before)) ? [a, b] : undefined;
    // One unit said for both ("把 90 改成 85 ℃")
    if (got && !equal(got[0], got[1])) { const unit = got[0].unit ?? got[1].unit; return unit === undefined ? got : [{ ...got[0], unit: got[0].unit ?? unit }, { ...got[1], unit: got[1].unit ?? unit }]; }
  }
  return undefined;
}

const nothing = (n: Names) => !n.runs.length && !n.labels.length;
const oneValue = (l: readonly Stands[]) => l.every(x => equal(x.num, l[0].num));

/** Which of the values that stand a correction to `n` is of: those it surely puts right, those it may. */
function meant(stands: readonly Stands[], n: Num, of: Names): { sure?: Stands; may: Stands[] } {
  const like = stands.filter(x => oneKind(x.num, n) && !equal(x.num, n)), rel = like.map(x => (nothing(of) ? "may" : sameThing(x.of, of)));
  // (a label alone, "B 组 4.1 kg", says less than one with its name)
  const full = like.filter((x, i) => rel[i] === "same" && !of.runs.length === !x.of.runs.length), same = full.length ? full : like.filter((_, i) => rel[i] === "same"), may = like.filter((_, i) => rel[i] === "may");
  const sure = same.pop() ?? (may.length && oneValue(may) ? may[may.length - 1] : undefined);
  return sure ? { sure, may: [] } : { may: like.some((_, i) => rel[i] !== "other") ? like.filter((_, i) => rel[i] !== "other") : oneValue(like) ? like.filter(x => akin(x.of, of)) : [] };
}

type Changes = { gone: Replaced[]; maybe: Replaced[] };
/** The last ones asked for: one question asks for the same several times. */
const last = new Map<string, Changes>();
/** The values that do not hold any more after these texts of yours, oldest first; maybe = the ones that may not (said again otherwise, or put right without saying which). */
export function changedIn(said: readonly string[]): Changes {
  const key = said.join("\0"), had = last.get(key);
  if (had) return had;
  const got = changesOf(said);
  if (last.size > 7) last.clear();
  last.set(key, got);
  return got;
}
function changesOf(said: readonly string[]): Changes {
  let gone: Replaced[] = [], maybe: Replaced[] = [], stands: Stands[] = [];
  said.forEach((text, by) => {
    let right = false; // "不对。水温是 90 ℃": said in the sentence before
    for (const { s: whole } of sentences(text)) {
      const s = saidIn(whole);
      if (!s) continue;
      const before = [...stands], nums = numbersOf(s), pair = pairIn(s, nums), one = (old: Num, now: Num, of: Names): Replaced => ({ old, now: s.slice(now.from, now.to).trim(), nowNum: now, by, of }), rest = (l: Replaced[], n: Num) => l.filter(g => !equal(g.old, n));
      const drop = (old: Num, now: Num, of: Names) => {
        gone = [...rest(gone, old), one(old, now, of)];
        stands = stands.filter(x => !(equal(x.num, old) && (nothing(of) || nothing(x.of) || !["other", "far"].includes(sameThing(x.of, of)))));
      };
      const says = RIGHT.test(s), cue = says ? s.search(RIGHT) : right ? 0 : -1, ofAt = (from: number): Names => {
        const last = nums.filter(x => x.to <= from).pop(), of = namesOf(wordsBefore(s, from, last?.to).replace(new RegExp(RIGHT.source, "gi"), " "));
        // "总产量 A 组 5.2 kg，B 组 4.1 kg": the second one is a 总产量 as well
        return last && of.labels.length && !of.runs.length ? { ...of, runs: ofAt(last.from).runs } : of;
      };
      if (pair) drop(pair[0], pair[1], ofAt(Math.min(pair[0].from, pair[1].from)));
      for (const n of nums) {
        if (pair && (n.from === pair[0].from || n.from === pair[1].from) && equal({ ...n, unit: undefined }, { ...pair[0], unit: undefined })) continue;
        let of = pair && n.from === pair[1].from ? ofAt(Math.min(pair[0].from, pair[1].from)) : ofAt(n.from);
        if (!pair && cue >= 0 && n.from > cue) {
          const { sure, may } = meant(stands.filter(x => before.includes(x)), n, of);
          if (sure) { if (nothing(of)) of = sure.of; drop(sure.num, n, sure.of); }
          for (const x of may) maybe = [...rest(maybe, x.num), one(x.num, n, x.of)];
        } else if (!pair && s === whole && !APART.test(s)) for (const x of stands.filter(x => x.by < by && oneKind(x.num, n) && !equal(x.num, n) && !nothing(of) && sameThing(x.of, of) === "same").slice(-1)) maybe = [...rest(maybe, x.num), one(x.num, n, x.of)];
        // Said again as it was: it holds again
        gone = gone.filter(g => !equal(g.old, n) || (g.by === by && !!pair) || sameThing(g.of, of) === "other");
        maybe = maybe.filter(g => !equal(g.old, n) || sameThing(g.of, of) === "other");
        stands.push({ num: pair && n.from === pair[1].from ? pair[1] : n, of, by });
      }
      right = says && !nums.length;
    }
  });
  // The same number also stands for something else: told by the names before it, or not at all
  const apart = (l: Replaced[]) => l.flatMap(g => { const others = stands.filter(x => equal(x.num, g.old) && !(g.maybe && sameThing(x.of, g.of) === "same")).map(x => x.of), only = others.length ? tellsApart(g.of, others) : undefined; return only === null ? [] : [only ? { ...g, only } : g]; });
  return { gone: apart(gone), maybe: apart(maybe.filter(m => !gone.some(g => equal(g.old, m.old))).map(m => ({ ...m, maybe: true as const }))) };
}
export const replacedIn = (said: readonly string[]): Replaced[] => changedIn(said).gone;

/** The replaced value a number of an answer is, if it is one. around = the words before it (wordsBefore), or the part it stands in. A value without a unit is only told by those. */
export function replacedBy<R extends Replaced>(n: Num, around: string, gone: readonly R[]): R | undefined {
  return gone.find(g => (!g.only || names(around, g.only)) && (g.old.unit === undefined ? n.value === g.old.value && !nothing(g.of) && names(around, g.of) : n.unit === undefined ? false : sameNumber(n, g.old) || turnedInto(n, g.old)));
}

/** This part of an answer says that the value is the old one, or names the new one beside it. */
export const calledOld = (part: string, g: Replaced) => CALLED_OLD.test(part) || (TO.test(part) && numbersOf(part).some(n => equal(n, g.nowNum)));

/** Your words without the numbers you only ask back about: ones AI said before with nothing behind them. */
export function withoutEchoes(text: string, claimed: readonly Num[]): string {
  if (!claimed.length) return text;
  let out = text;
  for (const { at, s } of sentences(text)) if (ASKS.test(s)) {
    for (const n of numbersIn(s, { words: true })) if (claimed.some(c => sameNumber(n, c))) out = out.slice(0, at + n.from) + " ".repeat(n.to - n.from) + out.slice(at + n.to);
  }
  return out;
}
