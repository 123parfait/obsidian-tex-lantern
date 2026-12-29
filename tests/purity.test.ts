// Body purity (design baseline 1.0, page 21), the parts a plain test can check: reading view, PDF export and publish
// show only the note (TeX Lantern changes nothing there), printing the editor hides everything it draws, and nothing it
// writes into a note carries a hidden mark. The rest runs in a real editor (.shot/full/purity.ts).
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { eq } from "./harness";

const src = (d: string): string[] => readdirSync(d).flatMap(n => (statSync(join(d, n)).isDirectory() ? src(join(d, n)) : n.endsWith(".ts") ? [join(d, n)] : []));
const ALLOWED = [join("extras", "image-rows"), join("ui", "flow-reading.ts")];
const files = src(join(process.cwd(), "src")).map(f => [f, readFileSync(f, "utf8")] as const);
// Two exceptions, which add nothing: pictures side by side (extras/image-rows) puts the note's own pictures next to each other
// there; ui/flow-reading.ts puts the boxes of the note's own flowchart where you put them.
eq("purity: nothing hooks into reading view, PDF export or publish (no Markdown post-processors)", files.filter(([f, t]) => !ALLOWED.some(a => f.includes(a)) && /registerMarkdown(PostProcessor|CodeBlockProcessor)/.test(t)).map(([f]) => f), []);
eq("purity: no hidden characters are written anywhere (zero-width spaces, joiners, BOM)", files.filter(([, t]) => /\\u200[b-f]|\\u2060|\\ufeff|[\u200b-\u200f\u2060\ufeff]/i.test(t)).map(([f]) => f), []);
const css = readFileSync(join(process.cwd(), "styles.css"), "utf8"), print = css.slice(css.lastIndexOf("@media print"));
eq("purity: printing hides everything TeX Lantern draws, and prints its marks on your words as plain text",
  [/\[class\^="tl-"\]/.test(print), /:not\(\[class\*="tl-ir"\]\) \{ display: none; \}/.test(print), ["tl-br", "tl-underline", "tl-sel-target", "tl-task-req", "tl-will-replace"].every(c => print.includes(`:not(.${c})`))], [true, true, true]);
// Every mark TeX Lantern puts on your own words is in that list (a new one must be added there, or it would vanish on paper)
const marks = [...new Set(files.flatMap(([, t]) => [...t.matchAll(/Decoration\.mark\(\{ class: (?:\(\w+ \? "(tl-[a-z-]+)" : )?[`"](tl-[a-z-]+)/g)].flatMap(m => [m[1], m[2]].filter(Boolean))))].sort();
eq("purity: the marks on your words are exactly the ones printed as text", marks.filter(m => !print.includes(`:not(.${m})`)), []);
