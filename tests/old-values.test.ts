// Values you changed later in a discussion (core/old-values.ts): which ones do not hold any more, and which are left alone.
import { eq } from "./harness";
import { numbersIn } from "../src/core/numbers";
import { piecesWithTags, checkAnswer } from "../src/services/answer-check";
import { changedValuesOf } from "../src/discuss/changed-values";
import { changedValues } from "../src/context/earlier";
import { calledOld, changedIn, replacedBy, replacedIn, withoutEchoes } from "../src/core/old-values";

const gone = (...said: string[]) => replacedIn(said).map(g => `${g.old.value}${g.old.unit ?? ""}→${g.now}@${g.by}`);

eq("changed with the new value alone, the same words", gone("水温 95 ℃，每杯 240 mL", "不对，水温改成 90 ℃"), ["95°C→90 ℃@1"]);
eq("both named", gone("水温 95 ℃", "把 95 ℃ 改成 90 ℃"), ["95°C→90 ℃@1"]);
eq("one unit for both", gone("水温 95 ℃", "把水温 95 改成 90 ℃"), ["95°C→90 ℃@1"]);
eq("不是 … 是 …", gone("泡 4 分钟", "不是 4 分钟，是 3 分钟"), ["4min→3 分钟@1"]);
eq("… 而不是 …", gone("用 90 ℃ 而不是 95 ℃"), ["95°C→90 ℃@0"]);
eq("English", [gone("Water at 95 °C.", "Change the water to 90 °C."), gone("Use 90 °C instead of 95 °C."), gone("change 95 °C to 90 °C")], [["95°C→90 °C@1"], ["95°C→90 °C@0"], ["95°C→90 °C@0"]]);
eq("put right in the next sentence", gone("水温 95 ℃", "我说错了。水温是 90 ℃"), ["95°C→90 ℃@1"]);
eq("no words, one value of that unit", gone("水温 95 ℃", "不对，改成 90 ℃"), ["95°C→90 ℃@1"]);
eq("no words, two values of that unit: not told", gone("水温 95 ℃，室温 25 ℃", "不对，改成 90 ℃"), []);
eq("other words: left alone", gone("室温 25 ℃", "水温改成 90 ℃"), []);
eq("said without putting anything right: both stand", gone("水温 95 ℃", "第二组水温 90 ℃"), []);
eq("only asked: nothing changes", gone("水温 95 ℃", "水温改成 90 ℃ 可以吗？"), []);
eq("given in the sentence that asks for an amount", gone("水温 95 ℃，要等多少分钟？", "水温改成 90 ℃"), ["95°C→90 ℃@1"]);
eq("…put right in one, said so", gone("水温 95 ℃", "更正：水温改为 90 ℃，要等多少分钟？"), ["95°C→90 ℃@1"]);
eq("…only thought of, or only asked: nothing changes", [gone("水温 95 ℃", "水温改成 90 ℃，要等多少分钟？"), gone("水温 95 ℃", "如果水温不对，应该是 90 ℃，要等多少分钟？"), gone("水温 95 ℃", "水温改成 90 ℃，可以吗？"), gone("水温 95 ℃", "水温改成多少，90 ℃ 吗？")], [[], [], [], []]);
eq("…and no reminder for another value in it", changedIn(["水温 95 ℃", "水温 90 ℃，要等多少分钟？"]).maybe, []);
eq("changed back", gone("水温 95 ℃", "水温改成 90 ℃", "水温还是改回 95 ℃"), ["90°C→95 ℃@2"]);
eq("changed twice", gone("水温 95 ℃", "水温改成 92 ℃", "水温改成 90 ℃"), ["95°C→92 ℃@1", "92°C→90 ℃@2"]);
eq("the same number for something else: told by its name", gone("水温 95 ℃", "烤箱温度 95 ℃", "水温改成 90 ℃"), ["95°C→90 ℃@2"]);
eq("…with no name of its own: not told", gone("水温 95 ℃", "水温改成 90 ℃", "预热 95 ℃，水温 95 ℃ 都行"), []);
eq("how many of something is no value", gone("画 3 个框", "改成 4 个框"), []);

const g = replacedIn(["水温 95 ℃", "水温改成 90 ℃"]), num = (s: string) => numbersIn(s)[0];
eq("found in an answer", [!!replacedBy(num("倒入 95 ℃ 的热水"), "", g), !!replacedBy(num("倒入 90 ℃ 的热水"), "", g)], [true, false]);
eq("called the old one", [calledOld("原来是 95 ℃。", g[0]), calledOld("水温从 95 ℃ 改成了 90 ℃。", g[0]), calledOld("倒入 95 ℃ 的热水。", g[0]), calledOld("倒水之前加热到 95 ℃。", g[0])], [true, true, false, false]);

const claimed = numbersIn("93 ℃");
eq("asked back: not yours", withoutEchoes("是 93 ℃ 吗？那就写进去", claimed).includes("93"), false);
eq("said: yours", withoutEchoes("就用 93 ℃。", claimed), "就用 93 ℃。");
eq("a number AI did not say stays, asked or not", withoutEchoes("85 ℃ 可以吗？", claimed), "85 ℃ 可以吗？");

