// One round of a discussion as it is kept, and how it is read back (history-format.ts has the discussion around it).
// What a newer version adds is carried along unknown (extra.ts), at each level: the round, its sources, its marks.
import type { Mark, Source } from "../core/source";
import type { Anchor } from "../core/anchor";
import { EXTRA_MAX, type Extra, type Known, extraOf, withExtra } from "./extra";

/** A passage of another note that went along: which note, under which heading (0.5.3's first trials kept only these). */
export interface ReadPart { path: string; name: string; heading: string }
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
  /** AI asked back instead of answering (`answer` is its question). */
  asked?: boolean;
  /** The part of the discussion that was pointed at with this question. */
  quote?: string;
  /** Passages of other notes that went along with it. */
  read?: readonly ReadPart[];
  /** Where the answer comes from, and which part of it rests on what (core/source.ts). */
  sources?: readonly Source[];
  /** None at all = it was never compared (a record of before 0.5.3); an empty list = there was nothing to say. */
  marks?: readonly Mark[];
  /** Where numbers stand that AI gave when nothing went along to compare with. Never a basis for a later answer. */
  loose?: readonly (readonly [number, number])[];
  think?: ThinkUsed;
  /** The note was too long: only the part around the request was sent. */
  partly?: boolean;
  steps?: readonly Step[];
  extra?: Extra;
}

const ROUND: Known<KeptRound> = { id: true, request: true, answer: true, taken: true, asked: true, quote: true, read: true, sources: true, marks: true, loose: true, think: true, partly: true, steps: true };
const SOURCE: Known<Source> = { id: true, kind: true, root: true, path: true, name: true, heading: true, page: true, pageEnd: true, fp: true, at: true, quote: true, anchor: true, byAi: true, check: true };
const MARK: Known<Mark> = { from: true, to: true, is: true, ids: true, sums: true, said: true };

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
  return { from: v.from, to: v.to, is: v.is, ...(ids.length ? { ids } : {}), ...(sums.length ? { sums } : {}), ...(said.length ? { said } : {}), ...extraOf<Mark>(v, MARK) };
}

const readSpan = (v: unknown): [number, number] | undefined => (Array.isArray(v) && int(v[0]) && int(v[1]) && v[0] < v[1] ? [v[0], v[1]] : undefined);
const readPart = (v: unknown): ReadPart | undefined => (obj(v) && str(v.path) && str(v.name) ? { path: v.path, name: v.name, heading: str(v.heading) ? v.heading : "" } : undefined);

/** A kept round read back: undefined when it is not one. */
export function readRound(v: unknown): KeptRound | undefined {
  if (!obj(v) || !str(v.request) || !str(v.answer)) return undefined;
  const read = list(v.read, readPart), sources = list(v.sources, readSource), marks = list(v.marks, readMark), loose = list(v.loose, readSpan), t = v.think;
  const steps = list(v.steps, x => (obj(x) && str(x.kind) ? (x as Step) : undefined)), light = !steps.length || JSON.stringify(steps).length <= EXTRA_MAX;
  return {
    ...(str(v.id) && v.id ? { id: v.id } : {}), request: v.request, answer: v.answer, taken: v.taken === true, ...(v.asked === true ? { asked: true } : {}), ...(str(v.quote) && v.quote ? { quote: v.quote } : {}),
    ...(read.length ? { read } : {}), ...(sources.length ? { sources } : {}), ...(marks.length ? { marks } : {}), ...(loose.length ? { loose } : {}),
    ...(obj(t) && str(t.chosen) && str(t.used) ? { think: { chosen: t.chosen, used: t.used } } : {}), ...(v.partly === true ? { partly: true } : {}),
    ...(steps.length && light ? { steps } : {}), ...extraOf<KeptRound>(v, ROUND),
  };
}

/** A round as it goes into a file. */
export const roundOut = ({ marks, ...r }: KeptRound) => withExtra({ ...r, ...(r.sources ? { sources: r.sources.map(withExtra) } : {}), ...(marks?.length ? { marks: marks.map(withExtra) } : {}) });
