// How you like to write formulas, read from your own notes: \dfrac or \frac, \mathrm{d}x or dx, \boldsymbol or
// \mathbf, \varepsilon or \epsilon… Local suggestions are then written your way, and a short note goes to the AI.
// A preference only counts when it is clear (used at least 3 times and twice as often as the other way).

/** One choice between two ways of writing the same thing. */
interface Choice { id: string; mine: string; other: string; zh: string; en: string }

export const CHOICES: Choice[] = [
  { id: "dfrac", mine: "\\dfrac", other: "\\frac", zh: "分数用 \\dfrac（大一点）", en: "fractions with \\dfrac" },
  { id: "tfrac", mine: "\\frac", other: "\\dfrac", zh: "分数用 \\frac", en: "fractions with \\frac" },
  { id: "rmd", mine: "\\mathrm{d}", other: "d", zh: "微分写成 \\mathrm{d}x（正体 d）", en: "upright d in \\mathrm{d}x" },
  { id: "boldsymbol", mine: "\\boldsymbol", other: "\\mathbf", zh: "粗体用 \\boldsymbol", en: "bold with \\boldsymbol" },
  { id: "varepsilon", mine: "\\varepsilon", other: "\\epsilon", zh: "ε 用 \\varepsilon", en: "ε as \\varepsilon" },
  { id: "varphi", mine: "\\varphi", other: "\\phi", zh: "φ 用 \\varphi", en: "φ as \\varphi" },
  { id: "le", mine: "\\le", other: "\\leq", zh: "≤ 写成 \\le", en: "≤ as \\le" },
  { id: "ge", mine: "\\ge", other: "\\geq", zh: "≥ 写成 \\ge", en: "≥ as \\ge" },
];

export type Style = string[]; // ids of CHOICES that are clearly yours

/** Counts the writing marks in one formula (added up per note by the learner). */
export function styleMarks(tex: string): Record<string, number> {
  const n = (re: RegExp) => (tex.match(re) ?? []).length;
  const marks: Record<string, number> = {
    "\\dfrac": n(/\\dfrac(?![a-zA-Z])/g), "\\frac": n(/\\frac(?![a-zA-Z])/g),
    "\\mathrm{d}": n(/\\mathrm\{d\}/g),
    // a plain d right before a variable at the end of an integral / derivative: "dx", "\,dt", "\frac{dy}{dx}"
    "d": /\\int|\\frac\{d/.test(tex) ? n(/(?:^|[\s,{}]|\\,)d[a-z](?![a-zA-Z])/g) : 0,
    "\\boldsymbol": n(/\\boldsymbol(?![a-zA-Z])/g), "\\mathbf": n(/\\mathbf(?![a-zA-Z])/g),
    "\\varepsilon": n(/\\varepsilon(?![a-zA-Z])/g), "\\epsilon": n(/\\epsilon(?![a-zA-Z])/g),
    "\\varphi": n(/\\varphi(?![a-zA-Z])/g), "\\phi": n(/\\phi(?![a-zA-Z])/g),
    "\\le": n(/\\le(?![a-zA-Z])/g), "\\leq": n(/\\leq(?![a-zA-Z])/g),
    "\\ge": n(/\\ge(?![a-zA-Z])/g), "\\geq": n(/\\geq(?![a-zA-Z])/g),
  };
  for (const k of Object.keys(marks)) if (!marks[k]) delete marks[k];
  return marks;
}

/** The clear preferences in these counts. */
export function detectStyle(marks: Map<string, number> | Record<string, number>): Style {
  const get = (k: string) => (marks instanceof Map ? marks.get(k) : marks[k]) ?? 0;
  return CHOICES.filter(c => get(c.mine) >= 3 && get(c.mine) >= 2 * get(c.other)).map(c => c.id);
}

/** Write a suggestion your way. Only touches whole commands, never text inside \text{…}. */
export function applyStyle(text: string, style: Style): string {
  if (!style.length || !text.includes("\\") && !/\bd[a-z]\b/.test(text)) return text;
  let t = text;
  const has = (id: string) => style.includes(id);
  const swap = (from: string, to: string) => { t = t.replace(new RegExp(from.replace(/\\/g, "\\\\") + "(?![a-zA-Z])", "g"), () => to); };
  if (has("dfrac")) swap("\\frac", "\\dfrac");
  if (has("tfrac")) swap("\\dfrac", "\\frac");
  if (has("boldsymbol")) swap("\\mathbf", "\\boldsymbol");
  if (has("varepsilon")) swap("\\epsilon", "\\varepsilon");
  if (has("varphi")) swap("\\phi", "\\varphi");
  if (has("le")) swap("\\leq", "\\le");
  if (has("ge")) swap("\\geq", "\\ge");
  if (has("rmd") && /\\int|\\frac\{d/.test(t)) t = t.replace(/(^|[\s,{}]|\\,)d([a-z])(?![a-zA-Z])/g, "$1\\mathrm{d}$2");
  return t;
}

/** One short line for the AI, so its guesses match how you write (empty when nothing is clear yet). */
export function styleSummary(style: Style): string {
  const picked = CHOICES.filter(c => style.includes(c.id));
  return picked.length ? "The user writes LaTeX like this: " + picked.map(c => c.en).join("; ") + "." : "";
}
