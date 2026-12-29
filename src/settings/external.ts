// The settings file changed outside this window: another device wrote it (a sync service) or another Obsidian
// window did. Obsidian calls onExternalSettingsChange then. Before (code review 12-22) the copy in memory overwrote
// the file at the next save, so a setting changed on the laptop came back on the desktop, and the habits learned
// on one of them were lost.
// Rule: the file's settings win, because someone just changed them there. A setting changed here and not in the file
// yet is kept instead: "changed here" means it differs from the file as this window last read or wrote it, so a save
// that waits for something else (a habit was counted) holds back nothing from the other device. The habits of both are
// merged, so what either device learned is kept. A file that holds no settings (empty, half written, not readable)
// changes nothing here: read as defaults it would turn AI on again in folders where the user switched it off.
// No Obsidian here.
import type { HabitData } from "../learning/habits";
import { type CoachSettings, migrateSettings } from "./settings";
import { DEVICE_KEYS, forDevice } from "./device";

type Counts = Record<string, number>;
/** The table's own entry: a learned word can be "constructor", which every object also inherits. */
const own = <T>(o: Record<string, T>, k: string): T | undefined => Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
const maxOf = (a: Counts, b: Counts): Counts => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(own(out, k) ?? 0, v);
  return out;
};
/** Tables of counts: the larger count of the two. Both started from the same file, so adding them would count twice. */
const maxOfTables = (a: Record<string, Counts>, b: Record<string, Counts>) => {
  const out: Record<string, Counts> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = maxOf(own(out, k) ?? {}, v);
  return out;
};
/** Lists: every entry of both, once (the same key = the newer one). */
function both<T>(a: T[], b: T[], key: (x: T) => string, at: (x: T) => number): T[] {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) { const k = key(x), had = m.get(k); if (!had || at(x) > at(had)) m.set(k, x); }
  return [...m.values()];
}

/** What two devices learned, together: nothing either one learned is lost. `mine` wins where both name a thing. */
export function mergeHabits(theirs: HabitData, mine: HabitData): HabitData {
  return {
    picks: maxOfTables(theirs.picks, mine.picks),
    last: maxOf(theirs.last, mine.last),
    skips: maxOf(theirs.skips, mine.skips),
    muted: [...new Set([...theirs.muted, ...mine.muted])],
    words: { ...theirs.words, ...mine.words },
    scenes: maxOfTables(theirs.scenes, mine.scenes),
    seq: maxOfTables(theirs.seq, mine.seq),
    edits: { ...theirs.edits, ...mine.edits },
    answers: both(theirs.answers, mine.answers, x => `${x.kind}\n${x.intent}${x.on ? "\n" + x.on : ""}`, x => x.at),
    mine: both(theirs.mine, mine.mine, x => `${x.name}\n${x.tex}`, x => x.t),
    short: { ...theirs.short, ...mine.short },
  };
}

/** What the file holds, as text to compare with later: taken each time this window reads or writes it. */
export const snapshot = (s: CoachSettings): string => JSON.stringify(s);

/** next = the settings to use now; seen = the file as just read (snapshot); writeBack = the file lacks something of next. */
export interface FromOutside { next: CoachSettings; seen: string; writeBack: boolean }

type Table = Record<string, unknown>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A settings file as this plugin writes it: every version since the first has written its number. */
const isSettings = (raw: unknown): raw is Table => !!raw && typeof raw === "object" && !Array.isArray(raw) && typeof (raw as Table).version === "number";

/** Where AI is off, changed on both sides: what either one added stays, and only what was taken out here goes. */
function offPlaces(theirs: string[], mine: string[], before: string[]): string[] {
  const added = mine.filter(p => !before.includes(p)), removed = before.filter(p => !mine.includes(p));
  return [...new Set([...theirs, ...added])].filter(p => !removed.includes(p));
}

/**
 * The settings to use after the file changed outside. seen = the file as this window last read or wrote it.
 * null = the file holds no settings: keep everything as it is and write nothing. When the merge adds nothing to the
 * file, writeBack is false, and two devices do not keep writing in turn.
 */
export function settingsFromOutside(mine: CoachSettings, seen: string, raw: unknown, phone: boolean,
  usable: (backend: string) => boolean): FromOutside | null {
  if (!isSettings(raw)) return null;
  const theirs = forDevice(migrateSettings(structuredClone(raw)), phone, usable), before = JSON.parse(seen) as CoachSettings;
  const next = { ...theirs, habits: mergeHabits(theirs.habits, mine.habits) };
  const [to, from, had] = [next, mine, before] as unknown as Table[];
  for (const k of Object.keys(theirs)) {
    if (k === "habits" || k === "version") continue;
    // Not in the file at all (written by a version that does not know it): what is set here stays
    const missing = !(k in raw) && k !== "aiPhone" && !(DEVICE_KEYS as readonly string[]).includes(k);
    if (missing || !same(from[k], had[k])) to[k] = from[k];
  }
  if (Array.isArray(raw.aiOffPaths)) next.aiOffPaths = offPlaces(theirs.aiOffPaths, mine.aiOffPaths, before.aiOffPaths);
  else next.aiOffPaths = mine.aiOffPaths;
  const added = Object.keys(theirs).some(k => !same(to[k], (theirs as unknown as Table)[k]));
  return { next, seen: snapshot(theirs), writeBack: added };
}
