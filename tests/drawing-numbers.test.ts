// 0.5.5 on the user's bottom line of 12-24 (nothing made up gets into a note as if it were true): the numbers of
// drawings and of AI's changes are compared too, and what stands in the note where one was found nowhere.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { retag } from "../src/context/cite";
import { numbersInDrawings } from "../src/core/drawing-numbers";
import type { Mark } from "../src/core/source";
import { checkAnswer, piecesWithTags } from "../src/services/answer-check";
import { badNumbers, forNote, otherNumbers, splitUnder, underAfter } from "../src/discuss/to-note";

const fence = (code: string, kind = "mermaid") => "```" + kind + "\n" + code + "\n```";
const seen = (md: string) => numbersInDrawings(md).map(n => (n.data ? "=" : "") + n.text);
eq("flowchart: words of boxes and lines, not ids or styles", seen(fence("flowchart TD\n  A5[加热到 92 °C] -->|等 3 分钟| B2(冷却)\n  style A5 stroke-width:4 px\n  %% 88 °C")), ["92 °C", "3 分钟"]);
eq("two boxes never join into one number", seen(fence("flowchart TD\n  A[第一杯 5] --> B[分钟]")), []);
eq("a chart: its bars are data, the range of its axis is not", seen(fence('xychart-beta\n  title "放 10 分钟后"\n  x-axis ["纸杯", "玻璃杯"]\n  y-axis "温度" 0 --> 100\n  bar [68, -7.5]')), ["10 分钟", "=68", "=-7.5"]);
eq("a pie, a flow of amounts", [seen(fence('pie title 用时\n  "写 2 小时" : 45\n  "读" : 55')), seen(fence("sankey-beta\n\n水,杯子,12.5"))], [["2 小时", "=45", "=55"], ["=12.5"]]);
eq("a progress chart: names only, its days are a plan", seen(fence("gantt\n  dateFormat YYYY-MM-DD\n  section 实验\n  加热 80 °C :a, 2027-03-01, 14d")), ["80 °C"]);
eq("a sketch: its words, never where they stand", seen(fence('<svg viewBox="0 0 400 300"><text x="10" y="20 ">真空层 3 mm</text><rect width="50" height="9"/></svg>', "svg")), ["3 mm"]);
eq("no drawing: nothing", seen("```js\nlet a = 5; // 5 mm\n```\n\n| a | 5 mm |"), []);

const mark = (answer: string, ...words: string[]): Mark[] => words.map(w => ({ from: answer.indexOf(w), to: answer.indexOf(w) + w.length, is: "number" }));
const round = (answer: string, ...words: string[]) => ({ answer, marks: mark(answer, ...words) });
const f = round("先加热。\n\n" + fence("flowchart TD\n  A[加热到 92 °C] --> B[等 3 分钟]"), "92 °C");
eq("in a box: the drawing stays whole, a line right under it says so", forNote(f.answer, f), f.answer + "\n\n〔待查〕 图里的 92 °C 没有找到出处");
eq("only the drawing taken: the same", forNote(f.answer.slice(6), f), f.answer.slice(6) + "\n\n〔待查〕 图里的 92 °C 没有找到出处");
eq("said as in a drawing: not looked for in the words", badNumbers(round("水 92 °C。" + "\n\n" + fence("flowchart TD\n  A[到 88 °C]"), "88 °C")), [{ text: "88 °C", nth: 0, mark: { from: 40, to: 45, is: "number" }, drawn: true }]);
const c = round(fence('xychart-beta\n  x-axis ["纸杯", "玻璃杯"]\n  bar [68, 73]') + "\n\n玻璃杯慢。", "68", "73"), put = forNote(c.answer, c);
eq("the bars of a chart: drawn as they are, a line right under it says so", put, c.answer.replace("```\n\n玻", "```\n\n〔待查〕 图里的 68、73 没有找到出处\n\n玻"));
const alone = round(fence("xychart-beta\n  bar [68]"), "68"), s = splitUnder(forNote(alone.answer, alone));
eq("…such a line of before 0.5.5 too", splitUnder(alone.answer + "\n\n[数字待查] 图里的 68 没有找到出处").text, alone.answer);
eq("…and it can be taken apart from the drawing again", [s.text, s.under], [alone.answer, "〔待查〕 图里的 68 没有找到出处"]);
eq("…and found in the note", [underAfter("\n\n" + s.under + "\n\n后文"), underAfter("\n\n后文")], [s.under!.length + 2, 0]);
eq("tags after a drawing that was cleaned stay after it", retag([{ kind: "known", text: "", at: 2 }, { kind: "known", text: "", at: 9 }], "前言 abcdefg", "前言 abc"), [{ kind: "known", text: "", at: 2 }, { kind: "known", text: "", at: 5 }]);

