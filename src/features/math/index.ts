// Formulas: LaTeX commands, Chinese/English words → symbols, next-step boxes, ^{} / fractions / growing brackets.
// edit.ts holds the pure helpers behind Tab-out, pair delete and bracket colors (used by src/editor/math-assist.ts).
import type { Feature } from "../../core";
import { mathEn } from "./en";
import { mathRules } from "./rules";

export const math: Feature = {
  id: "math",
  name: "Formulas",
  zones: ["math"],
  rules: ({ pos, textBefore, lineBefore, lineAfter, ctx }) => mathRules(pos, textBefore.slice(ctx.start), ctx.mode, lineBefore, lineAfter),
  en: mathEn,
};
