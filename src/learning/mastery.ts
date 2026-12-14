// How well you know each piece of syntax, Duolingo-style. Typing it yourself counts most (you knew it without
// help); taking the gray text counts a little. Known well → its explanation goes quiet. A suggestion you keep
// seeing and almost never take → it goes quiet too ("say something only when it helps"). Pure data, no UI.

import { Suggestion, baseSure } from "../core";

/** Syntax kinds found in a finished line of Markdown (what you wrote, whatever helped). */
export function kindsIn(line: string): string[] {
  const out: string[] = [];
  const t = line.trimStart();
  if (/^#{1,6} \S/.test(t)) out.push("heading");
  if (/^[-*+] \[[ xX]\] /.test(t)) out.push("todo");
  else if (/^[-*+] \S/.test(t)) out.push("ul");
  if (/^\d+\. \S/.test(t)) out.push("ol");
  if (/^> \[!\w+\]/.test(t)) out.push("callout");
  else if (/^> /.test(t)) out.push("quote");
  if (/^\|.*\|\s*$/.test(t)) out.push("table");
  if (/\*\*[^*\s][^*]*\*\*/.test(t)) out.push("bold");
  if (/==[^=\s][^=]*==/.test(t)) out.push("highlight");
  if (/\[\[[^\]]+\]\]/.test(t)) out.push("link");
  if (/\$[^$\s][^$]*\$/.test(t)) out.push("formula");
  if (/\\frac\{/.test(t)) out.push("fraction");
  return out;
}

const SELF = "self:", SEEN = "seen:";
export const KNOWN = 10;           // typed it yourself this many times: you know it
const QUIET_SEEN = 25, QUIET_RATE = 0.04;

/** You finished a line: count what you typed yourself (not the kinds the gray text just put in). */
export function noteTyped(learned: Record<string, number>, line: string, fromGhost: string[] = []) {
  for (const k of kindsIn(line)) if (!fromGhost.includes(k)) learned[SELF + k] = (learned[SELF + k] ?? 0) + 1;
}

/** 0 = new, 1 = learning (typed it yourself a few times), 2 = known. */
export function level(learned: Record<string, number>, kind: string): 0 | 1 | 2 {
  const n = learned[SELF + kind] ?? 0;
  return n >= KNOWN ? 2 : n >= 3 ? 1 : 0;
}

/** A suggestion was on screen (counted once per place). */
export function noteSeen(learned: Record<string, number>, id: string) { learned[SEEN + id] = (learned[SEEN + id] ?? 0) + 1; }

/** Seen many times, almost never taken: keep quiet about it. AI answers and practice steps are never silenced here. */
export function quietRule(learned: Record<string, number>, id: string): boolean {
  if (/^(ai|sel:ai|check:|ask|remembered)/.test(id)) return false;
  const seen = learned[SEEN + id] ?? 0;
  return seen >= QUIET_SEEN && (learned[id] ?? 0) / seen < QUIET_RATE;
}

/**
 * How sure a suggestion is now (0–100): its starting value (core/confidence.ts) moved by up to 10 either way by how
 * often you take it once it has been on screen 8 times. "You took this before" answers stay where they are.
 */
export function sureNow(s: Suggestion, learned: Record<string, number>): number {
  const base = baseSure(s);
  const seen = learned[SEEN + s.id] ?? 0;
  if (seen < 8 || s.id.startsWith("remembered")) return base;
  const rate = Math.min(1, (learned[s.id] ?? 0) / seen);
  return Math.max(0, Math.min(100, base + Math.round((rate - 0.5) * 20)));
}

/** Syntax kind a suggestion teaches (from its id or what it puts in), for hiding explanations you no longer need. */
export function kindOf(id: string, insert: string): string | null {
  const m = /^(?:intent:|format:|sel:)?(heading|todo|ul|ol|callout|quote|table|bold|highlight|link|formula|fraction)$/.exec(id);
  if (m) return m[1];
  const k = kindsIn(insert.replace(/§/g, "x"));
  return k.length === 1 ? k[0] : null;
}
