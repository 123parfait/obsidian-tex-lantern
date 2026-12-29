// A table, a list or a diagram that AI wrote for a place inside a line of text gets lines of its own (found on the
// phone layout of a real Obsidian, 12-25: "小明 90，小红 85。| 姓名 | 分数 |" was no table).
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { blockGap } from "../src/core/block-gap";
import { untouchedAnswer } from "../src/editor/talk-anchors";

const TABLE = "| 姓名 | 分数 |\n|---|---|\n| 小明 | 90 |", FLOW = "```mermaid\nflowchart TD\n  A --> B\n```";
const gap = (text: string, before = "", after = "", prev: string | null = null, next: string | null = null) => { const g = blockGap(text, { before, after, prev, next }); return [g.lead, g.tail]; };

eq("after words: a block starts below, one line free", [TABLE, FLOW, "$$\nx\n$$", "- 甲\n- 乙", "1. 甲", "> 引用", "## 标题"].map(t => gap(t, "成绩如下。")[0]), Array(7).fill("\n\n"));
eq("words, a formula in a sentence, bold words, a number: they go on in the line", ["好的。", "$x$ 是速度", "**重点**在这里", "3.5 米", "-5 度", "#标签"].map(t => gap(t, "如下：")), Array(6).fill(["", ""]));
eq("words after the cursor go below a block", [gap(TABLE, "前", "后"), gap(FLOW, "", "后"), gap("一句话", "前", "后"), gap("先说一句：\n\n" + TABLE, "前", "后")], [["\n\n", "\n\n"], ["", "\n\n"], ["", ""], ["", "\n\n"]]);
eq("on an empty line only a table needs a free line to its neighbours", [gap(TABLE, "", "", "上一行", "下一行"), gap(TABLE, "", "", "", ""), gap("- 甲", "", "", "上一行", "下一行")], [["\n", "\n"], ["", ""], ["", ""]]);
eq("an empty list item, to-do or quote, a cell: it belongs there", ["- ", "1. ", "- [ ] ", "> ", "> - ", "| 甲 | "].map(b => gap("- 乙", b)[0]), Array(6).fill(""));

await (async () => {
  for (const [name, answer] of [["a table", TABLE], ["a diagram", FLOW]]) {
    const k = setup(), e = k.editor("小明 90，小红 85。", 12);
    e.moveTo(e.doc.length); e.type(";;做成表 thing"); e.tab(); await tick();
    k.sent[0].ok(answer); await tick();
    e.moveTo(e.marks[0].to); e.tab(); await tick();
    const want = "小明 90，小红 85。\n\n" + answer;
    eq(`;; after words, ${name}: on lines of its own`, e.doc.trimEnd(), want);
    eq("…what counts as the answer is the answer alone", e.anchors.map(a => e.doc.slice(a.from, a.to)), [answer]);
    eq("…also for a change of it later", !!untouchedAnswer(e.v.state, e.anchors[0].talk, k.tasks.talks.get(e.anchors[0].talk)!.rounds), true);
    e.undo(); await tick();
    eq("…one undo takes the added lines too", e.doc, "小明 90，小红 85。;;做成表 thing");
    e.redo(); await tick(); eq("…a redo brings them back", [e.doc.trimEnd(), e.anchors.map(a => e.doc.slice(a.from, a.to))], [want, [answer]]);
  }
  const k = setup(), e = k.editor("想清楚。", 4);
  e.type(";;;画图 thing"); e.tab(); await tick(); k.sent[0].ok(FLOW); await tick();
  const talk = k.tasks.board.list()[0].talk;
  k.tasks.put(e.v as never, talk);
  eq(";;; put into the note after words: the same", [e.doc, e.anchors.map(a => e.doc.slice(a.from, a.to))], ["想清楚。\n\n" + FLOW, [FLOW]]);
})();
eq("0.5.5: a line under a drawing that names its numbers from nowhere is not the start of your sentence", [gap(FLOW + "\n\n这些数字没有来源：90", "前。", "后。"), gap("看图：\n\n" + FLOW + "\n\n就这样", "", "后。"), gap("用 ``` 包起来", "", "后。")], [["\n\n", "\n\n"], ["", "\n\n"], ["", ""]]);