// ---- user 12-26: which one was put right --------------------------------------------------------------------------------
const maybe = (...said: string[]) => changedIn(said).maybe.map(g => `${g.old.text}?${g.now}@${g.by}`), bad = (answer: string, said: string[], sent = "") => {
  const { gone, maybe } = changedIn(said), c = checkAnswer(piecesWithTags(answer, []), { sent: sent ? [{ name: "n", path: "n.md", text: sent, kind: "note" }] : [], said: said.join("\n"), gone, maybe });
  return [c.marks.filter(m => m.is === "number").map(m => answer.slice(m.from, m.to)), c.maybe.map(m => answer.slice(m.from, m.to))];
};
const CUPS = ["A 杯 73 ℃", "B 杯 71 ℃", "B 杯测错了，改成 75 ℃"];
eq("only B is put right: A stays as it is", [gone(...CUPS), bad("A 杯 73 ℃，B 杯 71 ℃。", CUPS), bad("A 杯 73 ℃，B 杯 75 ℃。", CUPS)], [["71°C→75 ℃@2"], [["71 ℃"], []], [[], []]]);
eq("…said the other way round, and A put right after it", [gone("B 杯 71 ℃", "A 杯 73 ℃", "B 杯改成 75 ℃"), gone(...CUPS, "A 杯也改成 74 ℃")], [["71°C→75 ℃@2"], ["71°C→75 ℃@2", "73°C→74 ℃@3"]]);
eq("both had the same number: told by the name before it, also in a table", [bad("A 杯 73 ℃，B 杯 73 ℃。", ["A 杯 73 ℃", "B 杯 73 ℃", "B 杯错了，改成 75 ℃"])[0], bad("| 杯子 | 温度 |\n| --- | --- |\n| A | 73 ℃ |\n| B | 73 ℃ |", ["A 杯 73 ℃", "B 杯 73 ℃", "B 杯错了，改成 75 ℃"])[0]], [["73 ℃"], ["73 ℃"]]);
eq("names instead of letters", gone("红茶水温 95 ℃", "绿茶水温 80 ℃", "红茶水温改成 92 ℃"), ["95°C→92 ℃@2"]);
eq("put right without saying which: both only to be looked at", [gone("红茶 95 ℃，绿茶 80 ℃", "改成 85 ℃"), maybe("红茶 95 ℃，绿茶 80 ℃", "改成 85 ℃")], [[], ["95 ℃?85 ℃@1", "80 ℃?85 ℃@1"]]);
eq("said again with another value: to be looked at, not wrong", [gone("水温 95 ℃", "水温是 90 ℃"), bad("水温 95 ℃。", ["水温 95 ℃", "水温是 90 ℃"]), bad("水温 95 ℃，后来是 90 ℃。", ["水温 95 ℃", "水温是 90 ℃"])], [[], [[], ["95 ℃"]], [[], []]]);
eq("something else, more of it, a limit: nothing is said", [maybe("早上温度 20 ℃", "晚上温度 25 ℃"), maybe("茶叶 3 g", "茶叶再加 2 g"), maybe("水温 95 ℃", "水温不超过 98 ℃"), maybe("A 杯 73 ℃", "B 杯 71 ℃")], [[], [], [], []]);
eq("one the note still has is the note's: nothing is said", bad("水温 95 ℃。", ["水温 95 ℃", "水温是 90 ℃"], "水温 95 ℃。"), [[], []]);
// a result worked out from a value that was replaced
const SUMS = [{ request: "茶叶 120 g" }, { request: "翻倍呢", marks: [{ from: 0, to: 1, is: "sum", sums: ["120 g × 2 = 240 g"] }] }], calc = (asked: string, more: typeof SUMS = []) => changedValuesOf([...SUMS, ...more], asked).gone.map(g => [g.old.text.trim(), g.calc ?? "", g.now]);
eq("120 g is replaced: 240 g does not hold either", calc("茶叶改成 160 g"), [["120 g", "", "160 g"], ["240 g", "120 g", "160 g"]]);
eq("…worked out anew since, or said by you: it holds", [calc("再写一句", [{ request: "茶叶改成 160 g" }, { request: "再算", marks: [{ from: 0, to: 1, is: "sum", sums: ["160 g + 80 g = 240 g"] }] }]).length, calc("茶叶改成 160 g，总共还是 240 g").length], [1, 1]);
eq("nothing was replaced: nothing said", calc("写一段"), []);
eq("AI is told", [changedValues([{ was: "240 g", now: "160 g", round: 3, calc: "120 g" }]).includes("240 g (from 120 g, now 160 g)"), changedValues([{ was: "73 ℃", now: "75 ℃", round: 3, of: "B" }]).includes("73 ℃ (for B only) is now 75 ℃"), changedValues([], [{ was: "95 ℃", now: "90 ℃", round: 2 }]).includes("say in one short sentence that both were given")], [true, true, true]);
