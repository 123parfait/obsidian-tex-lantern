// 0.5.3, the user's bottom line: a number AI wrote that was found nowhere never gets into a note as if it were true (since 0.5.5 it stays, with 〔待查〕 after it),
// whatever way the answer takes; and an answer that went in that way is found again, undone and replaced like any other.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import type { Mark } from "../src/core/source";
import { asPut, badNumbers, forNote } from "../src/discuss/to-note";
import type { FoundPart } from "../src/context/find-parts";
import { pastAct, pastRows, talkNoteText } from "../src/services/note-talks";
import { talkBlockHost } from "../src/services/task-hosts";

const mark = (answer: string, ...words: string[]): Mark[] => words.map(w => ({ from: answer.indexOf(w), to: answer.indexOf(w) + w.length, is: "number" }));
const round = (answer: string, ...words: string[]) => ({ answer, marks: mark(answer, ...words) });

{
  const r = round("手冲 20.1%，法压 18.9%。另一次 18.9% 是记的。", "18.9%");
  eq("whole answer: only the number that was marked", forNote(r.answer, r), "手冲 20.1%，法压 18.9%〔待查〕。另一次 18.9% 是记的。");
  eq("which one it is: the first of the same ones", badNumbers(r).map(b => [b.text, b.nth]), [["18.9%", 0]]);
  eq("a part of it: the same number there", [forNote("法压 18.9%。", r), forNote("手冲 20.1%，", r), forNote("**18.9** %", r)], ["法压 18.9%〔待查〕。", "手冲 20.1%，", "**18.9** %〔待查〕"]);
  eq("you changed the number yourself: yours stays", forNote("法压 18.7%。", r), "法压 18.7%。");
  eq("nothing marked, or never compared: as it is", [forNote("法压 18.9%。", { answer: "法压 18.9%。" }), forNote("法压 18.9%。", { answer: "法压 18.9%。", marks: [] })], ["法压 18.9%。", "法压 18.9%。"]);
  const t = round("| 方法 | 萃取率（%） |\n|---|---|\n| 手冲 | 20.1 |\n| 法压 | 18.9 |", "18.9");
  eq("a table: the cell; one row of it; the cell alone", [forNote(t.answer, t).split("\n")[3], forNote("| 法压 | 18.9 |", t), forNote("18.9", t), forNote("| 手冲 | 20.1 |", t)], ["| 法压 | 18.9〔待查〕 |", "| 法压 | 18.9〔待查〕 |", "18.9〔待查〕", "| 手冲 | 20.1 |"]);
  const l = round("温度 91 °C(偏低)，18.9%: 不高。", "91 °C", "18.9%");
  eq("brackets and a colon after it", forNote(l.answer, l), "温度 91 °C〔待查〕(偏低)，18.9%〔待查〕: 不高。");
  const m = round("萃取率 $E = 18.9\\,\\%$ 左右。", "18.9\\,\\%");
  eq("inside a formula: as words there", forNote(m.answer, m), "萃取率 $E = 18.9\\,\\%\\text{〔待查〕}$ 左右。");
  eq("as put in: without the empty lines around it", asPut(round("\n法压 18.9%。\n\n", "18.9%")), "法压 18.9%〔待查〕。");
  const k = round("见 [[第 3 组 18.9%]] 和 `x = 18.9%`，18.9%〔待查〕。", "18.9%"), kk = { answer: k.answer, marks: [...k.answer.matchAll(/18\.9%/g)].map(m => ({ from: m.index, to: m.index + 5, is: "number" })) };
  eq("after a link and after code, never in them; and never twice", forNote(kk.answer, kk), "见 [[第 3 组 18.9%]]〔待查〕 和 `x = 18.9%`〔待查〕，18.9%〔待查〕。");
  const u = { answer: "每周用粉 165 g，下午水温 92 ℃。", marks: [{ from: 0, to: 2, is: "soft", use: "这 5 天" }, { from: 16, to: 20, is: "other", use: "88 ℃" }] };
  eq("what you took in its place goes in, in the whole answer and in a part of it", [forNote(u.answer, u), forNote("下午水温 92 ℃。", u), forNote("下午的水温是 92 ℃", u)], ["这 5 天用粉 165 g，下午水温 88 ℃。", "下午水温 88 ℃。", "下午的水温是 88 ℃"]);
  eq("a mark that does not fit the text (a damaged record): left alone", forNote("abc", { answer: "abc", marks: [{ from: 2, to: 90, is: "number" }, { from: -1, to: 2, is: "number" }] }), "abc");
}

const HERE = "想比较手冲和法压壶。\n\n", part: FoundPart = { key: "法压.md#四月", path: "法压.md", name: "法压", heading: "四月", text: "法压壶四分钟，萃取率 18.6%。", snippet: "", terms: [] };
const BAD = "法压壶萃取率 18.9%。";
const start = async (deep: boolean, answer = BAD, request = "法压怎么样") => {
  const k = setup();
  await k.tasks.loadHistory();
  k.notes.set("法压.md", "## 四月\n\n法压壶四分钟，萃取率 18.6%。\n");
  const e = k.editor(HERE, undefined, "咖啡.md"), t = k.tasks.sendAt(e.view, HERE.length, request, deep, undefined, undefined, { found: [part] });
  if (typeof t === "string") throw new Error(t);
  const wait = async () => { for (let i = 0; i < 6; i++) await tick(); };
  await wait();
  k.sent[0].ok(answer); await wait();
  k.sent[1]?.ok("好的"); await wait();
  return { ...k, e, t, wait, box: talkBlockHost(k.tasks) };
};
const PUT = "法压壶萃取率 18.9%〔待查〕。";

