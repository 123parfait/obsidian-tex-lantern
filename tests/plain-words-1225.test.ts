// Everyday words that were read wrongly or not at all when the plugin was used in a real Obsidian (user test 12-25).
import { eq } from "./harness";
import { suggest } from "../src/core";
import { intentRules } from "../src/features/intents";
import { sampleNodes } from "../src/editor/widget";
import { lineFormulaItems, lineSpokenItems } from "../src/services/ask";
import { spokenMath } from "../src/core/spoken";

/** What Tab puts in for a line on its own (the whole line is the request). */
const line = (t: string) => (lineSpokenItems(t, "", t.length)[0] ?? lineFormulaItems(t, "", t.length)[0])?.insert ?? null;
/** The line after Tab on what the rules offer. */
const after = (t: string) => { const s = intentRules(t, "", t.length, {})[0] ?? suggest(t, t, "").find(x => x.insert); return s ? (s.replace ? t.slice(0, s.from) : t) + s.insert.replace(/§/g, "") : t; };

eq("lim glued to its letter: the whole of it, never from the 0 on", [line("limx趋于0 sinx/x"), after("limx趋于0 sinx/x")], ["$$\n\\lim_{x \\to 0} \\frac{\\sin x}{x}\n$$", "$\\lim_{x \\to 0} \\frac{\\sin x}{x}$"]);
eq("two equations with a comma: both", [after("设x=3，y=4"), after("设x=3，y=4，z=5"), after("图1，x=3"), after("因为a=1，b=2，c=a+b")], ["设 $x=3$，$y=4$", "设 $x=3$，$y=4$，$z=5$", "图1，$x=3$", "因为 $a=1$，$b=2$，$c=a+b$"]);
eq("f(x) is one thing", [after("令 f(x)=x^2+1"), after("g(t+1)=2")], ["令 $f(x)=x^2+1$", "$g(t+1)=2$"]);
eq("平方 alone is a square, not a root", after("平方"), "$^{2}$");
eq("a heading of a level, with its words", [after("二级标题 实验方法"), after("3级标题：结果"), after("level 2 heading: Method"), after("二级标题")], ["## 实验方法", "### 结果", "## Method", "## "]);
eq("today's date", /^\d{4}-\d\d-\d\d$/.test(after("今天日期")), true);
eq("a log with its base in front", [spokenMath("log以2为底8的对数"), line("log以2为底8的对数"), spokenMath("以2为底x的对数")], ["\\log_2 8", "$\\log_2 8$", "\\log_2 x"]);
eq("偏导数", after("偏导数"), "$\\frac{\\partial }{\\partial x}$");
eq("德尔塔x is a change of x; alone it is the small letter", [line("德尔塔x"), spokenMath("德尔塔")], ["$\\Delta x$", "\\delta"]);
eq("a formula by name and 公式", [line("平均值公式"), line("标准差公式")?.includes("\\sigma"), line("平均值")], ["$$\n\\bar{x} = \\frac{1}{n} \\sum_{i=1}^{n} x_i\n$$", true, null]);
eq("a number and a unit that is hard to type", [line("25摄氏度"), line("5微米"), line("-3.5摄氏度"), line("第5微米")], ["$25^\\circ\\mathrm{C}$", "$5\\,\\mu\\mathrm{m}$", "$-3.5^\\circ\\mathrm{C}$", null]);
eq("sets, on a line of their own; the word alone is a word", [line("A包含于B"), line("x属于实数"), line("属于"), line("这属于正常现象")], ["$A \\subseteq B$", "$x \\in \\mathbb{R}$", null, null]);
eq("mermaid templates: the preview has a word in every empty place", [sampleNodes("```mermaid\nmindmap\n  root(())\n    A\n```").includes("root((主题))"), sampleNodes("```mermaid\nclassDiagram\n  class \n```").includes("class A"), sampleNodes("  root(())")], [true, true, "  root(())"]);
