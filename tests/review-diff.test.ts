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

const whyOf = (o: string, n: string) => changesOf(o, n).changes.map(x => x.why);
eq("only the unit of a number changed, in a whole sentence (12-26: it was not said)", [["粉 15 克，热水 240 毫升，一共冲了两次。", "粉 15 毫升，热水 240 毫升，一共冲了两次。"], ["电流 10 A，电压 5 V，正常工作。", "电流 10 mA，电压 5 V，正常工作。"], ["水温 92 ℃，很好喝，下次再来。", "水温 92 ℉，很好喝，下次再来。"], ["浓度 10 g/L，正常，可以继续用。", "浓度 10 mg/L，正常，可以继续用。"]].map(([a, b]) => whyOf(a, b)), Array(4).fill([["单位"]]));
eq("a Chinese number with its unit", whyOf("用了三克糖，味道还可以，比较甜。", "用了五克糖，味道还可以，比较甜。"), [["数字"]]);
eq("two numbers changed places", importantOf("粉 15 g，水 240 g", "粉 240 g，水 15 g"), ["数字"]);
eq("a word beside a number changed: nothing to check", whyOf("粉 15 g 刚好，水温也合适，很好喝。", "粉 15 g 正好，水温也合适，很好喝。"), [[]]);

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

// The digits stay, but they are said of something else now (testing 12-27, t-patch 0115: two Tabs and it was in)
{
  const why = (o: string, n: string) => changesOf(o, n).changes.some(x => x.why.length);
  eq("每公斤 → 每斤, 每小时 60 km → 一共 60 km, a 每杯 dropped, 每天 and 每周 changed round: to be looked at", [["苹果每公斤 10 元，很新鲜。", "苹果每斤 10 元，很新鲜。"], ["车速每小时 60 km，平稳。", "一共 60 km，平稳。"], ["每杯 15 g，喝了 2 杯。", "15 g，喝了 2 杯。"], ["每天跑 5 km，每周骑 20 km。", "每周跑 5 km，每天骑 20 km。"], ["每天跑 5 km，感觉不错。", "跑 5 km，感觉不错。"], ["| 每天 | 5 km |", "| 每周 | 5 km |"]].filter(([o, n]) => !why(o, n)), []);
  eq("the same said in other words: an ordinary change", [["苹果每公斤 10 元，很新鲜。", "苹果每公斤 10 元，特别新鲜。"], ["每天跑 5 km，很累。", "每天跑 5 km，有点累。"], ["每星期跑 5 km，很累。", "每周跑 5 km，很累。"]].filter(([o, n]) => why(o, n)), []);
  const long = "每天跑 5 km，每周骑 20 km。\n".repeat(400), t = performance.now(), x = changesOf(long, long.replace("每天跑", "每周跑")).changes, took = performance.now() - t;
  console.log(`  (12,000 characters: ${Math.round(took)} ms)`);
  fast("a long text is looked at line by line", took < 1500);
  eq("…and found there too", x.map(c => c.why), [["数字"]]);
}

// 0.5.5: a source put behind a sentence of yours is the only thing that is new, also when it is longer than the sentence
{
  const old = "热水加盖以后降温少得多。", src = "（[[8834021.pdf#page=13|Smith 2021，第 13 页]]）", c = changesOf(old, old.replace("。", src + "。"));
  eq("only what was put in", [c.whole, c.changes.map(x => [x.old, x.insert])], [false, [["", src]]]);
}
