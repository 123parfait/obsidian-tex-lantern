// Fix a formula right after its closing $: full-width symbols, ^10 → ^{10}, missing } or \\right.
import type { Feature } from "../../core";
import { currency, fixJustClosed } from "./fix";
export { fixTex } from "./fix";
export { lineProblem, noteProblems } from "./line-check";
export type { LineFix } from "./line-check";

export const fix: Feature = {
  id: "fix", order: 10,
  name: "Fix formulas",
  zones: ["text"],
  rules: ({ ctx, lineBefore, pos }) => ctx.mode !== "none" ? null : lineBefore.endsWith("$") ? fixJustClosed(lineBefore, pos) : currency(lineBefore, pos),
  en: s => s.id === "fix-formula" ? "This formula has a small mistake — Tab fixes it" : s.id === "quick-dollar" ? "¥ becomes $: a formula" : null,
};
