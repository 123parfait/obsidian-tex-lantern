// The candidate pipeline: ask each feature in turn. The first one with something to say gives the list; a later one
// only adds what it is surer of than that list's best (core/confidence.ts), so asking order alone never hides it.
import { baseSure, bySure } from "./confidence";
import { MathCtx, isQuiet, mathContext } from "./context";
import { activeFeatures, safeFeatureCall } from "./feature";
import { MAX_ITEMS, Suggestion } from "./types";

const DEFAULT_ZONES = ["text", "math"];

/** All candidates for the cursor position, best first (empty = nothing to suggest). */
export function suggest(textBefore: string, lineBefore: string, lineAfter: string, nextLine: string | null = null,
  ctx: MathCtx = mathContext(textBefore)): Suggestion[] {
  if (isQuiet(ctx)) return [];
  const input = { textBefore, lineBefore, lineAfter, nextLine, pos: textBefore.length, ctx, inMath: ctx.mode !== "none" };
  let out: Suggestion[] = [], best = -1;
  for (const f of activeFeatures()) {
    if (!f.rules || !(f.zones ?? DEFAULT_ZONES).includes(ctx.zone)) continue;
    const rules = f.rules;
    const r = safeFeatureCall<Suggestion | Suggestion[] | null>(f, "rules", () => rules(input), null);
    const list = r === null ? [] : Array.isArray(r) ? r : [r];
    const take = out.length ? list.filter(s => baseSure(s) > best) : list;
    if (!take.length) continue;
    for (const s of take) s.math = ctx.mode !== "none";
    if (!out.length) best = Math.max(...take.map(baseSure));
    out = out.concat(take);
  }
  return bySure(out).slice(0, MAX_ITEMS);
}

/** English hint for a suggestion (asked of every feature), or null to keep the original. */
export function enHint(s: Suggestion): string | null {
  for (const f of activeFeatures()) {
    const en = f.en;
    const r = en ? safeFeatureCall<string | null>(f, "en", () => en(s), null) : null;
    if (r != null) return r;
  }
  return null;
}
