// 整理格式 (user 12-22): pasted or AI text put into Markdown Obsidian shows; the words never change.
import { eq } from "./harness";
import { tidyMarkdown } from "../src/core/tidy";

const t = (s: string) => tidyMarkdown(s).text;
const kinds = (s: string) => tidyMarkdown(s).fixes.map(f => `${f.kind}:${f.n}`);
eq("tidy: plain text comes back as it was, nothing to do", [t("Just a sentence.\n\nAnd another."), kinds("Just a sentence.\n\nAnd another.")], ["Just a sentence.\n\nAnd another.", []]);
eq("tidy: \\( \\) → $ $", t("By Ohm \\( U = IR \\), so."), "By Ohm $U = IR$, so.");
eq("tidy: \\[ \\] on its own line → $$ $$", t("We get:\n\\[ P = I^2 R \\]\nso."), "We get:\n\n$$P = I^2 R$$\n\nso.");
eq("tidy: \\[ \\] in a sentence → a block of its own", t("We get \\[x\\] here."), "We get\n\n$$x$$\n\nhere.");
eq("tidy: \\[ over several lines", t("\\[\na \\\\\nb\n\\]"), "$$\na \\\\\nb\n$$");
eq("tidy: \\\\[2pt] line breaks in a formula are left alone", t("$$\\begin{aligned}a\\\\[2pt]b\\end{aligned}$$"), "$$\\begin{aligned}a\\\\[2pt]b\\end{aligned}$$");
eq("tidy: • bullets → - list", t("Steps:\n• one\n  • two"), "Steps:\n- one\n  - two");
eq("tidy: tab lines → a table", t("Name\tSymbol\tValue\nCurrent\tI\t2 A"), "| Name | Symbol | Value |\n| --- | --- | --- |\n| Current | I | 2 A |");
eq("tidy: a table indented in a list item → at the line start, with blank lines", t("3. **Title**\n\n   Text:\n   | a | b |\n   |---|---|\n   | 1 | 2 |\n4. Next"), "3. **Title**\n\n   Text:\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n4. Next");
eq("tidy: a table glued to a paragraph gets its blank line", t("Para\n| a | b |\n|---|---|\n| 1 | 2 |"), "Para\n\n| a | b |\n|---|---|\n| 1 | 2 |");
eq("tidy: code is never touched", t("```\n\\( x \\)\n• y\n```\nand `\\(z\\)` too \\(w\\)"), "```\n\\( x \\)\n• y\n```\nand `\\(z\\)` too $w$");
eq("tidy: many blank lines → one", t("a\n\n\n\nb"), "a\n\nb");
eq("tidy: what was done, counted", kinds("\\(a\\) and \\(b\\)\n• x\n• y"), ["inline:2", "bullet:2"]);
const once = t("Para\n\\[x\\]\n• a\nA\tB\nC\tD");
eq("tidy: twice = once", t(once), once);
eq("tidy: Windows line ends kept", t("a\r\n• b"), "a\r\n- b");

// code review 12-22: code is never touched, a bracket written out is not a formula, an AI answer gets only the safest
{
  const same = (t: string) => tidyMarkdown(t).text === t;
  eq("tidy: \\[1\\] and \\[draft\\] (brackets written out) stay", same("See \\[1\\] and \\[draft\\] here."), true);
  eq("tidy: a fence indented inside a list item is code: nothing in it changes", same("- step\n  ```python\n  # \\[x\\]\n  • a\n\n\n  b\tc\n  d\te\n  ```\n"), true);
  eq("tidy: a fence never closed: the rest is code", same("```tex\n\\[x\\]\n• a"), true);
  eq("tidy: a ```` fence holding ``` lines is one block", same("````md\n```\n\\[a\\]\n```\n• b\n````"), true);
  eq("tidy: an indented code block (after a blank line, not in a list) stays", same("para\n\n    a\tb\n    c\td\n"), true);
  eq("tidy: …but a list item's own indented paragraph is tidied", tidyMarkdown("1. item\n\n    see \\(x^2\\)").text, "1. item\n\n    see $x^2$");
  eq("tidy: ``code with a ` in it`` stays", same("``a ` \\(x\\)`` end"), true);
  eq("tidy: ·5 mg (no space after the dot) is not a bullet", same("·5 mg"), true);
  eq("tidy: a | inside a tab cell is kept as text", tidyMarkdown("a|b\t1\nc\t2").text, "| a\\|b | 1 |\n| --- | --- |\n| c | 2 |");
  eq("tidy: an AI answer as it comes: tab-separated lines are left for 整理格式 (with its preview)", tidyMarkdown("a\tb\nc\td", { auto: true }).fixes, []);
}
