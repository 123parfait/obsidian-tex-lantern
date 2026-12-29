// 0.5.5, user 12-26: a table or a flowchart changed again and again keeps what you changed by hand, and the discussion
// stays with it through what people do to a note: copy, cut and paste, delete and undo, split, edit while AI writes.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { flowHands, tableHands } from "../src/core/hand-changes";
import { mergeFlow } from "../src/core/flow";
import { mergeTable, wholeTable } from "../src/core/table";
import { readRound, roundOut } from "../src/discuss/round-format";
import { changeOf, leaveChange, takeChange } from "../src/editor/change-review";
import { anchorTalk, unanchorTalk } from "../src/editor/talk-anchors";

(globalThis as unknown as { window: unknown }).window ??= globalThis;
type Kit = ReturnType<typeof setup>;
const many = async () => { for (let i = 0; i < 12; i++) await tick(); };
/** AI answers the newest request (and says the same again when it is asked to check itself). */
const reply = async (k: Kit, text: string) => { const n = k.sent.length; k.sent[n - 1].ok(text); await many(); if (k.sent.length > n) { k.sent[n].ok(text); await many(); } };

const T1 = "| 杯子 | 温度 | 用时 |\n| --- | --- | --- |\n| 甲 | 73.0 ℃ | 4.00 分钟 |\n| 乙 | 71.5 ℃ | 5.00 分钟 |";
const DATA = "甲 73.0 ℃，4.00 分钟；乙 71.5 ℃，5.00 分钟；误差 0.100 ℃ 和 0.200 ℃。";
const DOC = "记录：" + DATA + "\n\n" + T1 + "\n\n结束。\n";
/** `answer` stands in the note already, from discussion `talk`. */
function put(k: Kit, talk: number, doc = DOC, answer = T1, request = "做个表，保留三位有效数字") {
  const e = k.editor(doc), from = doc.indexOf(answer), to = from + answer.length;
  k.tasks.talks.answered(talk, "a.md", 1000, request, answer, { deep: true }); k.tasks.talks.taken(talk, 1000, answer);
  e.view.dispatch({ effects: anchorTalk.of({ talk, from, to }) });
  return { e, from, to };
}
const at = (e: ReturnType<Kit["editor"]>, talk: number) => e.anchors.filter(a => a.talk === talk).map(a => e.doc.slice(a.from, a.to));
const type = (e: ReturnType<Kit["editor"]>, was: string, now: string) => { const i = e.doc.indexOf(was, e.doc.indexOf("| 杯子")); e.view.dispatch({ changes: { from: i, to: i + was.length, insert: now }, userEvent: "input.type" }); };

