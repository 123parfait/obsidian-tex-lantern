// Spec v0.9 T4: what AI changed, one change at a time, and which changes must be looked at (local rules only).
import { changesOf, units } from "../src/core/diff";
import { importantOf } from "../src/core/important";
import { eq, fast } from "./harness";

const show = (o: string, n: string) => changesOf(o, n).changes.map(c => [c.old, c.insert]);
eq("units: a formula, code and a link are one unit each", units("see $a+b$ and `x y` in [[Note A]] now").filter(u => u.trim()).slice(1, 6), ["$a+b$", "and", "`x y`", "in", "[[Note A]]"]);
eq("units give the text back", units("我们提出一种新的方法，准确率为 94.2%。").join(""), "我们提出一种新的方法，准确率为 94.2%。");
eq("English: two separate changes", show("The model is fast and the data is clean in every single test we ran.", "The model is quick and the data is clean in every single test we did."), [["fast", "quick"], ["ran", "did"]]);
eq("one word apart: one change", show("The red big dog runs home today.", "The blue big cat runs home today."), [["red big dog", "blue big cat"]]);
eq("Chinese by words", show("这个方法很好，但是计算量很大。", "这个方法很好，但是计算量偏大。").length, 1);
const c = changesOf("一种方法", "一种新的方法").changes;
eq("「一种方法」→「一种新的方法」: one insertion, not important", [c.length, c[0]?.insert.includes("新"), c[0]?.why], [1, true, []]);
eq("whole: most of it new → one change for all", changesOf("Short old sentence here.", "A completely different and much longer text replaces it entirely.").whole, true);
eq("offsets point into the old text", changesOf("abc def ghi", "abc XYZ ghi").changes.map(x => [x.from, x.to]), [[4, 7]]);

// 重要变化
eq("94.2% → 95.2%: a number", importantOf("准确率为 94.2%", "准确率为 95.2%"), ["数字"]);
eq("2.4% → 2.4 个百分点: a unit", importantOf("提高 2.4%", "提高 2.4 个百分点"), ["单位"]);
eq("10 A → 10 mA: a unit", importantOf("电流为 10 A", "电流为 10 mA"), ["单位"]);
eq("不考虑 → 考虑: negation", importantOf("不考虑温度影响", "考虑温度影响"), ["否定"]);
eq("高于 → 低于: comparison", importantOf("A 高于 B", "A 低于 B"), ["比较"]);
eq("无法满足 → 可以满足: negation", importantOf("无法满足约束", "可以满足约束"), ["否定"]);
eq("a formula changed", importantOf("由 $x^2$ 可得", "由 $x^3$ 可得"), ["公式"]);
eq("a citation changed", importantOf("如 [@smith2020] 所示", "如 [@lee2021] 所示"), ["引用"]);
eq("an abbreviation changed", importantOf("使用 LSTM 模型", "使用 GRU 模型"), ["引用"]);
eq("increase → decrease", importantOf("the error increases", "the error decreases"), ["比较"]);
eq("plain wording: nothing to check", importantOf("这个方法很好", "这种方法不错"), []);
eq("three Chinese numerals", importantOf("用了三次", "用了五次"), ["数字"]);

// a long rewrite never hangs or eats memory: past the budget it is one change for the whole
{
  const words = (k: number) => Array.from({ length: 6000 }, (_, i) => `w${(i * k) % 997}`).join(" ");
  const t0 = Date.now(), r = changesOf(words(7), words(13));
  eq("a 6000-word rewrite: one whole change", r.whole, true);
  fast("a 6000-word rewrite: quickly (< 3 s)", Date.now() - t0 < 3000);
  const long = Array.from({ length: 4000 }, (_, i) => `word${i}`).join(" ");
  const one = changesOf(long, long.replace("word2000", "WORD"));
  eq("a long text with one change: the same start and end are skipped, one change", [one.whole, one.changes.length, one.changes[0]?.insert], [false, 1, "WORD"]);
}

// 看对照: the sentence of the change, before and after
{
  const { sentenceOf } = await import("../src/editor/review-bar");
  const text = "第一句。实验表明准确率为 94.2%，高于基线。最后一句。";
  const at = text.indexOf("94.2%");
  eq("看对照: only the sentence of the change, old and new", sentenceOf(text, at, at + 5, "95.2%"), { before: ["实验表明准确率为 ", "94.2%", "，高于基线。"], after: ["实验表明准确率为 ", "95.2%", "，高于基线。"] });
}
