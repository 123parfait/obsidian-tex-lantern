// Typing formulas with fewer detours (0.5.5): gray text only, nothing changes without Tab, all on this computer.
//   a <= b   → a \le b    signs typed as in plain text or code
//   x1       → x_1        a number right after one letter
import type { Feature, Suggestion } from "../../core";

/** Typed → LaTeX. */
const SIGNS: Record<string, [tex: string, shown: string]> = {
  "<=>": ["\\Leftrightarrow", "⇔"], "...": ["\\dots", "…"], "<=": ["\\le", "≤"], ">=": ["\\ge", "≥"], "!=": ["\\ne", "≠"],
  "=>": ["\\Rightarrow", "⇒"], "->": ["\\to", "→"], "+-": ["\\pm", "±"], "~=": ["\\approx", "≈"],
};
/** Words, names and sizes in braces are not math: "\text{x1", "\begin{a->". */
const WORDS = /\\(?:text\w*|mathrm|operatorname|begin|end|label|ref|tag|color|hspace|vspace|cssId)\*?\{[^{}]*$/;

function sign(before: string, pos: number): Suggestion | null {
  // the sign just typed, or with the one thing after it ("a <= b")
  const m = /(<=>|\.\.\.|<=|>=|!=|=>|->|\+-|~=) ?(\\[A-Za-z]+|[A-Za-z]|\d+)?$/.exec(before);
  if (!m || /[<>=!~+.\\-]$/.test(before.slice(0, m.index))) return null; // "-->", "\->": something else
  const [tex, shown] = SIGNS[m[1]];
  return { id: "quick-sign:" + tex, from: pos - m[0].length, pos, insert: `${tex} ${m[2] ?? ""}§`, replace: true, math: true, sure: 96, hint: `${shown} 写成 ${tex}` };
}

function sub(before: string, pos: number): Suggestion | null {
  const m = /(^|[^A-Za-z\\_^])([A-Za-z])(\d{1,2})$/.exec(before);
  if (!m || /[_^]\{[^{}]*$/.test(before)) return null;
  return { id: "quick-sub", from: pos - m[2].length - m[3].length, pos, insert: `${m[2]}_${m[3].length > 1 ? `{${m[3]}}` : m[3]}§`, replace: true, math: true, sure: 60, hint: `${m[2]} 的下标是 ${m[3]}` };
}

export const quickType: Feature = {
  id: "quick-type", order: 25,
  name: "Quick typing",
  zones: ["math"],
  rules: ({ lineBefore, pos }) => WORDS.test(lineBefore) ? null : sign(lineBefore, pos) ?? sub(lineBefore, pos),
  en: s => s.id === "quick-sub" ? "Digits as a subscript" : s.id.startsWith("quick-sign:") ? `Written ${s.id.slice(11)} in LaTeX` : null,
};
