// What one kept discussion looks like on this device, and how it is read back, upgraded and exported. Version 2
// (0.5.3, design baseline 1.0 stage 3): every discussion, ";;" and ";;;", with a stable name, what was asked and what
// came back, which answers went in, when, and where in its note it was asked (the text around that place, never the
// note itself). An export is the same records in one file, so it can be read back as it was. No Obsidian here.
// A note's file also holds what AI wrote into that note (adopt-format.ts), so a backup or a move takes both along.
// What a newer version keeps in a record and this one does not know is carried along (extra.ts), at every level.
import { type KeptAdopt, adoptOut, readAdopt } from "./adopt-format";
import { type Extra, type Known, extraOf, withExtra } from "./extra";
import { type KeptRound, readRound, roundOut } from "./round-format";
import { withIds } from "./round-id";
export type { KeptAdopt } from "./adopt-format";
export type { KeptRound } from "./round-format";

/**
 * Where in its note a discussion was asked, as last seen: an offset and the text right around it (up to PLACE_TEXT
 * characters each side; shorter only at the start or end of the note), the selected text it was about, and the
 * headings it stood under. Enough to find the place again after edits; never the whole note.
 */
export interface KeptPlace { at: number; left: string; right: string; quote?: string; heads?: string[]; /** The note's fingerprint then (anchor/find.ts noteSum): unchanged = `at` is right as it is. */ sum?: string }

/** How many characters on each side of a place are kept. */
export const PLACE_TEXT = 64;

/** One discussion as it is kept. */
export interface KeptTalk {
  /** Its own name, the same after a restart (talk numbers are not). */
  readonly key: string;
  /** "deep" = ;;; (talk with me), "quick" = ;; (write for me). Version 1 kept deep ones only. */
  mode: "deep" | "quick";
  /** The note it is in now. */
  note: string;
  /** Every path its note had (renames add one): all of them must be allowed for it to be kept. */
  paths: string[];
  /** Its request as typed (";;;…"). For an old request line it is also how the place is found again. */
  source: string;
  /** Asked from the request box (0.5.3): its request was never in the note, the place is found by `place`. */
  boxed?: boolean;
  /** Where it was asked (left out = not known: an old record, or never seen in an editor). */
  place?: KeptPlace;
  rounds: KeptRound[];
  /** What AI read in its pictures (the pictures themselves are never kept). */
  seen: string;
  /** The round chosen to put into the note (left out = the newest answer). */
  pick?: number;
  /** What was kept with the keyboard in its answers: [round, kept items] (left out = nothing). */
  picks?: [number, number[]][];
  /** An answer came back and has not been opened since. */
  unread?: boolean;
  /**
   * Its place in the note could not be found for sure (the text around it was deleted or changed, or its note was
   * deleted): the discussion is kept, never put somewhere by guessing, and is tried again when its note is opened.
   */
  lost?: boolean;
  /** With lost: several places could be it (spec v0.9 T3 「位置不确定」), you point at the right one. */
  unsure?: boolean;
  /** The name you gave it (its tab shows it; none = its first question). */
  title?: string;
  /** When you last named it, or took the name away (last-wins.ts). */
  titleAt?: number;
  /** When it began, and when something last happened in it (ms). */
  readonly startedAt: number;
  usedAt: number;
  /** What a newer version keeps here and this one does not know. */
  extra?: Extra;
}
const TALK: Known<KeptTalk> = { key: true, mode: true, note: true, paths: true, source: true, boxed: true, place: true, rounds: true, seen: true, pick: true, picks: true, unread: true, lost: true, unsure: true, title: true, titleAt: true, startedAt: true, usedAt: true };

/**
 * The format of the files (one per note, see FILE_PREFIX) and of an export. A new part that may be missing needs no
 * new version: older ones carry it along. A new version is for a change that an older one must not write over: it
 * then leaves the file alone.
 */
export const HISTORY_VERSION = 2;
/** What an export says it is. */
export const EXPORT_KIND = "tex-lantern-discussions";

const str = (v: unknown): v is string => typeof v === "string";
const int = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isInteger(v) && v >= min;

function readPlace(v: unknown): KeptPlace | undefined {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || !int(o.at) || !str(o.left) || !str(o.right)) return undefined;
  const heads = Array.isArray(o.heads) && o.heads.every(str) ? (o.heads).slice(0, 6) : [];
  return { at: o.at, left: o.left.slice(-PLACE_TEXT), right: o.right.slice(0, PLACE_TEXT), ...(str(o.quote) && o.quote ? { quote: o.quote } : {}), ...(heads.length ? { heads } : {}), ...(str(o.sum) && /^[0-9a-f]{8}:\d+$/.test(o.sum) ? { sum: o.sum } : {}) };
}

/**
 * A kept discussion read back (from a file of either version, or an export): undefined when anything in it does not
 * look right. A version 1 record was always a deep one asked on a request line.
 */