// ---- where the discussion stays ------------------------------------------------------------------------------------
{
  const k = setup(), { e } = put(k, 70), end = e.doc.length;
  e.view.dispatch({ changes: { from: end, insert: "\n" + T1 + "\n" }, userEvent: "input.paste" });
  const i = e.doc.lastIndexOf("| 杯子"), t = k.tasks.sendAt(e.view, i + T1.length, "加一列", false, undefined, { from: i, to: i + T1.length });
  eq("a copy of the table: a discussion of its own", [typeof t !== "string" && t.talk !== 70, at(e, 70), e.anchors.length], [true, [T1], 1]);
}
{
  const k = setup(), { e, from, to } = put(k, 71);
  e.view.dispatch({ changes: { from, to }, selection: { anchor: from }, userEvent: "delete.cut" });
  eq("cut: it stands nowhere", at(e, 71), []);
  e.view.dispatch({ changes: { from: e.doc.length, insert: "\n" + T1 }, userEvent: "input.paste" });
  eq("pasted elsewhere in the note: the discussion went along", [at(e, 71), e.anchors[0]?.from > from], [[T1], true]);
  e.undo(); e.undo();
  eq("both undone: back where it was", [e.doc === DOC, at(e, 71)], [true, [T1]]);
  e.view.dispatch({ changes: [{ from, to: to + 2 }, { from: e.doc.length, insert: "\n" + T1 }], userEvent: "move.drop" });
  eq("dragged to another place: along as well", at(e, 71), [T1]);
}
{
  const k = setup(), doc = DOC + "\n" + T1 + "\n", { e, from, to } = put(k, 72, doc);
  e.view.dispatch({ changes: { from, to }, selection: { anchor: from }, userEvent: "delete.cut" });
  e.view.dispatch({ changes: { from: 0, insert: T1 + "\n\n" }, userEvent: "input.paste" });
  eq("two tables that are the same: not guessed by their words", at(e, 72), []);
}
await (async () => {
  const k = setup(); await k.tasks.loadHistory();
  const { e, from, to } = put(k, 73); k.tasks.attach(e.view); await k.tasks.history.flush();
  const key = k.tasks.history.keyOf(73)!;
  e.view.dispatch({ changes: { from, to }, selection: { anchor: from }, userEvent: "delete.selection" });
  await k.tasks.history.flush();
  const lost = k.tasks.history.store.get(key)?.lost;
  e.undo(); await many(); await k.tasks.history.flush();
  eq("deleted, kept as lost, then Ctrl+Z: the same discussion at the same table again", [lost, at(e, 73), k.tasks.history.keyOf(73) === key, !!k.tasks.history.store.get(key)?.lost], [true, [T1], true, false]);
  e.redo(); eq("Ctrl+Y: gone again", at(e, 73), []);
  e.undo(); const last = e.doc.indexOf("| 乙"); e.view.dispatch({ changes: { from: last - 1, to }, userEvent: "delete.selection" }); e.undo();
  eq("only the last row deleted, and undone: the whole table is its place", at(e, 73), [T1]);
  type(e, "73.0", "75.2"); e.view.dispatch({ effects: unanchorTalk.of(73) }); e.undo();
  eq("取消关联, then an older change undone: it is not put back there", at(e, 73), []);
})();
await (async () => {
  const k = setup(), { e } = put(k, 74), i = e.doc.indexOf("| 乙"), head = T1.split("\n").slice(0, 2).join("\n");
  e.view.dispatch({ changes: { from: i, insert: "\n" + head + "\n" }, userEvent: "input.type" });
  const a = e.doc.lastIndexOf("| 杯子"), b = e.doc.indexOf("\n\n结束"), t = k.tasks.sendAt(e.view, b, "加一列", false, undefined, { from: a, to: b });
  if (typeof t === "string") throw new Error(t);
  eq("one table made into two: neither takes the old discussion by itself", t.talk !== 74, true);
  await many(); await reply(k, e.doc.slice(a, b).split("\n").map((l, n) => l + [" 备注 |", " --- |", " 好 |"][n]).join("\n"));
  k.tasks.put(e.view, t.talk); takeChange(e.view);
  eq("…once one half has its own, the other half is the old one's", [at(e, 74).map(x => x.includes("甲") && !x.includes("乙")), at(e, t.talk).map(x => x.includes("乙") && x.includes("备注"))], [[true], [true]]);
})();

// ---- you change it while AI is writing ------------------------------------------------------------------------------
const more = T1.split("\n").map((l, i) => l + [" 误差 |", " --- |", " 0.100 ℃ |", " 0.200 ℃ |"][i]).join("\n");
await (async () => {
  const k = setup(), { e } = put(k, 75);
  k.tasks.followUp(e.view, 75, "加一列误差"); await many();
  type(e, "73.0", "75.2"); type(e, "\n| 乙", "\n| 丙 | 70.1 ℃ | 6.00 分钟 |\n| 乙");
  await reply(k, more); k.tasks.put(e.view, 75);
  const c = changeOf(e.view.state)!;
  eq("AI's answer from before your change: compared with what stands there now", [c.title, c.notes[0], c.notes[1]], ["新加 1 列", "AI 写的时候你又改过，这里按现在的内容重新比的", "你手动改过的 1 处保留你的"]);
  takeChange(e.view);
  const now = e.doc.slice(e.anchors[0].from, e.anchors[0].to);
  eq("your cell and your new row stay, AI's column is in, one table", [now.includes("| 甲 | 75.2 ℃ | 4.00 分钟 | 0.100 ℃ |"), now.includes("| 丙 | 70.1 ℃ | 6.00 分钟 |  |"), e.doc.match(/杯子/g)?.length], [true, true, 1]);
  k.tasks.followUp(e.view, 75, "把温度那列删掉"); await many();
  eq("the next question: AI gets the table as it stands now", [k.sent[k.sent.length - 1].prompt.includes("| 甲 | 75.2 ℃"), k.sent[k.sent.length - 1].prompt.includes("| 甲 | 73.0 ℃")], [true, false]);
})();
await (async () => {
  const k = setup(), { e } = put(k, 76);
  k.tasks.followUp(e.view, 76, "加一列误差"); await many();
  type(e, "\n| 乙 | 71.5 ℃ | 5.00 分钟 |", "");
  await reply(k, more); k.tasks.put(e.view, 76);
  eq("a row you took out meanwhile does not come back", [changeOf(e.view.state)?.notes.includes("你删掉的没有加回来：乙"), changeOf(e.view.state)?.text.includes("乙")], [true, false]);
  leaveChange(e.view);
  const x = setup(), y = put(x, 77);
  x.tasks.followUp(y.e.view, 77, "再看看"); await many(); type(y.e, "73.0", "75.2"); await reply(x, T1);
  eq("AI only wrote your old cell back: nothing to take, nothing written", [x.tasks.put(y.e.view, 77), changeOf(y.e.view.state), y.e.doc.includes("75.2")], [true, null, true]);
})();

