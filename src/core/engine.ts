// The candidate pipeline: ask each feature in turn; the first one with something to say wins.
import { MathCtx, isQuiet, mathContext } from "./context";
import { activeFeatures } from "./feature";
import { MAX_ITEMS, Suggestion } from "./types";

const DEFAULT_ZONES = ["text", "math"];

/** All candidates for the cursor position, best first (empty = nothing to suggest). */
export function suggest(textBefore: string, lineBefore: string, lineAfter: string, nextLine: string | null = null,
  ctx: MathCtx = mathContext(textBefore)): Suggestion[] {
  if (isQuiet(ctx)) return [];
  const input = { textBefore, lineBefore, lineAfter, nextLine, pos: textBefore.length, ctx, inMath: ctx.mode !== "none" };
  for (const f of activeFeatures()) {
    if (!f.rules || !(f.zones ?? DEFAULT_ZONES).includes(ctx.zone)) continue;
    let r: Suggestion | Suggestion[] | null;
    try { r = f.rules(input); } catch (e) { console.error("TeX Lantern feature " + f.id, e); continue; }
    const list = r === null ? [] : Array.isArray(r) ? r : [r];
    if (!list.length) continue;
    for (const s of list) s.math = ctx.mode !== "none";
    return list.slice(0, MAX_ITEMS);
  }
  return [];
}

/** English hint for a suggestion (asked of every feature), or null to keep the original. */
export function enHint(s: Suggestion): string | null {
  for (const f of activeFeatures()) {
    const r = f.en?.(s);
    if (r != null) return r;
  }
  return null;
}
