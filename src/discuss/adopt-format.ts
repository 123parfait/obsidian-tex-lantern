// What AI wrote into a note, as kept on this device (spec v0.9 T5 「AI 痕迹」, the 采纳记录): which discussion and
// round it came from (or which rewrite), what was asked, and where the text stands now, as anchors (core/anchor.ts).
// One answer can go to several places: each is its own record. A record lives with the note it went into, in that
// note's file (history-format.ts), and names its discussion only by key: where a discussion was used is found from
// these records, never kept twice. The text before a rewrite is kept only when you turned that on. No Obsidian here.
import type { Anchor } from "../core/anchor";
import { type Extra, type Known, extraOf, withExtra } from "./extra";
import { readAnchor } from "./round-format";

export interface AdoptStep { at: number; kind: "insert" | "rewrite"; request: string; did?: string }
export interface KeptAdopt {
  id: string;
  note: string;
  /** AI 插入 (an answer put in) or AI 改写 (changes taken in a review). */
  kind: "insert" | "rewrite";
  /** The discussion it came from (its key), and the round. */
  talk?: string;
  round?: number;
  /** That round's id: its place may move when copies of two devices are put together. */
  roundId?: string;
  /** That discussion was deleted (its card says 「原讨论已删除」). */
  talkGone?: boolean;
  /** What was asked. */
  request: string;
  /** Where the words AI wrote stand now: one part, or several once you changed words in between. */
  parts: Anchor[];
  /** The text it replaced (a rewrite only, and only with 「保存改写前的原文」 on). */
  before?: string;
  /** A table or a drawing: what AI changed in it, in a few words, and the steps before (the words they wrote may be gone). */
  did?: string;
  past?: AdoptStep[];
  /** When you said it was checked (已核对). */
  checked?: number;
  /** When you last said so, or took it back (last-wins.ts). */
  checkAt?: number;
  /** When it went in. */
  at: number;
  /** What a newer version keeps here and this one does not know. */
  extra?: Extra;
}
const ADOPT: Known<KeptAdopt> = { id: true, note: true, kind: true, talk: true, round: true, roundId: true, talkGone: true, request: true, parts: true, before: true, checked: true, checkAt: true, at: true, did: true, past: true };

const str = (v: unknown): v is string => typeof v === "string";
const int = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isInteger(v) && v >= min;
const REQUEST = 300, DID = 160;
/** The steps kept for one thing. */
export const STEPS = 20;
function readStep(v: unknown): AdoptStep[] {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || typeof o.at !== "number" || !str(o.request)) return [];
  return [{ at: o.at, kind: o.kind === "rewrite" ? "rewrite" : "insert", request: o.request.slice(0, REQUEST), ...(str(o.did) && o.did ? { did: o.did.slice(0, DID) } : {}) }];
}

/** A kept record read back: undefined when anything in it does not look right. */
export function readAdopt(v: unknown): KeptAdopt | undefined {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || !str(o.id) || !o.id || !str(o.note) || !o.note || !str(o.request) || typeof o.at !== "number" || !Array.isArray(o.parts)) return undefined;
  const parts = (o.parts as unknown[]).map(readAnchor);
  if (!parts.length || parts.some(p => !p)) return undefined;
  const past = (Array.isArray(o.past) ? o.past as unknown[] : []).flatMap(readStep).slice(-STEPS);
  return {
    id: o.id, note: o.note, kind: o.kind === "rewrite" ? "rewrite" : "insert", request: o.request.slice(0, REQUEST), parts: parts as Anchor[], at: o.at,
    ...(str(o.talk) && o.talk ? { talk: o.talk } : {}), ...(int(o.round) ? { round: o.round } : {}), ...(str(o.roundId) && o.roundId ? { roundId: o.roundId } : {}), ...(o.talkGone === true ? { talkGone: true } : {}),
    ...(str(o.before) ? { before: o.before } : {}), ...(typeof o.checked === "number" ? { checked: o.checked } : {}), ...(typeof o.checkAt === "number" ? { checkAt: o.checkAt } : {}),
    ...(str(o.did) && o.did ? { did: o.did.slice(0, DID) } : {}), ...(past.length ? { past } : {}), ...extraOf<KeptAdopt>(o, ADOPT),
  };
}
/** The record as it goes into a file. */
export const adoptOut = (a: KeptAdopt) => withExtra(a);

/** A new record's name. */
export const adoptId = (now: number) => `a${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
