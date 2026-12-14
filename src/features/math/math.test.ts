// Formulas: commands, words, next steps, ^{}, fractions, brackets, Tab-out / pair helpers.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq, first } from "../../../tests/harness";
import { enHint, suggest } from "../../core";
import { setLang } from "../../i18n";
import { tabOutSkip, emptyPairAt, formulaEnd, bracketMarks } from "./edit";

eq("$ opens inline math", first("$"), "§$");
eq("\\fr → \\frac", first("$\\fr"), "ac{§}{}");
eq("Chinese word in math", first("$a 阿尔法"), "\\alpha");
eq("English word in math", first("$x squared"), "^{2}§");
eq("bare word gets backslash", first("$alp"), "\\alpha");
eq("next step after \\sum_{}", first("$\\sum_{i=1}"), "^{§}");
eq("pinyin in formula", first("$xpingfang"), "^{2}§");
// Formula comfort
eq("tab out: past }", tabOutSkip("} + 1"), 1);
eq("tab out: }{ → into next box", tabOutSkip("}{}"), 2);
eq("tab out: \\right)", tabOutSkip("\\right) x"), 7);
eq("tab out: out of $", tabOutSkip("$ 后面"), 1);
eq("tab out: nothing to skip", tabOutSkip("abc"), null);
eq("empty pair: $|$", emptyPairAt("文字 $", "$ 后"), 1);
eq("empty pair: {|}", emptyPairAt("\\frac{", "}{}"), 1);
eq("empty pair: ** **", emptyPairAt("a **", "**"), 2);
eq("empty pair: escaped \\{ left alone", emptyPairAt("\\{", "}"), 0);
eq("empty pair: not empty", emptyPairAt("{a", "}"), 0);
eq("formula end inline", formulaEnd("x + \\$ y$ 后", false), 8);
eq("formula end display", formulaEnd("a\nb$$", true), 3);
eq("bracket depths", bracketMarks("{(a)}", 2).map(m => m.depth), [0, 1, 1, 0]);
eq("bracket pair around cursor", bracketMarks("{(a)}", 2).filter(m => m.match).map(m => m.from), [1, 3]);
eq("x^10 → ^{10}", first("$x^10"), "{10}");
eq("x_ij → _{ij}", first("$x_ij"), "{ij}");
eq("a/b → \\frac", first("$a/b"), "\\frac{a}{b}");
eq("(x+1)/2 → \\frac", first("$(x+1)/2"), "\\frac{x+1}{2}");
eq("tall parens → \\left( \\right)", first("$(\\frac{a}{b})"), "\\left(\\frac{a}{b}\\right)");
eq("plain parens stay", suggest("$(a+b)", "$(a+b)", "").some(s => s.id === "grow-parens"), false);
setLang("en");
eq("English hint for x^10", enHint(suggest("$x^10", "$x^10", "")[0]), "Without {} only the first character goes up — put all of 10 in {}");
setLang("zh");
eq("pinyin hint in plain words", suggest("$3pingfang", "$3pingfang", "")[0]?.hint, "输入法还是英文？要写平方吗");

// $ typed in front of text that is already there
{
  const at = (before: string, after: string) => suggest(before, before.split("\n").pop()!, after)[0];
  const a = at("$", "sqrt3");
  eq("$ before sqrt3 at line start: wrap it", [a?.id, a?.insert, a?.to], ["wrap-after", "\\sqrt{3}$§", 6]);
  const b = at("结果是 $", "x平方+1 对吧");
  eq("$ in the middle before math, text after", [b?.insert, b?.to], ["x^{2}+1$§", "结果是 $".length + "x平方+1".length]);
  eq("$ before plain text: no $ next to the cursor", suggest("$", "$", "今天天气").length, 0);
  eq("$ before an English word: nothing", suggest("$", "$", "hello world").length, 0);
  eq("$ before another formula: nothing", suggest("$", "$", "x$ 和 $y$").length, 0);
  eq("$ at the end of a line still opens a formula", first("文字 $"), "§$");
}