// in the editor: AI's change of a thing in the note
const change = async (thing: string, request: string, answer: string) => {
  const doc = "前文\n\n" + thing + "\n\n后文", at = doc.indexOf(thing), k = setup(), e = k.editor(doc, 0);
  k.tasks.sendAt(e.view, at + thing.length, request, false, undefined, { from: at, to: at + thing.length }); await tick();
  k.sent[0].ok(answer); for (let i = 0; i < 4; i++) await tick();
  e.moveTo(at + thing.length);
  const g = e.ghost; e.tab();
  return { warns: g?.taskUi?.warns ?? [], doc: e.doc.slice(at, e.doc.indexOf("\n\n后文")), whole: e.doc };
};
await (async () => {
  const t = "| 杯子 | 开始 |\n|---|---|\n| 纸杯 | 90 |";
  eq("table: a number you typed is yours, without a unit too", (await change(t, "把 90 改成 85", t.replace("90", "85"))).doc, t.replace("90", "85"));
  // (0.5.3, user 12-27: in a change of your own text a number is never taken out; one from nowhere is said in orange under it)
  const n = await change(t, "加一行玻璃杯", t + "\n| 玻璃杯 | 73 |");
  eq("table: one from nowhere stays, and is said", [n.doc, n.warns], [t + "\n| 玻璃杯 | 73 |", ["你原文里没有 73"]]);
  eq("table: one that was worked out, and says how", (await change(t + "\n| 瓷杯 | 80 |", "加一行平均", t + "\n| 瓷杯 | 80 |\n| 平均 | 85 |\n<calc>(90+80)/2 = 85</calc>")).doc, t + "\n| 瓷杯 | 80 |\n| 平均 | 85 |");
  const flow = fence("flowchart TD\n  A[倒水] --> B[记温度]");
  const f7 = await change(flow, "中间加一步", flow.replace("--> B", "--> N[等 7 分钟] --> B"));
  eq("flowchart: the same for a new box", [f7.doc.includes("N[等 7 分钟]"), f7.warns], [true, ["你原文里没有 7 分钟"]]);
  const pie = fence('pie\n  "写" : 40\n  "读" : 60'), p = await change(pie, "加上画图", pie.replace('"读" : 60', '"读" : 35\n  "画图" : 25'));
  eq("chart: the drawing whole, said before it goes in", [p.doc, p.warns], [pie.replace('"读" : 60', '"读" : 35\n  "画图" : 25'), ["你原文里没有 35、25"]]);
})();

// numbers a note gives without a unit are enough for a chart; where something stands in a sketch says nothing
{
  const wrong = (text: string, answer: string) => checkAnswer(piecesWithTags(answer, []), { sent: [{ kind: "note", here: true, path: "a.md", name: "a", text }], said: "画出来" }).marks.filter(m => m.is === "number").map(m => answer.slice(m.from, m.to));
  const bars = (...n: number[]) => fence(`xychart-beta\n  bar [${n.join(", ")}]`);
  eq("a chart from pasted numbers: they are there", wrong("纸杯 68，玻璃杯 73", bars(68, 73, 79)), ["79"]);
  // The rule of 0.5.3 for sentences holds in a drawing: a number of another sentence than the one AI quoted is said, not passed as compared
  const text = "上午玻璃杯 92 ℃。\n\n下午玻璃杯 88 ℃。", flow = fence("flowchart TD\n  A[下午 92 ℃] --> B[倒掉]"), r = checkAnswer(piecesWithTags(flow, [{ kind: "src", n: 1, text: "下午玻璃杯 88 ℃。", at: 1 }]), { sent: [{ kind: "note", here: true, path: "a.md", name: "a", text }], said: "画出来" });
  const o = r.marks.find(m => m.is === "other");
  eq("a box with the morning's number, said of the afternoon: told, and where it stands; not asked again for a drawing", [o && flow.slice(o.from, o.to), o?.ids?.map(i => r.cited[i - 1].quote), r.wrong.length, otherNumbers({ answer: flow, marks: r.marks }).map(x => [x.text, x.drawn])], ["92 ℃", ["上午玻璃杯 92 ℃。"], 0, [["92 ℃", true]]]);
  eq("a coordinate is no source", wrong(fence('<svg viewBox="0 0 400 300"><rect x="68" width="50"/></svg>', "svg"), bars(68)), ["68"]);
}
