// Pitfalls other formula tools ran into, turned into checks (one block per kind of problem).
// The editor-only ones (input method composing, selected lines + Tab, small editors) are guarded in src/editor/guard.ts.
import { eq, fast, first, none } from "./harness";
import { mathContext, previewMarkdown, previewable, suggest } from "../src/core";
import { emptyPairAt, tabOutSkip } from "../src/features/math/edit";
import { fixTex } from "../src/features/fix/fix";
import { migrateSettings } from "../src/settings/settings";

// Is the cursor in a formula? Unclosed $, money, code, display blocks that end
eq("pitfall: unclosed $ ends at the line end", mathContext("看 $x + 1\n普通文字").zone, "text");
eq("pitfall: $$ block closed on one line, text after", mathContext("$$ x^2 $$ 后面是正文").zone, "text");
eq("pitfall: $$ block over lines, text after", mathContext("$$\nx^2\n$$\n后面是正文").zone, "text");
eq("pitfall: inside an open $$ block", mathContext("$$\nx^2 + ").zone, "math");
eq("pitfall: $ in a code block", mathContext("```\nprice = $").zone, "fence");
eq("pitfall: $ in `code`", mathContext("看 `a $ b").zone, "code");
eq("pitfall: money $5 and $3.50", [mathContext("花了 $5").zone, mathContext("costs $3.50 now").zone], ["text", "text"]);
eq("pitfall: a whole note is not one formula", mathContext("# 标题\n\n价格 $5，第二行\n\n普通段落 a_b").zone, "text");

// $ handling: nothing that leaves an open $$ behind; Backspace on an empty pair works on any line
eq("pitfall: $$ template is closed", first("$$")?.includes("$$"), true);
eq("pitfall: empty $$|$$ deleted on any line", [emptyPairAt("$$", "$$"), emptyPairAt("文字\n$$", "$$\n更多")], [2, 2]);
eq("pitfall: no $ added in a code block", none("```\nx = $"), []);

// Tab: only gray text, own boxes, or a closing bracket inside a formula (never in code blocks or plain text)
eq("pitfall: Tab has nothing to do in plain text", tabOutSkip("普通文字") === null && none("普通文字").length === 0, true);
eq("pitfall: no suggestions in a code block (Tab indents there)", none("```js\nif (a) {\n  b"), []);

// Long notes: each keystroke stays fast, half-written formulas never hang
{
  const para = "这是一段普通的文字，里面有公式 $\\frac{a}{b} + \\sum_{i=1}^{n} x_i$ 和金额 $5。\n";
  const note = para.repeat(Math.ceil(30000 / para.length)) + "现在写 $\\fr";
  const t0 = Date.now();
  for (let i = 0; i < 50; i++) suggest(note, "现在写 $\\fr", "");
  const ms = (Date.now() - t0) / 50;
  fast(`pitfall: 30,000-character note, ${ms.toFixed(1)} ms per keystroke (< 15)`, ms < 15);
}
{
  const t0 = Date.now();
  for (const half of ["$\\frac{", "$\\left(", "$\\begin{cases", "$x^{{{", "$\\sqrt[", "$" + "{".repeat(500)]) { suggest(half, half, ""); fixTex(half.slice(1)); }
  eq("pitfall: half-written formulas finish quickly", Date.now() - t0 < 500, true);
}

// Preview: never changes other formulas
eq("pitfall: definitions get no preview", [previewable("\\newcommand{\\R}{\\mathbb{R}} x"), previewable("\\def\\a{1}"), previewable("\\frac{a}{b}")], [false, false, true]);

// Updating keeps what was learned, drops old settings, brings new defaults
{
  const old = { learned: { "cmd:frac": 5 }, habits: { muted: ["sup"], picks: { k: { "cmd:sum": 2 } } }, latexSuiteMode: true, fadeAfter: 4 };
  const s = migrateSettings(old) as unknown as Record<string, unknown> & ReturnType<typeof migrateSettings>;
  eq("pitfall: update keeps learned + muted + own choices", [s.learned["cmd:frac"], s.habits.muted, s.fadeAfter], [5, ["sup"], 4]);
  eq("pitfall: update drops old settings, adds new ones", ["latexSuiteMode" in s, s.mathTabOut, s.version], [false, true, 6]);
  eq("pitfall: fresh install", migrateSettings(null).enabled, true);
  { const a = migrateSettings(null), b = migrateSettings(null); a.habits.muted.push("x"); eq("pitfall: two installs never share learned data", b.habits.muted.length, 0); }
}

// Nothing changes unless you press Tab: plain English and command names stay as typed
eq("pitfall: English prose is never rewritten", suggest("We define the function and its derivative here", "We define the function and its derivative here", "").filter(s => s.replace).length, 0);

// A row of a table that is already there is not a new header: no "add the divider line" ghost
eq("table-sep on a typed header", none("| 转速 | 电压 |").includes("table-sep"), true);
eq("no table-sep on the last row of a table", none("| 转速 | 电压 |\n| --- | --- |\n| 1500 | 24 |").includes("table-sep"), false);
// _ and * inside a formula are not italic markers
eq("no italic close after a formula with _", none("动能 $E_{k}=mv^{2}$，单位是焦耳").filter(x => x.startsWith("close-")), []);
eq("italic close still offered in text", none("这是 _重点").includes("close-italic-u"), true);
// An empty table in the preview box: each empty cell gets a small dashed box, so the rows and columns show
eq("preview: empty table cells are shown as boxes", previewMarkdown("| § |  |\n| --- | --- |\n|  | a |").split("\n"),
  ['| <span class="tl-slot"></span> | <span class="tl-slot"></span> |'.replace('<span class="tl-slot"></span> |', "§ |"), "| --- | --- |", '| <span class="tl-slot"></span> | a |']);
eq("preview: other lines stay as they are", previewMarkdown("- [ ] x\n普通 | 文字"), "- [ ] x\n普通 | 文字");
