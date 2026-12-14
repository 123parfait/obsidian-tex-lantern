// Typos and messy plain-text math (cases from real testing): short, sure ones are fixed locally and the hint shows the
// right way to write them; long or messy ones get no local hint at all (AI may offer one), never a half-right one.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq, first, none } from "./harness";
import { editDistance, mathContext, messyMath, nearestWord, suggest, wholeMath } from "../src/core";
import { messySpan, rewriteSuggestion } from "../src/features/formula-guess";
import { FormulaCache } from "../src/ai/formula-cache";

const top = (c: string, after = "") => { const s = suggest(c, c.split("\n").pop()!, after)[0]; return s ? { id: s.id, insert: s.insert, hint: s.hint } : null; };

// Edit distance and confident matches
eq("swap counts as one edit", [editDistance("frca", "frac"), editDistance("sqrr", "sqrt"), editDistance("pingfnag", "pingfang")], [1, 1, 1]);
eq("nearest word: sure", [nearestWord("sqrr", ["sqrt", "frac"]), nearestWord("frca", ["sqrt", "frac"])], ["sqrt", "frac"]);
eq("nearest word: still typing / too short / too far", [nearestWord("sqr", ["sqrt"]), nearestWord("sq", ["sqrt"]), nearestWord("xyzw", ["sqrt"])], [null, null, null]);

// English command names with a letter wrong
eq("$\\sqrr → \\sqrt", top("$\\sqrr")?.insert, "\\sqrt{§}");
eq("$\\frca → \\frac, hint names it", [top("$\\frca")?.insert, top("$\\frca")?.hint.startsWith("是 \\frac 吧")], ["\\frac{§}{}", true]);
eq("$frca (no backslash) → \\frac", top("$frca")?.insert, "\\frac{§}{}");
eq("sqrr3 in text → $\\sqrt{3}$, hint shows sqrt", [first("sqrr3"), top("sqrr3")?.hint.includes("「sqrt」不是「sqrr」")], ["$\\sqrt{3}$§", true]);
eq("frca12 in text → $\\frac{1}{2}$", first("frca12"), "$\\frac{1}{2}$§");
eq("ordinary words in a formula are not typos", [top("$mass")?.id, top("$data")?.id], ["close-inline", "close-inline"]);

// Pinyin with a letter wrong (input method still in English)
eq("$xpingfnag → ^{2}", top("$xpingfnag")?.insert, "^{2}§");
eq("$xpingfan is still being typed: no pinyin guess", top("$xpingfan")?.id, "close-inline");

// Same-sounding wrong characters
eq("3平放 → $3^{2}$ (平方, not 平放)", [first("3平放"), top("3平放")?.hint], ["$3^{2}$§", "变成真正的平方（是「平方」不是「平放」）"]);
eq("根好2 → $\\sqrt{2}$", first("根好2"), "$\\sqrt{2}$§");
eq("x平放+y平放 as one formula", first("x平放+y平放"), "$x^{2}+y^{2}$§");
eq("$x平放 → ^{2}, hint names 平方", [top("$x平放")?.insert, top("$x平放")?.hint.startsWith("是「平方」不是「平放」")], ["^{2}§", true]);

// Roots written after the number
eq("$x立方根 → \\sqrt[3]{x} (not x\\sqrt{})", top("$x立方根")?.insert, "\\sqrt[3]{x}§");
eq("$(a+b)开根号 in a formula → \\sqrt{a+b}", top("看 $(a+b)开根号")?.insert, "\\sqrt{a+b}§");
eq("$8开根号 read as money: the $ already there opens it", (() => { const s = suggest("$8开根号", "$8开根号", "")[0]; return [s?.from, s?.insert]; })(), [0, "$\\sqrt{8}$§"]);

// Messy, long plain-text math (screenshots): no local hint at all
eq("三十除以12，除以16乘以300=200 → nothing (not just the end)", none("三十除以12，除以16乘以300=200"), []);
eq("pinyin sentence → nothing", none("30chuyi20chengyi20de pingfang ,30jiashang20"), []);
eq("$π加上20除以百分之16乘以13立方根 → nothing (no lone \\sqrt{})", none("$π加上20除以百分之16乘以13立方根"), []);
eq("…乘以13 → nothing (no closing $ on half-Chinese)", none("$π加上20除以百分之16乘以13"), []);
eq("messy: found from where the math starts", messyMath("我算了一下三十除以12，除以16乘以300=200", false)?.text, "三十除以12，除以16乘以300=200");
eq("not messy: a sentence with numbers", [messyMath("我今年20岁，明年21岁", false), messyMath("第1步加2勺糖，再加3勺盐", false)], [null, null]);
eq("short ones stay local", [first("3平方+2平方"), first("结果等于3平方"), top("$3平方+4平方")?.insert], ["$3^{2}+2^{2}$§", " $3^{2}$§", "3^{2} + 4^{2}§"]);
eq("whole formula read as plain math", [wholeMath("3平方+4平方"), wholeMath("\\frac{1}{2}加3"), wholeMath("π加上20除以百分之16")], ["3^{2}+4^{2}", null, null]);

// AI takes the messy ones: the span to send, and the suggestion that replaces it
{
  const t = "所以三十除以12，除以16乘以300=200";
  const span = messySpan(t, t, mathContext(t));
  eq("messy span in text", [span?.from, span?.text, span?.inMath], [2, "三十除以12，除以16乘以300=200", false]);
  eq("AI answer replaces the whole span", span && rewriteSuggestion(span, "30 \\div 12 \\div 16 \\times 300 = 200", t.length, "none", "").insert, "$30 \\div 12 \\div 16 \\times 300 = 200$§");
  const f = "$π加上20除以百分之16乘以13立方根";
  const fs = messySpan(f, f, mathContext(f));
  eq("messy span in a formula", [fs?.from, fs?.inMath], [1, true]);
  eq("AI answer in a formula closes it", fs && rewriteSuggestion(fs, "\\pi + 20", f.length, "inline", "").insert, "\\pi + 20$§");
  eq("readable ones are not sent to AI", [messySpan("3平方+2平方", "3平方+2平方", mathContext("3平方+2平方")), messySpan("$3平方+4平方", "$3平方+4平方", mathContext("$3平方+4平方"))], [null, null]);
}
{
  let prompt = "";
  const fc = new FormulaCache(async p => { prompt = p; return '{"tex": "30 \\\\div 12", "name": ""}'; });
  const g = await fc.fetch("rewrite:三十除以12");
  eq("AI rewrite uses its own prompt", [g?.tex, prompt.includes("plain words"), prompt.includes("三十除以12")], ["30 \\div 12", true, true]);
}

// More math typed right after a formula goes inside it; a space keeps the formula apart from the words before it
eq("$…$=25 → inside the formula", first("所以 $3^{2}+4^{2}$=25"), "$3^{2}+4^{2}=25$§");
eq("$…$= → keep writing inside", first("所以 $3^{2}+4^{2}$="), "$3^{2}+4^{2}=§$");
eq("$x$-axis is not math", none("the $x$-ax"), []);
eq("space before a formula stuck to words", [first("所以3平方"), first("所以：3平方"), first("(3平方")], [" $3^{2}$§", "$3^{2}$§", "$3^{2}$§"]);
