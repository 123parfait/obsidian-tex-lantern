// English hints for the formula suggestions (the Chinese ones are written in rules.ts / commands.ts).
import type { Suggestion } from "../../core";

const EN: Record<string, string> = {
  "slash-frac": "A slash works, but a stacked fraction reads better",
  "grow-parens": "Something tall is inside — these brackets grow with it",
  "wrap-after": "Put the math after it inside the formula",
  "open-inline": "Writing math? Put it between two $",
  "open-display": "Math on its own centered line, good for key equations",
  "end-env": "Every begin needs a matching end — added for you",
  "left-right": "These brackets grow to fit what is inside",
  "upper-sum": "Bottom is done, now the top (e.g. n)",
  "upper-prod": "Bottom is done, now the top (e.g. n)",
  "upper-int": "Lower limit done, now the upper one",
  "upper-iint": "Lower limit done, now the upper one",
  "upper-oint": "Lower limit done, now the upper one",
  "second-frac": "Top is done, this box is the bottom",
  "second-dfrac": "Top is done, this box is the bottom",
  "second-binom": "Now the bottom number",
  "sup": "Small text at the top right (like the 2 in x²); more than one character goes in {}",
  "sub": "Small text at the bottom right (like i); more than one character goes in {}",
  "close-inline": "Done? Close it with a $",
  "whole-math": "Turn the whole thing into formula writing",
  "spoken-math": "These plain words as a formula",
};

const CMD: Record<string, string> = {
  frac: "Fraction: first box is the top, second the bottom", sqrt: "Square root: what goes under it in {}",
  sum: "Sum ∑: bottom start first, then the top end", int: "Integral ∫: lower limit, then upper",
  lim: "Limit: where x goes, e.g. 0", infty: "Infinity ∞", in: "Belongs to ∈",
  prod: "Product ∏: bottom first, then top", partial: "Partial derivative ∂", nabla: "Gradient ∇",
  epsilon: "ϵ (\\varepsilon ε is more common)", phi: "ϕ (\\varphi φ is more common)",
  times: "Times ×", cdot: "Center dot ·", cdots: "Centered dots ⋯", ldots: "Low dots …", div: "Divide ÷",
  pm: "Plus-minus ±", mp: "Minus-plus ∓", leq: "Less or equal ≤", geq: "Greater or equal ≥",
  neq: "Not equal ≠", approx: "Approximately ≈", equiv: "Identical ≡", sim: "Distributed as / similar ∼",
  propto: "Proportional to ∝", notin: "Not in ∉", subseteq: "Subset ⊆", subset: "Proper subset ⊂",
  cup: "Union ∪", cap: "Intersection ∩", forall: "For all ∀", exists: "There exists ∃",
  rightarrow: "Right arrow → (short: \\to)", Rightarrow: "Implies ⇒", Leftrightarrow: "If and only if ⇔",
  leftarrow: "Left arrow ←", to: "Tends to →", mapsto: "Maps to ↦",
  vec: "Vector arrow", hat: "Hat (estimate)", bar: "Bar (mean)", tilde: "Tilde", dot: "Dot (time derivative)",
  overline: "Long overline", mathbf: "Bold (matrices, vectors)", mathrm: "Upright text, e.g. d in dx",
  mathbb: "Blackboard bold, e.g. ℝ", mathcal: "Calligraphic, e.g. ℒ", text: "Normal words inside a formula",
  binom: "Binomial: top, then bottom", left: "Brackets that grow with the content", begin: "Start a block; it needs a matching end",
  log: "Logarithm", ln: "Natural log", exp: "Exponential", max: "Maximum; put the variable below with _",
  min: "Minimum", arg: "\\arg\\max: where the maximum is", operatorname: "Your own function name, e.g. softmax",
  quad: "A wide space", qquad: "A double wide space", underbrace: "A brace below with a note", tag: "Equation number",
};

const ENV: Record<string, string> = {
  aligned: "Several equations with the = signs lined up", cases: "Piecewise: value on the left, condition on the right",
  pmatrix: "Matrix in ( ): & between cells, \\\\ for a new row", bmatrix: "Matrix in [ ]: & between cells, \\\\ for a new row",
  matrix: "Matrix without brackets", array: "Items arranged in columns", equation: "One numbered equation",
  align: "Several aligned equations, numbered",
};

export function mathEn(s: Suggestion): string | null {
  const id = s.id;
  if (id.startsWith("cmd:")) {
    const name = id.slice(4);
    const base = CMD[name] ?? (/^[α-ωΑ-Ωϵϕ]/.test(s.hint) ? s.hint[0] + " (Greek letter)" : null);
    if (!base) return null;
    return s.replace ? base + " (commands start with \\)" : base;
  }
  if (id.startsWith("typo:")) return `It's \\${id.slice(5)}${CMD[id.slice(5)] ? ": " + CMD[id.slice(5)] : ""}`;
  if (id === "zh-root") return `Write the root as ${s.insert.replace("§", "")}`;
  if (id.startsWith("env:")) return ENV[id.slice(4)] ?? null;
  if (id.startsWith("zh:") || id.startsWith("en:")) return null; // the word → symbol hint reads fine in both
  if (id.startsWith("py:")) return `Input method in English mode? Did you mean “${s.label ?? ""}”?`;
  if (id === "brace-sup" || id === "brace-sub") return `Without {} only the first character goes ${id === "brace-sup" ? "up" : "down"} — put all of ${s.insert.slice(1, -1)} in {}`;
  return EN[id] ?? null;
}
