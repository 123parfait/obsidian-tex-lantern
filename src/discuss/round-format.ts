// One round of a discussion as it is kept, and how it is read back (history-format.ts has the discussion around it).
// What a newer version adds is carried along unknown (extra.ts), at each level: the round, its sources, its marks.
import type { Mark, Source, Why } from "../core/source";
import { type Stand, readStand } from "../core/stand";
import type { Anchor } from "../core/anchor";
import type { Review } from "../core/review";
import { readReview } from "./review-format";
import { EXTRA_MAX, type Extra, type Known, extraOf, withExtra } from "./extra";

/** A passage of another note that went along: which note, under which heading (0.5.3's first trials kept only these). */
export interface ReadPart { path: string; name: string; heading: string; /** One of your cards: so many of them fitted the question. */ fits?: number; /** A paper searched in full: so many places of it went along (0 = nothing in it, -1 = not read in time). */ bits?: number }
/** 思考: what was chosen ("auto", "low", "high") and what was used ("low", "high"). */
export interface ThinkUsed { chosen: string; used: string }
/** Something done in this round besides the answer (looked up, drawn, a file made): this version keeps it and says it needs a newer one. */
export interface Step { kind: string; [more: string]: unknown }

export interface KeptRound {
  /** Its own id (round-id.ts): the same question asked twice is two rounds. Rounds of before there were ids get one when read. */
  id?: string;
  request: string;
  answer: string;
  /** Its answer went into the note. */
  taken: boolean;
  /** When that was last changed (last-wins.ts). */
  takenAt?: number;
  /** AI asked back instead of answering (`answer` is its question). */
  asked?: boolean;
  /** What the answer leaves out because it was not in what was sent, by AI (context/missing.ts). */
  lacks?: string;
  /** The part of the discussion that was pointed at with this question. */
  quote?: string;
  /** Passages of other notes that went along with it. */
  read?: readonly ReadPart[];
  /** Where the answer comes from, and which part of it rests on what (core/source.ts). */
  sources?: readonly Source[];
  /** None at all = it was never compared (a record of before 0.5.3); an empty list = there was nothing to say. */
  marks?: readonly Mark[];
  /** 「加出处」: how far the documents support your text, by AI, with the sentences (core/stand.ts). */
  stands?: readonly Stand[];
  /** Where numbers stand that AI gave when nothing went along to compare with. Never a basis for a later answer. */
  loose?: readonly (readonly [number, number])[];
  think?: ThinkUsed;
  /** The note was too long: only the part around the request was sent. */
  partly?: boolean;
  steps?: readonly Step[];
  /** 固定: it goes along with every later question; pinAt = when that was last changed (the later of two devices counts). */
  pin?: boolean;
  pinAt?: number;
  /** Every earlier round that went along with this question, by id, as it was sent. */
  along?: readonly string[];
  /** Those of them that did because they were pinned or are about this question, by id (not the first and the last few, which always do). */
  brought?: readonly string[];
  /** Rounds of which only your own words went along, by id. */
  lines?: readonly string[];
  /** About a table or a drawing: this many of your earlier requests for it went along. */
  rules?: number;
  /** What stood in the note once it went in, where that is not simply the answer (you took a part of a rewrite, a table was built from your own). */
  put?: string;
  /** About a table or a drawing: how that stood when this was asked, where you had changed it since AI wrote it. */
  saw?: string;
  /** A second look you asked for (「复核」): what it said of this answer. Of another text once the answer changed (core/review.ts). */
  review?: Review;
  extra?: Extra;
}

const ROUND: Known<KeptRound> = { id: true, request: true, answer: true, taken: true, takenAt: true, asked: true, lacks: true, quote: true, read: true, sources: true, marks: true, stands: true, loose: true, think: true, partly: true, steps: true, pin: true, pinAt: true, along: true, brought: true, lines: true, rules: true, put: true, saw: true, review: true };
const SOURCE: Known<Source> = { id: true, kind: true, root: true, path: true, name: true, heading: true, page: true, pageEnd: true, fp: true, at: true, quote: true, anchor: true, byAi: true, check: true };
const MARK: Known<Mark> = { from: true, to: true, is: true, ids: true, sums: true, was: true, said: true, why: true, use: true };

type Raw = Record<string, unknown>;
const str = (v: unknown): v is string => typeof v === "string";
const int = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isInteger(v) && v >= min;
const obj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);
const list = <T>(v: unknown, read: (x: unknown) => T | undefined): T[] => (Array.isArray(v) ? (v as unknown[]).map(read).filter((x): x is T => x !== undefined) : []);

/** A kept anchor read back (undefined = not one). */
export function readAnchor(v: unknown): Anchor | undefined {
  if (!obj(v) || !int(v.from) || !int(v.to) || v.to < v.from || !str(v.text) || !str(v.left) || !str(v.right)) return undefined;
  const heads = Array.isArray(v.heads) && v.heads.every(str) ? v.heads.slice(0, 6) : [];
  return { from: v.from, to: v.to, text: v.text, left: v.left, right: v.right, ...(heads.length ? { heads } : {}), ...(int(v.nth) ? { nth: v.nth } : {}), ...(str(v.sum) && /^[0-9a-f]{8}:\d+$/.test(v.sum) ? { sum: v.sum } : {}) };
}

