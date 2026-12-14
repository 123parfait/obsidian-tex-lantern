// Input-method style learning: the more you type, the more the first suggestion is the one you want.
// Everything stays in the plugin's data.json, on this device; every table is capped and old habits fade.
//
// What is remembered:
//   picks   after typing X you chose suggestion Y                    → Y first after X
//   scenes  in this folder you choose Y                              → Y first in this folder
//   seq     after Y you usually take Z next                          → Z first right after Y
//   edits   you took a suggestion and then changed it to your way    → next time it comes your way
//   skips / muted  Esc on a hint, hints you never want
//   words   your own word for a structure ("grid" → table), learned from AI
//   answers AI formulas you took, offered again for similar words without asking AI (ai-memory.ts)
//   mine / short  your formulas after your own words, and shortcuts you taught (own-words.ts)
// With "Learn from my choices" off nothing new is written here; what is already here is still used.
import { Suggestion, habitId } from "../core";
import type { Remembered } from "./ai-memory";
import { OwnFormula, learnOwn } from "./own-words";

export interface HabitData {
  picks: Record<string, Record<string, number>>;  // what you typed → suggestion id → times chosen
  last: Record<string, number>;                     // suggestion id → last time chosen (ms)
  skips: Record<string, number>;                    // suggestion id → times dismissed with Esc
  muted: string[];                                  // ids never to show again
  words: Record<string, string>;                    // your own words for a structure ("grid" → table)
  scenes: Record<string, Record<string, number>>;   // folder → suggestion id → times chosen there
  seq: Record<string, Record<string, number>>;      // suggestion id → id taken right after it → times
  edits: Record<string, string>;                    // accepted text → how you changed it right after
  answers: Remembered[];                            // AI answers you took, reused locally for similar requests (ai-memory.ts)
  mine: OwnFormula[];                               // formulas you write after your own words (own-words.ts)
  short: Record<string, string>;                    // shortcuts you taught: "sxgl" → "三相功率"
}

export const emptyHabits = (): HabitData => ({ picks: {}, last: {}, skips: {}, muted: [], words: {}, scenes: {}, seq: {}, edits: {}, answers: [], mine: [], short: {} });

const MAX_KEYS = 600;
const MAX_SCENES = 60;
const MAX_SEQ = 400;
const MAX_EDITS = 200;
/** Caps for what can only grow (your own words, Esc counts, muted hints, last-used times): oldest / weakest go first. */
const MAX_WORDS = 300;
const MAX_SKIPS = 500;
const MAX_MUTED = 300;
const MAX_LAST = 1500;
const DAY = 86_400_000;
/** A habit not used for this long counts half as much (and keeps halving). */
const HALF_LIFE = 45 * DAY;
/** "Next item" only counts when it really follows: within this time. */
const SEQ_WINDOW = 90_000;

/** The last typed token, which is what decides between candidates (e.g. "\s", "1.", "大于"). */
export function contextKey(lineBefore: string): string {
  // Just typed $ / $$: the words before it decide ("欧姆定律 $" → "欧姆定律$"), not an empty key shared by every formula
  const dollar = /\s*\$+\s*$/.exec(lineBefore);
  if (dollar && dollar.index > 0) return contextKey(lineBefore.slice(0, dollar.index)) + "$";
  const cjk = lineBefore.match(/[一-龥]{1,8}$/);
  if (cjk) return cjk[0];
  return (lineBefore.match(/[^\s${}()=+*,]{1,16}$/)?.[0] ?? "").toLowerCase();
}

/** Keep a table under its cap by dropping the entries added first. */
function cap<T>(table: Record<string, T>, max: number) {
  const keys = Object.keys(table);
  for (let i = 0; i < keys.length - max; i++) delete table[keys[i]];
}

/** Keep the max entries with the biggest numbers (counts, or times: the most recent). */
export function keepTop(table: Record<string, number>, max: number) {
  const keys = Object.keys(table);
  if (keys.length <= max) return;
  keys.sort((a, b) => table[a] - table[b]);
  for (const k of keys.slice(0, keys.length - max)) delete table[k];
}