await (async () => {
  const { e, tasks, t, taken } = await start(false);
  e.moveTo(HERE.length);
  const g = e.ghost;
  eq(";; its gray text is what goes in; what AI wrote is kept with the reason", [g?.insert, g?.taskUi?.rests?.answer, g?.taskUi?.rests?.marks?.map(m => m.is)], [PUT, BAD, ["number"]]);
  eq(";; never learned as an answer to give again without AI", g?.learnAs, undefined);
  e.tab();
  eq(";; Tab: the note gets 〔待查〕", [e.doc, taken.length], [HERE + PUT, 1]);
  eq("…and its discussion stands on it", e.anchors.map(a => e.doc.slice(a.from, a.to)), [PUT]);
  e.undo(); await tick();
  eq("Ctrl+Z: the note as it was, the answer waits again", [e.doc, tasks.board.get(t.id)?.state], [HERE, "ready"]);
  e.redo(); await tick();
  eq("Ctrl+Y: in again", [e.doc, e.anchors.length], [HERE + PUT, 1]);
})();

await (async () => {
  const { e, tasks, t, box, sent, wait } = await start(true);
  eq(";;; the discussion keeps the answer as it came", tasks.desk.view(t.talk).rounds[0].answer, BAD);
  eq("放进笔记: the whole answer", [box.insert(e.view, t.talk), e.doc.includes(PUT)], [true, true]);
  await wait();
  // Another round takes the place of an answer you did not change, also when it went in with 〔待查〕
  box.followUp(e.view, t.talk, "再说一次"); await wait();
  sent[sent.length - 1].ok("法压壶萃取率偏低。<guess/>"); await wait();
  eq("the next round takes its place", [box.insert(e.view, t.talk), e.doc.includes("待查"), (e.doc.match(/法压壶萃取率/g) ?? []).length], [true, false, 1]);
  e.undo();
  eq("Ctrl+Z: the one before", [e.doc.includes(PUT), (e.doc.match(/法压壶萃取率/g) ?? []).length], [true, 1]);
})();

await (async () => {
  const a = await start(true, "第一句没有数。\n\n" + BAD + "最后一句。");
  eq("sentences picked: the same rule", [a.box.insert(a.e.view, a.t.talk, 0, BAD + "最后一句。"), a.e.doc.includes(PUT + "最后一句。"), a.e.doc.includes("第一句")], [true, true, false]);
  const b = await start(true);
  b.box.insert(b.e.view, b.t.talk); await b.tasks.history.flush(); await b.wait();
  const doc = b.e.doc, two = setup();
  two.hist.text = b.hist.text;
  await two.tasks.loadHistory();
  const e = two.editor(doc, 0, "咖啡.md");
  await b.wait();
  eq("after a restart: the discussion is found by the text that went in, with what it rests on", [two.tasks.talks.size, e.anchors.map(x => doc.slice(x.from, x.to)), two.tasks.desk.view(e.anchors[0]?.talk).rounds[0]?.marks?.some(m => m.is === "number")], [1, [PUT], true]);
})();

await (async () => {
  const { e, tasks, wait } = await start(true), d = { noteOf: () => "咖啡.md" };
  const row = pastRows(tasks, e.v.state, "咖啡.md")[0];
  eq("the list of discussions: its answer into the note", [pastAct(tasks, d, e.view, row, "answer"), e.doc.includes(PUT)], [true, true]);
  await wait();
  eq("saved as a note: the same", [talkNoteText([{ request: "q", answer: BAD, taken: false, marks: mark(BAD, "18.9%") }], "", 0).includes(PUT)], [true]);
})();

await (async () => {
  // The note was changed while it was closed: what is kept to bring back follows the same rule
  const { e, tasks, editor, wait } = await start(false);
  tasks.detach(e.view);
  const back = editor("全都改了。", undefined, "咖啡.md"); await wait();
  tasks.bringBack(back.view);
  eq("brought back after its place was lost: the same", [tasks.kept.all().map(x => x.answer), back.ghost?.insert], [[PUT], PUT]);
})();

await (async () => {
  // A number you asked for is yours, also without its unit (12-25: the 85 of "把 90 改成 85" went in as [数字待查])
  const table = "| 做法 | 水温（℃） | 分数 |\n|---|---|---|\n| 法压 | 85 | 7 |", { e, tasks, t, box, sent, wait } = await start(true, table, "做成表格，水温把 90 改成 85，分数 7");
  eq("a table with the numbers you typed: as it came", [sent.length, box.insert(e.view, t.talk), e.doc.includes("| 法压 | 85 | 7 |")], [1, true, true]);
  await wait();
  box.followUp(e.view, t.talk, "加一行手冲，水温 92"); await wait();
  sent[sent.length - 1].ok(table + "\n| 手冲 | 92 | 8 |"); await wait();
  sent[sent.length - 1].ok("好的"); await wait();
  const r = tasks.desk.view(t.talk).rounds[1];
  eq("asked further: what you typed before still counts, a made-up one does not", badNumbers(r).map(b => b.text), ["8"]);
})();