await (async () => {
  const doc = "配方：粉 15 g，水 240 g，慢慢地倒进去。\n\n后文。", k = setup(), e = k.editor(doc), to = doc.indexOf("\n"), t = k.tasks.sendAt(e.view, to, "简短一点", false, undefined, { from: 0, to });
  if (typeof t === "string") throw new Error(t);
  await many(); const i = e.doc.indexOf("240"); e.view.dispatch({ changes: { from: i, to: i + 3, insert: "250" }, userEvent: "input.type" });
  await reply(k, "<new>配方：粉 15 g，水 240 g。</new>"); const before = e.doc;
  eq("words you selected and changed meanwhile: the request stops, nothing is written", [k.tasks.put(e.view, t.talk), e.doc === before, k.tasks.board.size], [false, true, 0]);
})();
await (async () => {
  const k = setup(), e = k.editor(DOC), from = DOC.indexOf("| 杯子"), to = from + T1.length, t = k.tasks.sendAt(e.view, to, "加一列误差", false, undefined, { from, to });
  if (typeof t === "string") throw new Error(t);
  await many(); type(e, "73.0", "75.2"); type(e, "\n| 乙", "\n| 丙 | 70.1 ℃ | 6.00 分钟 |\n| 乙");
  await reply(k, "<new>" + more + "</new>"); k.tasks.put(e.view, t.talk); takeChange(e.view);
  const now = e.doc.slice(e.anchors[0]?.from, e.anchors[0]?.to);
  eq("a whole table selected and changed meanwhile: the request goes on, your changes stay", [now.includes("| 甲 | 75.2 ℃ | 4.00 分钟 | 0.100 ℃ |"), now.includes("丙")], [true, true]);
})();

await (async () => {
  const k = setup(), { e } = put(k, 79), r = () => k.tasks.talks.get(79)!.rounds[1];
  type(e, "73.0", "75.2"); k.tasks.followUp(e.view, 79, "加一列误差"); await many(); await reply(k, more); k.tasks.put(e.view, 79); takeChange(e.view); await many();
  const was = [r().taken, r().put], doc = e.doc;
  e.undo(); await many();
  eq("AI's table taken, then Ctrl+Z: yours is back at the same discussion, and that answer waits again", [was[0], e.doc.includes("误差 |"), e.doc.includes("75.2"), at(e, 79).length, r().taken, r().put], [true, false, true, 1, false, undefined]);
  e.redo(); await many();
  eq("Ctrl+Y: in the note again, as it went in (your cell kept)", [e.doc === doc, r().taken, r().put === was[1], r().put?.includes("75.2"), at(e, 79)], [true, true, true, true, [was[1]]]);
})();

