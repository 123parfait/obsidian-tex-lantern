// A second } after \begin{cases when Obsidian pairs brackets, and environment names read as words (12-27).
import { eq } from "./harness";
import { Sim } from "./sim";

/** The whole note after `text` was typed and Tab pressed (nothing offered: as typed). */
const tab = (pairs: boolean, open: string, text: string) => { const s = new Sim(pairs); s.type(open); s.tab(); s.type(text); if (s.top()) s.tab(); return s.doc; };
for (const pairs of [true, false]) {
  const w = pairs ? " (Obsidian pairs brackets)" : "";
  for (const [typed, name] of [["cases", "cases"], ["pma", "pmatrix"], ["bma", "bmatrix"], ["aligned", "aligned"], ["align", "align"], ["matrix", "matrix"]]) {
    const doc = tab(pairs, "$$", "\\begin{" + typed);
    eq(`\\begin{${typed} + Tab: one } for each {${w}`, [doc.split("{").length, /\\end\{[a-z]+\*?\}\n\$\$$/.test(doc) && doc.includes(`\\begin{${name}`)], [doc.split("}").length, true]);
  }
  eq(`inside a fraction its own } stays${w}`, tab(pairs, "$", "\\frac{\\begin{pma").replace(/\s/g, "").endsWith(pairs ? "\\end{pmatrix}}$" : "\\end{pmatrix}$"), true);
}
{ // pairing off, the } of \frac typed first and the cursor put back in front of it
  const s = new Sim(false); s.type("$\\frac{}{2}$"); s.cur = 7; s.type("\\begin{pmatrix"); s.tab();
  eq("a } that closes something else is never taken", s.doc.replace(/\s/g, "").endsWith("\\end{pmatrix}}{2}$"), true);
}
