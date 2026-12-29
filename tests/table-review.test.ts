// 0.5.5 灯笺 · tables in the editor: picked cells, what is sent, and AI's change shown before it is written once.
import { EditorState } from "@codemirror/state";
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { pickedText, tableAt, type SelRange } from "../src/editor/table-pick";
import { lampsIn } from "../src/services/task-hosts";

const table = "| 杯子 | 开始 | 10 分钟后 |\n|---|---|---|\n| 纸杯 | 90 | 68 |\n| 玻璃杯 | 90 | 73 |";
const doc = "前文\n\n" + table + "\n\n后文", at = doc.indexOf("|"), end = at + table.length;
const st = EditorState.create({ doc });
const pick = (a: string, b = a) => { const p = pickedText(st, doc.indexOf(a), doc.indexOf(b) + b.length); return p && [p.from === at && p.to === end, p.cells ?? null]; };
eq("the table around a place, none in text", [tableAt(st, doc.indexOf("73"))?.from, tableAt(st, 0)], [at, null]);
eq("one cell selected", pick("73"), [true, { r0: 2, r1: 2, c0: 2, c1: 2 }]);
eq("two cells of a row", pick("90 | 68"), [true, { r0: 1, r1: 1, c0: 1, c1: 2 }]);
eq("a header cell", pick("开始"), [true, { r0: 0, r1: 0, c0: 1, c1: 1 }]);
eq("lines: whole rows", pick("纸杯", "玻璃杯"), [true, { r0: 1, r1: 2, c0: 0, c1: 2 }]);
eq("all of it: the whole table", pick(table), [true, null]);
eq("a selection that leaves the table is not a pick", pickedText(st, 0, doc.indexOf("68")), null);

const start = async (answer: string, cells?: SelRange["cells"]) => {
  const k = setup(), e = k.editor(doc, 0);
  k.tasks.sendAt(e.view, end, "加一列每分钟降温，2.2 和 1.9", false, undefined, { from: at, to: end, ...(cells ? { cells } : {}) });
  await tick();
  const prompt = k.sent[0].prompt;
  k.sent[0].ok(answer); await tick();
  e.moveTo(end);
  return { k, e, prompt, get r() { return e.ghost?.thing ?? null; } };
};
const more = "| 杯子 | 开始 | 10 分钟后 | 每分钟降温 |\n|---|---|---|---|\n| 纸杯 | 90 | 68 | 2.2 |\n| 玻璃杯 | 90 | 71 | 1.9 |";

await (async () => {
  const s = await start(more);
  eq("whole table: shown over yours at once, nothing written, nothing said that can be seen in it", [s.e.doc, s.r?.title, s.r?.loses, s.r?.notes], [doc, "新加 1 列，改了 1 格", false, []]);
  eq("…a number found nowhere is said under it", s.e.ghost?.taskUi?.warns, ["你原文里没有 71"]);
  eq("…asked for whole, no picked cells named", [s.prompt.includes("Answer with the whole table"), s.prompt.includes("picked only")], [true, false]);
  s.e.esc();
  eq("Esc: as it was, the answer still waits", [s.r, s.e.doc, s.k.tasks.board.size], [null, doc, 1]);
  s.e.moveTo(0); s.e.moveTo(end);
  eq("back at it: shown again; one Tab takes it, written once, its numbers as AI wrote them", [!!s.r, s.e.tab(), s.e.doc.includes("| 玻璃杯 | 90 | 71 | 1.9 |"), s.k.tasks.board.size], [true, true, true, 0]);
  s.e.undo();
  eq("one Ctrl+Z: your table as it was", s.e.doc, doc);
})();
await (async () => {
  const s = await start(more, { r0: 1, r1: 1, c0: 2, c1: 2 });
  eq("cells picked: said to AI", s.prompt.includes('The user picked only the cell in row 1 below the header, column "10 分钟后"'), true);
  s.e.tab();
  eq("…your 73 stays although AI wrote 71", s.e.doc.includes("| 玻璃杯 | 90 | 73 | 1.9 |"), true);
})();
await (async () => {
  const s = await start(table.replace("73", "71"), { r0: 1, r1: 1, c0: 0, c1: 2 });
  eq("AI changed only what you did not pick: said, Tab writes nothing at all", [s.r, s.e.ghost?.hint, s.e.tab(), s.e.doc], [null, "AI 没有改你选中的格子，表格保持原样（Esc 收起）", true, doc]);
})();
await (async () => {
  const s = await start("- 纸杯：68\n- 玻璃杯：73");
  eq("asked for a list instead of a table: gray text as any answer, Tab puts it in its place", [s.r, s.e.tab(), s.e.doc], [null, true, "前文\n\n- 纸杯：68\n- 玻璃杯：73\n\n后文"]);
})();
await (async () => {
  const s = await start(more);
  s.e.v.dispatch({ changes: { from: doc.indexOf("68"), to: doc.indexOf("68") + 2, insert: "69" } });
  eq("the table changed under it: worked out again, your change stays in it", [s.r?.text.includes("| 纸杯 | 90 | 69 | 2.2 |"), s.r?.notes, s.e.doc.includes("69")], [true, ["AI 写的时候你又改过，这里按现在的内容重新比的", "你手动改过的 1 处保留你的"], true]);
})();

// Obsidian draws the table over its own text (real Obsidian, 12-25): the answer shows on the line after it, and beside a
// table that ends the note its lantern shows the change
await (async () => {
  const s = await start(more);
  s.e.moveTo(end + 1);
  eq("the line after the table: the change shows too, Tab takes it", [s.r?.title, s.e.tab()], ["新加 1 列，改了 1 格", true]);
  const st2 = s.e.v.state;
  eq("taken: the cursor on the line after it, not in it", st2.doc.lineAt(st2.selection.main.head).text, "");
})();
await (async () => {
  const k = setup(), only = "前文\n\n" + table, e = k.editor(only, 0);
  k.tasks.sendAt(e.view, end, "加一列每分钟降温", false, undefined, { from: at, to: end }); await tick();
  eq("the note ends with it, AI at work: nothing to show yet", lampsIn(k.tasks, e.v.state).map(l => l.kind), ["think"]);
  k.sent[0].ok(more); await tick();
  e.moveTo(end);
  const l = lampsIn(k.tasks, e.v.state)[0];
  eq("ready: not taken for read", l.kind, "fresh");
  eq("the change shows over the table", e.ghost?.thing?.title, "新加 1 列，改了 1 格");
})();