// ---- what holds from an earlier change of yours -----------------------------------------------------------------------
{
  const t = (s: string) => wholeTable(s)!, now = T1.replace("73.0", "75.2"), hand = (asked: string) => tableHands({ steps: [{ was: T1, is: now }], asked });
  const m = (asked: string, ai = T1) => { const r = mergeTable(t(now), t(ai), undefined, hand(asked)); return [r.changed, r.yours]; };
  eq("an old value comes back by itself: yours stays", m("按温度排一下"), [0, 1]);
  eq("…asked for by its value: a change like any other", m("甲改回 73.0 ℃ 吧"), [1, 0]);
  eq("…another value: a change like any other", m("都减 1 ℃", T1.replace("73.0", "74.2")), [1, 0]);
  eq("…only written another way: not taken for your old value", [mergeTable(t(T1.replace("73.0", "73.00")), t(T1), undefined, tableHands({ steps: [{ was: T1, is: T1.replace("73.0", "73.00") }], asked: "三位有效数字" })).changed], [1]);
  const less = T1.replace(/\n\| 乙.*$/, ""), back = (asked: string) => mergeTable(t(less), t(T1), undefined, tableHands({ steps: [{ was: T1, is: less }], asked }));
  eq("a row you deleted: only back when you name it", [back("加一行合计").stay, back("把乙加回来").addedRows], [["乙"], ["乙"]]);
  const named = T1.replace("| 杯子 |", "| 保温杯 |"), head = mergeTable(t(named), t(T1), undefined, tableHands({ steps: [{ was: T1, is: named }], asked: "排一下" }));
  eq("a heading you renamed stays", [head.grid[0][0].text, head.yours], ["保温杯", 1]);
}
{
  const F = "flowchart LR\n  A[倒水] --> B[盖盖子]\n  B --> C[等 5 分钟]\n  C --> D[喝]", mine = "flowchart LR\n  A[倒水] -->|直接| C[等 4 分钟]\n  C --> D[喝]";
  const hand = (asked: string) => flowHands({ steps: [{ was: F, is: mine }], asked }), ai = F + "\n  D --> E[洗杯子]";
  const m = mergeFlow(mine, ai, undefined, hand("最后加一步洗杯子"))!;
  eq("a box you deleted stays out, your line and your words stay, the new box is in", [m.stay, m.yours, m.added, m.goneLines, m.code.includes("盖盖子"), m.code.includes("A -->|直接| C"), m.code.includes("等 4 分钟")], [["盖盖子"], 1, ["E"], [], false, true, true]);
  eq("…asked for by name it comes back", mergeFlow(mine, ai, undefined, hand("还是把盖盖子加上"))!.added, ["B", "E"]);
  const add = mine + "\n  C --> K[搅拌]", late = mergeFlow(add, mine + "\n  D --> E[洗杯子]", undefined, flowHands({ steps: [{ was: mine, is: add, late: true }], asked: "加一步洗杯子" }))!;
  eq("a box you added while AI was writing is not lost", [late.lost, late.code.includes("K[搅拌]"), late.code.includes("C --> K")], [[], true, true]);
}
await (async () => {
  const k = setup(), { e } = put(k, 78);
  k.tasks.followUp(e.view, 78, "温度列改成大约"); await many(); await reply(k, T1.replace("73.0", "约 73.0").replace("71.5", "约 71.5")); k.tasks.put(e.view, 78);
  takeChange(e.view); type(e, "约 71.5", "71.5"); // (you took it, then put one of them back)
  k.tasks.followUp(e.view, 78, "加一列误差"); await many(); await reply(k, more.replace("73.0", "约 73.0").replace("71.5", "约 71.5")); k.tasks.put(e.view, 78);
  eq("a part of AI's change you did not keep is not pressed on you again", [changeOf(e.view.state)?.text.includes("| 乙 | 71.5 ℃"), changeOf(e.view.state)?.title], [true, "新加 1 列"]);
})();
eq("kept with the round, and read back", [readRound(JSON.parse(JSON.stringify(roundOut({ request: "问", answer: "答", taken: true, put: "放进去的", saw: "当时的" }))))].map(r => [r?.put, r?.saw]), [["放进去的", "当时的"]]);

// ---- the user's five steps, over a restart ----------------------------------------------------------------------------
await (async () => {
  const k = setup(); await k.tasks.loadHistory();
  const doc = "记录：" + DATA + "\n\n\n\n结束。\n", i = doc.indexOf("\n\n\n") + 2, e = k.editor(doc, i), t = k.tasks.sendAt(e.view, i, "把记录做成表", true);
  if (typeof t === "string") throw new Error(t);
  await many(); await reply(k, T1.replace(".00 分", " 分").replace(".00 分", " 分")); k.tasks.put(e.view, t.talk);
  k.tasks.followUp(e.view, t.talk, "保留三位有效数字"); await many(); await reply(k, T1); k.tasks.put(e.view, t.talk); takeChange(e.view);
  k.tasks.followUp(e.view, t.talk, "加一列误差分析"); await many(); await reply(k, more); k.tasks.put(e.view, t.talk); takeChange(e.view);
  type(e, "73.0", "75.2"); type(e, "5.00", "5.31");
  await k.tasks.history.flush(); const text = k.hist.text, note = e.doc; k.tasks.stop();
  // the next day
  const n = setup(); n.hist.text = text; await n.tasks.loadHistory(); const f = n.editor(note, 0); n.tasks.restore(f.view); await many();
  const talk = f.anchors[0]?.talk; eq("the next day: the discussion is at its table, also after your changes", [f.anchors.length, f.doc.slice(f.anchors[0]?.from, f.anchors[0]?.to).startsWith("| 杯子")], [1, true]);
  n.tasks.followUp(f.view, talk, "按温度从低到高重新排列"); await many();
  const p = n.sent[0].prompt;
  eq("asked to sort it: the format you asked for goes along, the table is yours of today", [p.includes("保留三位有效数字"), p.includes("加一列误差分析"), p.includes("| 甲 | 75.2 ℃"), p.includes("| 甲 | 73.0 ℃")], [true, true, true, false]);
  const rows = note.slice(f.anchors[0].from, f.anchors[0].to).split("\n");
  await reply(n, [rows[0], rows[1], rows[3], rows[2].replace("75.2", "73.0")].join("\n")); n.tasks.put(f.view, talk); // (AI falls back to the old value)
  const c = changeOf(f.view.state); takeChange(f.view);
  eq("sorted, and your value stays even when AI writes the old one", [c?.title, c?.notes.includes("你手动改过的 1 处保留你的"), f.doc.includes("| 甲 | 75.2 ℃"), f.doc.indexOf("| 乙") < f.doc.indexOf("| 甲"), f.doc.match(/\| 杯子/g)?.length], ["只换了顺序", true, true, true, 1]);
})();
