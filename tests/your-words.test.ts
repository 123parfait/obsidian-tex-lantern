// Real Claude Code, 12-26: sentences with a hole where a tag stood, and your own words called 没有依据.
import { eq } from "./harness";
import { citeRules, hideTags, readTags } from "../src/context/cite";
import { yourWords } from "../src/core/your-words";
import { readRound, roundOut } from "../src/discuss/round-format";
import { partsOf, wholeKind } from "../src/editor/source-marks";
import { wholeWords } from "../src/editor/source-rows";
import { pickItems } from "../src/tasks/pick";
import { setup, tick } from "./task-kit";

const s = (q: string) => `<src n="1">${q}</src>`, text = (r: string) => readTags(r).text;
eq("the words come back where a sentence stops short", [text(`山雨那一段写的是：${s("豆子叫山雨。")}`), text(`本次的记录是${s("粉 15 g")}。`), text(`写的是「${s("粉 15 g")}」。`), text(`The note says ${s("dose 15 g")}. Next`), text(`原来是：${s("粉 15 g")}${s("水 240 g")}`), text(`记录是：\n${s("| 粉 | 15 g |")}\n\n下一段`)],
  ["山雨那一段写的是：「豆子叫山雨。」", "本次的记录是「粉 15 g」。", "写的是「粉 15 g」。", "The note says “dose 15 g”. Next", "原来是：「粉 15 g」、「水 240 g」", "记录是：\n粉, 15 g\n\n下一段"]);
eq("the same words in another sentence are not enough (retest 12-26)", [text(`那一段写的是：${s("粉 15 g，水 240 g。")}\n\n本次的记录是${s("粉 15 g，水 240 g。")}。`), text(`粉 15 g。本次的记录是${s("粉 15 g")}。`), text(`本次的记录是**${s("粉 15 g")}**。`), text(`原文如下：\n${s("粉 15 g")}\n\n粉 15 g`)],
  ["那一段写的是：「粉 15 g，水 240 g。」\n\n本次的记录是「粉 15 g，水 240 g」。", "粉 15 g。本次的记录是「粉 15 g」。", "本次的记录是**「粉 15 g」**。", "原文如下：\n\n粉 15 g"]);
eq("nothing twice, nothing where nothing is missing", [text(`豆子是山雨。${s("豆子叫山雨")}`), text(`比例：粉 15 g${s("粉 15 g")}`), text(`包括：${s("粉 15 g")}\n- 粉 15 g`), text(`数据如下：${s("水 240 g")}\n| x | y |`), text(`粉水比不是${s("粉 15 g")}。`), text(`这是危险行为${s("粉 15 g")}。`), text(`写的是：<guess/>`)],
  ["豆子是山雨。", "比例：粉 15 g", "包括：\n- 粉 15 g", "数据如下：\n| x | y |", "粉水比不是。", "这是危险行为。", "写的是："]);
{
  const raw = `段里写的是：${s("粉 15 g")}粉 15 g，水 240 g`, seen = Array.from({ length: raw.length + 1 }, (_, i) => hideTags(raw.slice(0, i)));
  eq("while it is written: never shown and taken back", seen.every((x, i) => !i || x.startsWith(seen[i - 1]) || seen[i - 1].endsWith("<")), true);
}
eq("AI is told that tags are not shown", [true, false].map(quick => /What stands inside a tag is not shown/.test(citeRules([{ kind: "note", name: "n", path: "n.md", text: "a" }], { quick }))), [true, true]);

const typed = "这次的水温高会不会更苦\n记一下，这次的豆子叫山雨\n店里没有晨雾\nThe beans are called Mountain Rain. How hot?";
eq("your words, as you typed them", ["豆子：山雨", "好的，记下了：豆子叫山雨。", "名字：山雨", "店里没有晨雾", "The beans are Mountain Rain."].map(a => yourWords(a, typed)[0]), ["这次的豆子叫山雨", "这次的豆子叫山雨", "这次的豆子叫山雨", "店里没有晨雾", "The beans are called Mountain Rain"]);
eq("not: what you only asked, a no made a yes, another name, words that say nothing", ["水温高会更苦。", "店里有晨雾", "豆子叫晨雾", "好的。", "先降一点再试。", "beans: hot"].flatMap(a => yourWords(a, typed)), []);

const NOTE = "# 记录\n\n豆子 15 g，明天再测一次。\n\n", wait = async () => { for (let i = 0; i < 8; i++) await tick(); };
await (async () => {
  const k = setup();
  k.notes.set("n.md", NOTE);
  const e = k.editor(NOTE, undefined, "n.md"), t = k.tasks.sendAt(e.view, NOTE.length, "记一下，这次的豆子叫山雨", true);
  if (typeof t === "string") throw new Error(t);
  const answer = async (a: string) => { k.sent[k.sent.length - 1].ok(a); await wait(); return k.tasks.talks.get(t.talk)!.rounds.slice(-1)[0]; };
  const r = await answer("豆子：山雨"), kind = wholeKind(r, pickItems(r.answer));
  eq("said under the answer in the words you typed", [kind, kind && wholeWords(kind, r)], ["yours", "「这次的豆子叫山雨」是你在这次讨论里说的；别的内容 AI 没说从哪来"]);
  eq("kept and read again it is the same", readRound(JSON.parse(JSON.stringify(roundOut(r))))?.marks, r.marks);
  k.tasks.followUp(e.view, t.talk, "豆子叫什么，用多少"); await wait();
  const m = await answer(`豆子叫山雨。\n\n用 15 g。${s("豆子 15 g，明天再测一次。")}\n\n先少放一点。`);
  eq("between parts that have a source: yours, sourced, nothing", partsOf(m, pickItems(m.answer)).map(p => p.kind), ["yours", "source", "bare"]);
})();

// Real AI, 12-28: the sentence goes on after a colon that has only a tag behind it
eq("the words come back in the middle too", [text(`只给出了设置：${s("步长为 0.1 mm。")}并给出上限：${s("最多 40 次。")}这些都不是次数。`), text(`**结论：**${s("水温 92 ℃。")}这很高。`), text(`The note gives: ${s("The step was 0.1 mm.")} and nothing else.`)],
  ["只给出了设置：「步长为 0.1 mm」，并给出上限：「最多 40 次」，这些都不是次数。", "**结论：**「水温 92 ℃」，这很高。", "The note gives: “The step was 0.1 mm”, and nothing else."]);
eq("…not where they are said right after the tag, nor in a ratio", [text(`原文给出设置：${s("步长为 0.1 mm。")}步长是 0.1 mm。`), text(`结论：${s("加盖以后降温少得多")}加盖后降温少得多，可以推荐。`), text(`比例 1:${s("水温 92 ℃。")}3`)], ["原文给出设置：步长是 0.1 mm。", "结论：加盖后降温少得多，可以推荐。", "比例 1:3"]);