/** Is "after" a small personal change of "before" (not a different formula altogether)? */
export function isOwnVersion(before: string, after: string): boolean {
  if (!before || !after || before === after || after.length > 200) return false;
  // keep what both share at the start and the end; the changed middle must be small next to the whole
  let a = 0;
  while (a < before.length && a < after.length && before[a] === after[a]) a++;
  let b = 0;
  while (b < before.length - a && b < after.length - a && before[before.length - 1 - b] === after[after.length - 1 - b]) b++;
  const changed = Math.max(before.length - a - b, after.length - a - b);
  return changed <= Math.max(12, before.length * 0.6);
}

export class Habits {
  /** The suggestion taken last (in memory only), for "what comes next". */
  private lastPick: { id: string; at: number } | null = null;

  /** learnOn: the "Learn from my choices" setting (off = nothing new is remembered). */
  constructor(public d: HabitData, private learnOn: () => boolean = () => true) {
    // data from older versions lacks the newer tables
    d.scenes ??= {}; d.seq ??= {}; d.edits ??= {};
    if (!d.short || typeof d.short !== "object" || Array.isArray(d.short)) d.short = {};
    if (!Array.isArray(d.answers)) d.answers = [];
    if (!Array.isArray(d.mine)) d.mine = [];
    d.mine = d.mine.filter(e => e && typeof e.name === "string" && typeof e.tex === "string" && Array.isArray(e.lines));
  }

  get learning() { return this.learnOn(); }

  /** A line you just finished: formulas you wrote after your own words (own-words.ts). True when something changed. */
  learnLine(line: string, now = Date.now()): boolean {
    return this.learnOn() && learnOwn(this.d.mine, line, now);
  }

  isMuted(id: string) { return this.d.muted.includes(id); }

  /** How much a habit still counts, from when the suggestion was last chosen (1 = today, ½ after 45 days…). */
  weight(id: string, now = Date.now()): number {
    const last = this.d.last[id];
    return last ? Math.pow(0.5, Math.max(0, now - last) / HALF_LIFE) : 1;
  }

  /**
   * Best first: chosen after this same input > chosen in this folder > usually comes next > chosen anywhere >
   * chosen recently; Esc lowers it; everything fades when unused. Stable otherwise.
   */
  rank(items: Suggestion[], key: string, accepted: Record<string, number>, written?: Map<string, number>, scene = "", now = Date.now()): Suggestion[] {
    const here = this.d.picks[key] ?? {};
    const inScene = scene ? this.d.scenes[scene] ?? {} : {};
    const next = this.lastPick && now - this.lastPick.at < SEQ_WINDOW ? this.d.seq[this.lastPick.id] ?? {} : {};
    const score = (s: Suggestion) => {
      const id = habitId(s); // the candidate itself where the rule offers several (which formula you take)
      const w = this.weight(id, now);
      const last = this.d.last[id] ?? 0;
      const recent = last ? Math.max(0, 1 - (now - last) / (7 * DAY)) : 0; // a little extra for this week
      // commands you already write in your notes count too, even if never accepted with Tab
      const used = written && s.id.startsWith("cmd:") ? Math.min(4, Math.log2(1 + (written.get(s.id.slice(4)) ?? 0))) : 0;
      return used + w * (3 * (here[id] ?? 0) + 1.5 * Math.min(6, inScene[id] ?? 0) + 2 * Math.min(5, next[id] ?? 0) + Math.min(10, accepted[s.id] ?? 0) * 0.5)
        + 2 * recent - 0.7 * (this.d.skips[id] ?? 0);
    };
    return items
      .filter(s => !this.isMuted(habitId(s)))
      .map((s, i) => ({ s, i, v: score(s) }))
      .sort((a, b) => b.v - a.v || a.i - b.i)
      .map(x => x.s);
  }

