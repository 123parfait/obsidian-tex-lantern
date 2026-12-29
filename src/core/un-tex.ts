// A text made plain for reading its numbers (core/numbers.ts): LaTeX around a unit, emphasis, code and addresses go, and every
// character stays at its place, so a number found in it stands at the same place in the text itself. Pure.

/** LaTeX around a unit made plain, each sign replaced by as many characters (so places stay right). */
export const unTex = (s: string) => s.replace(/\\(?:mu|Omega)(?![A-Za-z])/g, m => (m === "\\mu" ? "μ" : "Ω").padStart(m.length)).replace(/\^\s*\{\s*([-−]?)\s*([123])\s*\}/g, (m: string, less: string, n: string) => ("^" + less + n).padEnd(m.length))
  // (a power goes on right behind its unit: \\mathrm{cm}^2)
  .replace(/\\(?:text|mathrm|mathit|rm|unit)\s*\{([^{}]*)\}(?=(\^)?)/g, (m: string, x: string, on?: string) => (on ? x.padStart(m.length) : x.padStart(m.length - 1) + " "))
  .replace(/μ(\s+)(?=[A-Za-z])/g, (_: string, gap: string) => gap + "μ")
  .replace(/\^\s*\{?\s*\\circ\s*\}?\s*C/g, m => "°C".padStart(m.length)).replace(/\^\s*\{?\s*\\circ\s*\}?/g, m => "°".padStart(m.length))
  .replace(/\\pm(?![A-Za-z])/g, "  ±").replace(/\\%/g, " %").replace(/\\[,;:! ]/g, "  ").replace(/~(?=\D)/g, " ").replace(/\\cdot(?![A-Za-z])/g, "    ·").replace(/\\quad/g, m => " ".repeat(m.length))
  // (out of a PDF, where what is written high stands behind a space: "6 A/mm 2 with")
  .replace(/(\d\s?[A-Za-zμµ·⋅]{1,6}\/[cm]?m) ([23])(?=[\s.,;:)]|$)(?!\s*\d)/g, "$1$2 ");
/** Marks of emphasis between a number and its unit ("**20.1** %"), code, formulas on their own lines, addresses: blanked out. */
export const blank = (s: string) => s.replace(/[^\n]/g, " ");
export const bare = (md: string) => md.replace(/^\s*(`{3,}|~{3,})[\s\S]*?(?:^\s*\1[`~]*\s*$|(?![\s\S]))/gm, blank).replace(/\$\$[\s\S]*?(?:\$\$|(?![\s\S]))/g, blank)
  .replace(/`[^`\n]*`/g, blank).replace(/\]\([^)\n]*\)/g, blank).replace(/https?:\/\/\S+/g, blank).replace(/\*\*|==|~~/g, "  ");

/**
 * "14 000 g", its thousands set apart by a space as many journals do: read as "14,000" (every character stays at its
 * place). Not in a row of numbers ("45 100 200", a table out of a PDF).
 */
export const thousands = (s: string) => s.replace(/\d{1,3}(?:[\u00a0\u2009\u202f]\d{3})+(?!\d)|\d{1,3} \d{3}(?: 000)?(?!\d)/g, (m: string, at: number) =>
  (/(?:[\w.-]|\d[\s,，])$/.test(s.slice(Math.max(0, at - 2), at)) || /^[ \u00a0]?\d/.test(s.slice(at + m.length, at + m.length + 2)) ? m : m.replace(/[ \u00a0\u2009\u202f]/g, ",")));

/** "$5 m$" in an answer: m is a letter of the formula there, not metres (a unit in a formula is written \\mathrm{m}). */
export const letters = (s: string) => s.replace(/(^|[^\\$])\$(?!\s)[^$\n]+\$/g, f => f.replace(/(\d\s*)[A-Za-z]/g, "$1\u0001"));
/** "$10.2 \\pm 0.27$ mL": the unit after the formula is the one of its number (the closing $ is made a space). */
export const closed = (s: string) => s.replace(/(^|[^\\$])\$(?!\s)([^$\n]*[\d}])\$(?=\s?[\p{L}%‰°℃℉])/gu, "$1$$$2 ");
/** Braces opened in a piece of LaTeX belong to it to their end. */
export const braces = (md: string, from: number, to: number) => { for (let n = md.slice(from, to).split("{").length - md.slice(from, to).split("}").length; n > 0 && /^[123]?\}/.test(md.slice(to, to + 2)); n--) to += md[to] === "}" ? 1 : 2; return to; };