function readSource(v: unknown): Source | undefined {
  if (!obj(v) || !int(v.id, 1) || !str(v.kind) || !v.kind) return undefined;
  const anchor = readAnchor(v.anchor), text = (k: "root" | "heading" | "fp" | "at") => (str(v[k]) && v[k] ? { [k]: v[k] } : {});
  return {
    id: v.id, kind: v.kind, ...text("root"), path: str(v.path) ? v.path : "", name: str(v.name) ? v.name : "", ...text("heading"),
    ...(int(v.page, 1) ? { page: v.page } : {}), ...(int(v.pageEnd, 1) ? { pageEnd: v.pageEnd } : {}), ...text("fp"), ...text("at"),
    quote: str(v.quote) ? v.quote : "", ...(anchor ? { anchor } : {}), ...(v.byAi === true ? { byAi: true as const } : {}), check: str(v.check) ? v.check : "unable", ...extraOf<Source>(v, SOURCE),
  };
}

function readMark(v: unknown): Mark | undefined {
  if (!obj(v) || !int(v.from) || !int(v.to) || v.to < v.from || !str(v.is) || !v.is) return undefined;
  const ids = list(v.ids, x => (int(x, 1) ? x : undefined)), [sums, said] = [v.sums, v.said].map(l => list(l, x => (str(x) ? x : undefined)));
  const was = obj(v.was) && str(v.was.now) && v.was.now ? { now: v.was.now, ...(str(v.was.round) && v.was.round ? { round: v.was.round } : {}), ...(str(v.was.calc) && v.was.calc ? { calc: v.was.calc } : {}), ...(v.was.note === true ? { note: true as const } : {}) } : undefined;
  const y = obj(v.why) && str(v.why.is) && str(v.why.text) ? v.why : undefined, why: Why | undefined = y && { is: y.is as string, text: y.text as string, ...(Array.isArray(y.right) ? { right: y.right.filter(str) } : {}), ...(str(y.says) ? { says: y.says } : {}), ...(str(y.of) ? { of: y.of } : {}), ...(y.row === true ? { row: true } : {}) };
  return { from: v.from, to: v.to, is: v.is, ...(was ? { was } : {}), ...(why ? { why } : {}), ...(str(v.use) && v.use ? { use: v.use } : {}), ...(ids.length ? { ids } : {}), ...(sums.length ? { sums } : {}), ...(said.length ? { said } : {}), ...extraOf<Mark>(v, MARK) };
}

const readSpan = (v: unknown): [number, number] | undefined => (Array.isArray(v) && int(v[0]) && int(v[1]) && v[0] < v[1] ? [v[0], v[1]] : undefined);
const readPart = (v: unknown): ReadPart | undefined => (obj(v) && str(v.path) && str(v.name) ? { path: v.path, name: v.name, heading: str(v.heading) ? v.heading : "", ...(int(v.fits) ? { fits: v.fits } : {}), ...(int(v.bits, -1) ? { bits: v.bits } : {}) } : undefined);

/** A kept round read back: undefined when it is not one. */
export function readRound(v: unknown): KeptRound | undefined {
  if (!obj(v) || !str(v.request) || !str(v.answer)) return undefined;
  const read = list(v.read, readPart), sources = list(v.sources, readSource), marks = list(v.marks, readMark), stands = list(v.stands, readStand), loose = list(v.loose, readSpan), t = v.think;
  const [along, brought, lines] = [v.along, v.brought, v.lines].map(l => list(l, x => (str(x) && x ? x : undefined)));
  const review = readReview(v.review, readSource);
  const steps = list(v.steps, x => (obj(x) && str(x.kind) ? (x as Step) : undefined)), light = !steps.length || JSON.stringify(steps).length <= EXTRA_MAX;
  return {
    ...(str(v.id) && v.id ? { id: v.id } : {}), request: v.request, answer: v.answer, taken: v.taken === true, ...(typeof v.takenAt === "number" ? { takenAt: v.takenAt } : {}), ...(v.asked === true ? { asked: true } : {}), ...(str(v.lacks) && v.lacks ? { lacks: v.lacks } : {}), ...(str(v.quote) && v.quote ? { quote: v.quote } : {}),
    ...(read.length ? { read } : {}), ...(sources.length ? { sources } : {}), ...(marks.length ? { marks } : {}), ...(stands.length ? { stands } : {}), ...(loose.length ? { loose } : {}),
    ...(obj(t) && str(t.chosen) && str(t.used) ? { think: { chosen: t.chosen, used: t.used } } : {}), ...(v.partly === true ? { partly: true } : {}),
    ...(v.pin === true ? { pin: true } : {}), ...(typeof v.pinAt === "number" ? { pinAt: v.pinAt } : {}), ...(along.length ? { along } : {}), ...(brought.length ? { brought } : {}), ...(lines.length ? { lines } : {}), ...(int(v.rules, 1) ? { rules: v.rules } : {}), ...(str(v.put) && v.put ? { put: v.put } : {}), ...(str(v.saw) && v.saw ? { saw: v.saw } : {}), ...(review ? { review } : {}),
    ...(steps.length && light ? { steps } : {}), ...extraOf<KeptRound>(v, ROUND),
  };
}

/** A round as it goes into a file. */
export const roundOut = ({ marks, review, ...r }: KeptRound) => withExtra({ ...r, ...(r.sources ? { sources: r.sources.map(withExtra) } : {}), ...(marks?.length ? { marks: marks.map(withExtra) } : {}),
  ...(review ? { review: { ...review, items: review.items.map(i => (i.src ? { ...i, src: withExtra(i.src), ...(i.other ? { other: withExtra(i.other) } : {}) } : i)) } } : {}) });
