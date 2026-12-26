// The candidate pipeline: every feature that works here is asked, and all their candidates compete in one list,
// surest first (core/confidence.ts), so the order features are asked in never decides what shows.
import { bySure } from "./confidence";
import { MathCtx, isQuiet, mathContext } from "./context";
import { activeFeatures, safeFeatureCall } from "./feature";
import { MAX_ITEMS, Suggestion } from "./types";

const DEFAULT_ZONES = ["text", "math"];

/** All candidates for the cursor position, best first (empty = nothing to suggest). */
export function suggest(textBefore: string, lineBefore: string, lineAfter: string, nextLine: string | null = null,
  ctx: MathCtx = mathContext(textBefore), offset = 0): Suggestion[] {
  if (isQuiet(ctx)) return [];
  const input = { textBefore, offset, lineBefore, lineAfter, nextLine, pos: offset + textBefore.length, ctx, inMath: ctx.mode !== "none" };
  let out: Suggestion[] = [];
  for (const f of activeFeatures()) {
    if (!f.rules || !(f.zones ?? DEFAULT_ZONES).includes(ctx.zone)) continue;
    const rules = f.rules;
    const r = safeFeatureCall<Suggestion | Suggestion[] | null>(f, "rules", () => rules(input), null);
    const list = r === null ? [] : Array.isArray(r) ? r : [r];
    for (const s of list) s.math = ctx.mode !== "none";
    out = out.concat(list);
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