export function readTalk(v: unknown): KeptTalk | undefined {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || !str(o.key) || !o.key || !str(o.note) || !str(o.source) || !str(o.seen)) return undefined;
  if (!Array.isArray(o.paths) || !o.paths.every(str) || !Array.isArray(o.rounds)) return undefined;
  if (typeof o.startedAt !== "number" || typeof o.usedAt !== "number") return undefined;
  const read: KeptRound[] = [];
  for (const v of o.rounds as unknown[]) { const r = readRound(v); if (!r) return undefined; read.push(r); }
  if (!read.length) return undefined;
  const rounds = withIds(read);
  const picks = Array.isArray(o.picks) ? (o.picks as unknown[]).filter((x): x is [number, number[]] => Array.isArray(x) && int(x[0]) && (x[0]) < rounds.length && Array.isArray(x[1]) && (x[1] as unknown[]).every(i => int(i))) : [];
  const pick = int(o.pick) && o.pick < rounds.length ? o.pick : undefined;
  const place = readPlace(o.place);
  return {
    key: o.key, mode: o.mode === "quick" ? "quick" : "deep", note: o.note, paths: [...new Set([...o.paths, o.note])], source: o.source,
    ...(o.boxed === true ? { boxed: true } : {}), ...(place ? { place } : {}),
    rounds, seen: o.seen, ...(pick !== undefined ? { pick } : {}), ...(picks.length ? { picks } : {}), ...(o.unread === true ? { unread: true } : {}), ...(o.lost === true ? { lost: true } : {}), ...(o.lost === true && o.unsure === true ? { unsure: true } : {}),
    ...(str(o.title) && o.title.trim() ? { title: o.title.trim().slice(0, 200) } : {}), ...(typeof o.titleAt === "number" ? { titleAt: o.titleAt } : {}),
    startedAt: o.startedAt, usedAt: o.usedAt, ...extraOf<KeptTalk>(o, TALK),
  };
}
const talkOut = (t: KeptTalk) => withExtra({ ...t, rounds: t.rounds.map(roundOut) });

/**
 * Why a file is not read as it is: "broken" = not a file of these records (half written by a sync, or something else),
 * or some records in it could not be read; "newer" = written by a newer version (read as far as it can be, never
 * written over). Such a file is never removed or replaced unread (services/task-history.ts keeps a copy first).
 */
export type FileTrouble = "broken" | "newer";
/** A deleted discussion (its key) or record of what AI wrote in ("a:" + id), and when: so a synced copy does not bring it back. */
export type GoneMark = [string, number];
export const ADOPT_MARK = "a:";

/** The records in a file's text (either version). bad = to be written again (old version, or something left out). */
export interface FileRead { talks: KeptTalk[]; adopts: KeptAdopt[]; gone: GoneMark[]; bad: boolean; trouble?: FileTrouble; /** Parts of the file itself this version does not know. */ extra?: Extra }
const FILE = { version: true, talks: true, adopts: true, gone: true, kind: true, exportedAt: true } as const;
export function readFile(text: string): FileRead {
  let data: { version?: unknown; talks?: unknown; adopts?: unknown; gone?: unknown; kind?: unknown };
  const none = (trouble: FileTrouble) => ({ talks: [], adopts: [], gone: [], bad: true, trouble });
  try { data = JSON.parse(text) as typeof data; } catch { return none("broken"); }
  if (!data || typeof data !== "object" || !int(data.version, 1) || !Array.isArray(data.talks)) return none("broken");
  const newer = data.version > HISTORY_VERSION;
  const talks: KeptTalk[] = [], adopts: KeptAdopt[] = [];
  let lost = false;
  for (const v of data.talks) { const t = readTalk(v); if (t) talks.push(t); else lost = true; }
  // what AI wrote into the note (T5): kept next to its discussions, read the same way
  if (Array.isArray(data.adopts)) for (const v of data.adopts) { const a = readAdopt(v); if (a) adopts.push(a); else lost = true; }
  // a record of before rounds had ids: which one it means is known from the discussion as this file has it
  for (const a of adopts) if (a.talk && a.round !== undefined && !a.roundId) { const id = talks.find(t => t.key === a.talk)?.rounds[a.round]?.id; if (id) a.roundId = id; }
  const gone = Array.isArray(data.gone) ? (data.gone as unknown[]).filter((g): g is GoneMark => Array.isArray(g) && str(g[0]) && int(g[1])) : [];
  const trouble: FileTrouble | undefined = newer ? "newer" : lost ? "broken" : undefined;
  return { talks, adopts, gone, bad: lost || data.version !== HISTORY_VERSION, ...(trouble ? { trouble } : {}), ...extraOf<Record<keyof typeof FILE, unknown>>(data, FILE) };
}

/** A file's text for these records ("" = none: the file can go). extra = what a newer version keeps in the file besides them. */
export const fileText = (talks: readonly KeptTalk[], adopts: readonly KeptAdopt[] = [], gone: readonly GoneMark[] = [], extra?: Extra): string =>
  (talks.length || adopts.length || gone.length || extra ? JSON.stringify({ ...extra, version: HISTORY_VERSION, talks: talks.map(talkOut), ...(adopts.length ? { adopts: adopts.map(adoptOut) } : {}), ...(gone.length ? { gone } : {}) }) : "");

/** The files of the kept discussions: one per note, named after its path (FNV-1a), so a change rewrites one file. */
export const FILE_PREFIX = "n-";
export function fileOf(note: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < note.length; i++) { h ^= note.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${FILE_PREFIX}${h.toString(16).padStart(8, "0")}.json`;
}

/** An export: every record as it is kept, in one file that reads back as it was. */
export const exportText = (talks: readonly KeptTalk[], now: number, adopts: readonly KeptAdopt[] = []): string =>
  JSON.stringify({ kind: EXPORT_KIND, version: HISTORY_VERSION, exportedAt: now, talks: talks.map(talkOut), ...(adopts.length ? { adopts: adopts.map(adoptOut) } : {}) }, null, 1);

/** An export read back: the records in it (null = not an export of TeX Lantern discussions). */
export function readExport(text: string): KeptTalk[] | null {
  let data: { kind?: unknown };
  try { data = JSON.parse(text) as typeof data; } catch { return null; }
  if (!data || data.kind !== EXPORT_KIND) return null;
  return readFile(text).talks;
}
/** What AI wrote in, in an export (none in an older one). */
export function readExportAdopts(text: string): KeptAdopt[] {
  let data: { kind?: unknown };
  try { data = JSON.parse(text) as typeof data; } catch { return []; }
  return data?.kind === EXPORT_KIND ? readFile(text).adopts : [];
}
