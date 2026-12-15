// Markdown templates and fixes.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq, first } from "../../../tests/harness";
import { enHint, suggest } from "../../core";
import { setLang } from "../../i18n";
import { plainMath } from "../../core";

eq("numbered list template", first("1."), " §\n2. \n3. ");
eq("table template", first("|"), " § |  |\n| --- | --- |\n|  |  |");
eq("heading fix", first("##标题"), "## 标题§");
eq("close bold", first("**粗体"), "**");
eq("plain math outside $", first("数学公式：1+1"), "$1+1$§");
eq("properties on first line", first("---"), "\ntags: §\naliases: \n---");
eq("callout type", first("> [!wa"), "rning] §");
setLang("en");
const checkbox = { id: "task", from: 0, pos: 0, insert: "- [ ] ", replace: true, math: false, hint: "" };
eq("English checkbox keeps its Markdown hint", enHint(checkbox), "A to-do list with boxes you can tick");
eq("English AI answer keeps its version hint", enHint({ ...checkbox, task: 1, hint: "version 2 of 2" }), null);
eq("English hint", enHint(suggest("1.", "1.", "")[0]), "A numbered 1, 2, 3 list — Enter keeps numbering");
setLang("zh");

// Math typed as plain text → one whole formula
const wrap = (t: string) => plainMath(t)?.tex ?? null;
eq("plain: 3平方+2平方 as one formula", wrap("3平方+2平方"), "3^{2}+2^{2}");
eq("plain: x平方+y平方=z平方", wrap("所以 x平方+y平方=z平方"), "x^{2}+y^{2}=z^{2}");
eq("plain: Chinese right before it", wrap("所以3平方+2平方"), "3^{2}+2^{2}");
eq("plain: 6 除以 3 等于 2", wrap("6 除以 3 等于 2"), "6 \\div 3 = 2");
eq("plain: 根号2 乘以 根号2", wrap("根号2乘以根号2"), "\\sqrt{2} \\times \\sqrt{2}");
eq("plain: (a+b)开根号", wrap("(a+b)开根号"), "\\sqrt{a+b}");
eq("plain: x的立方", wrap("x的立方"), "x^{3}");
eq("plain: a<=b", wrap("a<=b"), "a \\leq b");
eq("plain: whole expression replaced", first("3平方+2平方"), "$3^{2}+2^{2}$§");
eq("plain: lone number stays", wrap("版本 2.0"), null);
eq("plain: date stays", wrap("2026-12-13"), null);
eq("plain: COVID-19 stays", wrap("COVID-19"), null);
eq("plain: 加油 is not math", wrap("大家加油"), null);
eq("plain: web address stays", wrap("https://a.com/x+y"), null);
eq("plain: snake_case stays", wrap("my_var"), null);
eq("plain: sqrt3", wrap("sqrt3"), "\\sqrt{3}");
eq("plain: sqrt(x+1)", wrap("sqrt(x+1)"), "\\sqrt{x+1}");
eq("plain: frac12", wrap("frac12"), "\\frac{1}{2}");
eq("plain: sin(x)+cos(x)", wrap("sin(x)+cos(x)"), "\\sin(x)+\\cos(x)");
eq("plain: x^2+sin x", wrap("x^2+sin x"), "x^2+\\sin x");
eq("plain: pi r^2", wrap("面积是 pi r^2"), "\\pi r^2");
eq("plain: alpha+beta", wrap("alpha+beta"), "\\alpha+\\beta");
eq("plain: English word alpha stays", wrap("the alpha version"), null);
eq("plain: English word sin stays", wrap("it is a sin"), null);
eq("plain: sqrt3 suggestion", first("结果是 sqrt3"), "$\\sqrt{3}$§");
