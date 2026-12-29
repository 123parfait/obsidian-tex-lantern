// 0.5.5 灯笺 6: the lantern beside a table or a drawing, and how that thing came to be (also after its words were
// written over, and after the note was closed). A stand-in editor and a fake AI only.
import { EditorState, Text } from "@codemirror/state";
import { belowTable } from "../src/editor/after-table";
import { anchors, anchorsIn } from "../src/editor/anchor-field";
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { thingIn } from "../src/editor/thing";
import { stepTime } from "../src/editor/thing-box";
import { lampRanges } from "../src/editor/lamps";
import { lampsIn, talkBlockHost } from "../src/services/task-hosts";
import { readAdopt } from "../src/discuss/adopt-format";
import { aiWrote, traceMarks } from "../src/editor/trace-mark";
import { anchorTalk } from "../src/editor/talk-anchors";

const at = (doc: string, a: string, b = a) => { const i = doc.indexOf(a), j = doc.indexOf(b) + b.length, t = thingIn(Text.of(doc.split("\n")), i, j); return t && [t.kind, doc.slice(t.from, t.to)]; };
const table = "| 杯子 | 开始 |\n| --- | --- |\n| 纸杯 | 90 |", flow = "```mermaid\nflowchart LR\n  A --> B\n```";
const doc = `开头。\n\n${table}\n\n中间一句。\n\n${flow}\n\n\`\`\`mermaid\nxychart-beta\n  bar [1, 2]\n\`\`\`\n\n\`\`\`js\n| a |\n\`\`\``;
eq("a cell → its whole table", at(doc, "纸杯"), ["table", table]);
eq("words with the table after them → the table", at(doc, "开头。", "纸杯"), ["table", table]);
eq("a box → the whole flowchart; a chart is a chart", [at(doc, "A --> B"), at(doc, "bar")?.[0]], [["flow", flow], "chart"]);
eq("only words → nothing", [at(doc, "中间一句"), at(doc, "开头")], [null, null]);
eq("a table with no rule line, half written code → nothing", [at("| a |\n| b |", "a"), at("```mermaid\nflowchart LR\nA", "A"), at(doc, "| a |")], [null, null, null]);

const now = new Date(2027, 2, 4, 15, 0).getTime();
eq("time: today only the clock, before that the day too", [stepTime(new Date(2027, 2, 4, 9, 5).getTime(), now), stepTime(new Date(2027, 2, 3, 14, 2).getTime(), now)], ["09:05", "3月3日 14:02"]);

await (async () => {
  const k = setup(), e = k.editor("杯子实验\n\n\n\n结尾，都从 90 度开始。", 6, "n.md");
  k.tasks.sendAt(e.view, 6, "三种杯子对比，列成表", true); await tick();
  k.sent[0].ok(table); await tick();
  const talk = k.tasks.board.list()[0].talk;
  k.tasks.put(e.view, talk);
  const lamp = () => lampsIn(k.tasks, e.v.state)[0], steps = (id = lamp().talk) => talkBlockHost(k.tasks).steps!(e.view, id)?.steps.map(s => [s.kind, s.did ?? s.request]);
  eq("put in: its lantern is beside the table, a click goes to the line after it", [lamp().thing?.kind, lamp().kind, e.doc.slice(0, lamp().to).endsWith(table + "\n")], ["table", "read", true]);
  const drawn = (show: "all" | "open" | "off") => lampRanges(lampsIn(k.tasks, e.v.state), show, p => e.v.state.doc.lineAt(p).to).map(r => [r.from === e.doc.indexOf("|"), (r.value.spec as { block?: boolean }).block]);
  eq("shown also when read, on its own line above the table; hidden when lanterns are off", [drawn("open"), drawn("off")], [[[true, true]], []]);
  eq("how it came to be: what was asked", steps(), [["insert", "三种杯子对比，列成表"]]);
  // AI writes the whole table anew: the old words are gone, the first step stays
  const from = e.doc.indexOf("|"), neu = "| 杯子 | 开始 | 降温 |\n| --- | --- | --- |\n| 纸杯 | 90 | 2.2 |";
  e.v.dispatch({ changes: { from, to: from + table.length, insert: neu }, annotations: aiWrote.of({ talk, kind: "rewrite", parts: [[from, from + neu.length]], did: "新加 1 列：降温" }), effects: anchorTalk.of({ talk, from, to: from + neu.length }) });
  k.traces.sync(e.view);
  eq("then what AI changed", steps(), [["insert", "三种杯子对比，列成表"], ["rewrite", "新加 1 列：降温"]]);
  const rec = k.tasks.history.store.adoptsIn("n.md").at(-1)!;
  eq("kept and read back the same", readAdopt(JSON.parse(JSON.stringify(rec))), rec);
  eq("damaged steps are left out", readAdopt({ ...rec, past: [{ at: "x" }, null, rec.past![0]] })?.past, rec.past);
  eq("nothing of it is in the note", e.doc.includes("三种杯子对比"), false);
  const e2 = k.editor(e.doc, 0, "n.md");
  k.tasks.restore(e2.view); k.traces.restore(e2.view);
  eq("the note opened again: the same steps", lampsIn(k.tasks, e2.v.state).filter(l => l.thing).map(l => talkBlockHost(k.tasks).steps!(e2.view, l.talk)?.steps.length), [2]);
})();

// A table put in at the end of a note: the cursor's line under it is added to the same write, and that made two records of it
{
  const st = EditorState.create({ doc: "前文\n\n", extensions: [anchors(), belowTable(), traceMarks({ may: () => true, restore() {} } as never)] }), t = "| a | b |\n|---|---|\n| 1 | 2 |";
  const tr = st.update({ changes: { from: 4, insert: t }, selection: { anchor: 4 + t.length }, userEvent: "input.complete", annotations: aiWrote.of({ kind: "insert" }) });
  eq("one write, one record", [tr.newDoc.toString(), [...anchorsIn(tr.state).values()].map(a => a.parts)], ["前文\n\n" + t + "\n", [[[4, 4 + t.length]]]]);
}