  /**
   * How much your own choices move a suggestion past others that are about as sure (−15…+15, added to its
   * sureness): chosen after this same input (like an input method's word memory), chosen in this folder, usually
   * taken right after the last one; Esc lowers it. Only these: how often a kind is taken overall only breaks ties.
   */
  boost(s: Suggestion, key: string, scene = "", now = Date.now()): number {
    const id = habitId(s), w = this.weight(id, now);
    const here = this.d.picks[key]?.[id] ?? 0, inScene = scene ? this.d.scenes[scene]?.[id] ?? 0 : 0;
    const next = this.lastPick && now - this.lastPick.at < SEQ_WINDOW ? this.d.seq[this.lastPick.id]?.[id] ?? 0 : 0;
    const v = w * (Math.min(12, 4 * here) + Math.min(4, inScene) + Math.min(4, 2 * next)) - Math.min(12, 3 * (this.d.skips[id] ?? 0));
    return Math.max(-15, Math.min(15, Math.round(v)));
  }

  pick(key: string, id: string, scene = "", now = Date.now()) {
    if (!this.learnOn()) return;
    if (!this.d.picks[key]) { cap(this.d.picks, MAX_KEYS - 1); this.d.picks[key] = {}; }
    this.d.picks[key][id] = (this.d.picks[key][id] ?? 0) + 1;
    if (scene) {
      if (!this.d.scenes[scene]) { cap(this.d.scenes, MAX_SCENES - 1); this.d.scenes[scene] = {}; }
      this.d.scenes[scene][id] = (this.d.scenes[scene][id] ?? 0) + 1;
    }
    if (this.lastPick && this.lastPick.id !== id && now - this.lastPick.at < SEQ_WINDOW) {
      const from = this.lastPick.id;
      if (!this.d.seq[from]) { cap(this.d.seq, MAX_SEQ - 1); this.d.seq[from] = {}; }
      this.d.seq[from][id] = (this.d.seq[from][id] ?? 0) + 1;
    }
    this.lastPick = { id, at: now };
    this.d.last[id] = now;
    if (this.d.skips[id]) this.d.skips[id] = Math.max(0, this.d.skips[id] - 1);
  }

  /** Returns true when this hint has now been dismissed often enough to stop showing it. */
  skip(id: string, muteAfter: number): boolean {
    if (!this.learnOn()) return false;
    this.d.skips[id] = (this.d.skips[id] ?? 0) + 1;
    const everPicked = Object.values(this.d.picks).some(p => (p[id] ?? 0) > 0);
    if (muteAfter > 0 && this.d.skips[id] >= muteAfter && !everPicked && !this.isMuted(id)) {
      this.d.muted.push(id);
      return true;
    }
    return false;
  }

  /** You took `before` and changed it to `after` right away: offer your version next time. */
  learnEdit(before: string, after: string): boolean {
    if (!this.learnOn() || !isOwnVersion(before, after)) return false;
    delete this.d.edits[before];
    cap(this.d.edits, MAX_EDITS - 1);
    this.d.edits[before] = after;
    return true;
  }

  /** Suggestions rewritten to the versions you changed them to before. */
  applyEdits(items: Suggestion[]): Suggestion[] {
    return items.map(s => {
      const plain = s.insert.replace(/§/g, "");
      const mine = plain && this.d.edits[plain];
      if (!mine) return s;
      const caret = s.insert.indexOf("§");
      // keep the cursor at the end if it was at the end, else just after your version
      return { ...s, insert: caret >= 0 && caret < plain.length ? mine + "§" : mine + (caret >= 0 ? "§" : ""), label: s.label, preview: undefined };
    });
  }

  /** Forget habits that have faded to almost nothing (run once at start-up). */
  prune(now = Date.now()) {
    for (const [id, at] of Object.entries(this.d.last)) {
      if (now - at < 6 * HALF_LIFE) continue; // about 9 months unused
      delete this.d.last[id];
      for (const t of [this.d.picks, this.d.scenes, this.d.seq]) for (const m of Object.values(t)) delete m[id];
      delete this.d.seq[id];
    }
    for (const t of [this.d.picks, this.d.scenes, this.d.seq]) for (const [k, m] of Object.entries(t)) if (!Object.keys(m).length) delete t[k];
    // Nothing grows without end: tags and property names from your notes make new ids, so keep the strongest
    cap(this.d.words, MAX_WORDS); // oldest words first
    keepTop(this.d.skips, MAX_SKIPS);
    keepTop(this.d.last, MAX_LAST); // least recently used first
    if (this.d.muted.length > MAX_MUTED) this.d.muted.splice(0, this.d.muted.length - MAX_MUTED);
  }
}
