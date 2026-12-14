// Selected text + the AI key: only the formatting changes (services/selection-rewrite.ts).
import { eq } from "./harness";
import { readSelectionAnswer, selectionPrompt, whereOf } from "../src/services/selection-rewrite";

eq("where: list line", whereOf("- 买牛奶", false), "list");
eq("where: table row", whereOf("| a | b |", false), "table");
eq("where: in a formula", whereOf("x", true), "math");
eq("prompt sends only the selection", selectionPrompt("3平方+4平方", "text").endsWith("The text:\n3平方+4平方"), true);
eq("prompt keeps the five promises", ["Keep the meaning", "do not solve", "exactly as it is", "fixed text only"].every(w => selectionPrompt("x", "text").includes(w)), true);
eq("answer: plain math → LaTeX is shown", readSelectionAnswer("$3^2+4^2$", "3平方+4平方"), "$3^2+4^2$");
eq("answer: same as before → nothing to fix", readSelectionAnswer("# 标题", "# 标题"), null);
eq("answer: code fence around it is dropped", readSelectionAnswer("```markdown\n## 标题\n```", "##标题"), "## 标题");
eq("answer: spaces around the selection stay", readSelectionAnswer("**重点**", " 重点 "), " **重点** ");
eq("answer: added explanation is refused", readSelectionAnswer("$a^2+b^2=c^2$，这是勾股定理，它说明直角三角形两条直角边的平方和等于斜边的平方", "a平方+b平方=c平方"), null);
eq("answer: solving is refused (new words)", readSelectionAnswer("The answer is x = 5 because we subtract 3 from both sides and then divide", "x+3=8"), null);
eq("answer: empty → nothing", readSelectionAnswer("  ", "abc"), null);
// Nothing of the selection may go missing (independent review)
eq("answer: dropped body text is refused", readSelectionAnswer("## 结论", "##结论\n实验没有通过"), null);
eq("answer: heading fix keeping the body is shown", readSelectionAnswer("## 结论\n实验没有通过", "##结论\n实验没有通过"), "## 结论\n实验没有通过");
eq("answer: a lost number is refused", readSelectionAnswer("$x^2$", "x平方=25"), null);
eq("answer: a lost 没 is refused", readSelectionAnswer("实验通过了", "实验没通过了"), null);
eq("answer: math words may become symbols", readSelectionAnswer("$\\frac{x^2}{2}$", "x 的平方除以 2"), "$\\frac{x^2}{2}$");
eq("answer: 不等于 may become \\neq", readSelectionAnswer("$a \\neq b$", "a 不等于 b"), "$a \\neq b$");
eq("answer: English math words may become symbols", readSelectionAnswer("$x^2 + 1$", "x squared plus 1"), "$x^2 + 1$");
eq("answer: a lost not is refused", readSelectionAnswer("This is correct.", "This is not correct."), null);
// The math must stay the same math (second review)
eq("answer: 12V → 21V is refused", readSelectionAnswer("电压为 21V", "电压为12V"), null);
eq("answer: x+1 → x-1 is refused", readSelectionAnswer("$x-1$", "$x+1$"), null);
eq("answer: 1.5 → 15 is refused", readSelectionAnswer("$15x$", "1.5x"), null);
eq("answer: an added minus is refused", readSelectionAnswer("$x^2-y$", "x平方+y"), null);
eq("answer: same math, other writing is fine", [readSelectionAnswer("$\\frac{1}{2}$", "1/2"), readSelectionAnswer("$a \\le b$", "a<=b"), readSelectionAnswer("$\\frac{1}{2}$", "二分之一")], ["$\\frac{1}{2}$", "$a \\le b$", "$\\frac{1}{2}$"]);
eq("answer: 2 乘 x → 2x is fine", readSelectionAnswer("$2x$", "2 乘 x"), "$2x$");
eq("answer: list markers are not minus signs", readSelectionAnswer("- $x^2$\n- three-phase", "-  x平方\n- three-phase"), "- $x^2$\n- three-phase");
