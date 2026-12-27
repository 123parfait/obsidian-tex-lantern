// Editor helpers.
// Run with: npm test
import { eq } from "./harness";
import { detectSlots, leftoverItems, slotOrder } from "../src/editor/slots";
import { attachPreview, ghostLabel } from "../src/editor/widget";
import { EditorState, Extension, Facet, StateEffect } from "@codemirror/state";
import { slotEffect, slotField } from "../src/editor/state";
import type { Suggestion } from "../src/core/types";

eq("slots in \\frac", slotOrder(detectSlots("\\frac{}{}"), 6), [8]);

// Enter in a template list: its own empty items below go away
{
  const t = "- [ ] 写报告\n- [ ] \n- [ ] \n- [ ] ";
  // the user pressed Enter after 写报告 (Obsidian added "- [ ] "); the template's boxes were the two old empty items
  const boxes = [t.indexOf("\n- [ ] \n") + 7, t.length];
  const cut = leftoverItems(t, boxes, 13);
  eq("leftover template items removed", cut.reduceRight((d, r) => d.slice(0, r.from) + d.slice(r.to), t), "- [ ] 写报告\n- [ ] ");
  eq("filled items are kept", leftoverItems("1. a\n2. b\n3. ", [9], 4), []);
}

// The hint box says one thing: other options are mentioned only after a few accepted suggestions, in plain words,
// and not any more once the key is known
{
  const { moreNote, MORE_AFTER, MORE_KNOWN } = await import("../src/editor/more-note");
  const s = (id: string) => ({ id, from: 0, pos: 0, insert: id, replace: false, hint: "", math: false });
  const g = { items: [s("a"), s("b")], index: 0 };
  eq("more note: new user → nothing", moreNote(g, {}), "");
  eq("more note: after a few accepts → plain words", moreNote(g, { "accepted-any": MORE_AFTER }).includes("还有 1 个写法"), true);
  eq("more note: key known → nothing", moreNote(g, { "accepted-any": 50, cycle: MORE_KNOWN }), "");
  eq("more note: while looking through them", moreNote({ ...g, index: 1 }, {}), "第 2 个写法，共 2 个");
  const guess = { items: [s("formula-guess"), s("open-inline")], index: 0 };
  eq("more note: a guessed whole formula says the empty one is a key away, from the start", moreNote(guess, {}).startsWith("只要空公式？按 "), true);
  eq("more note: … until the key is known", moreNote(guess, { cycle: MORE_KNOWN }), "");
  eq("more note: one option → nothing", moreNote({ items: [s("a")], index: 0 }, { "accepted-any": 50 }), "");
}

// Deleting a whole table (Live Preview draws it as a box that Backspace can't remove)
{
  const { tableRange } = await import("../src/editor/table-range");
  const note = "before\n| a |  |\n| --- | --- |\n|  |  |\nafter";
  const at = note.indexOf("| a");
  const r = tableRange(note, at)!;
  eq("table range: whole table with its line break", note.slice(0, r.from) + note.slice(r.to), "before\nafter");
  eq("table range: from the last row too", tableRange(note, note.indexOf("|  |  |\nafter") + 2)?.from, r.from);
  eq("table range: widget position just before the table", tableRange(note, at - 1)?.from, r.from);
  eq("table range: not a table without | --- |", tableRange("| a |\n| b |", 1), null);
  eq("table range: empty table", tableRange("|  |  |\n| --- | --- |\n|  |  |", 0)?.empty, true);
  eq("table range: a stray | --- | row still counts as empty", tableRange("|  |  |\n| --- | --- |\n|  |  |\n| --- | --- |\n|  |  |", 0)?.empty, true);
  eq("table range: a cell with words is not empty", tableRange("|  |  |\n| --- | --- |\n| x-1 |  |", 0)?.empty, false);
  const last = "text\n| a | b |\n| --- | --- |";
  const r2 = tableRange(last, 6)!;
  eq("table range: table at the end of the note", last.slice(0, r2.from) + last.slice(r2.to), "text");
}

// A long gray text with a preview below is cut short so it stays on its line; short ones are shown whole
{
  const table = "| | | |\n| --- | --- | --- |\n| | | |\n| | | |";
  const shown = ghostLabel(table, true, true);
  eq("long ghost with preview is cut", shown.endsWith(" …") && Array.from(shown).length <= 30, true);
  eq("long ghost without preview stays whole", ghostLabel(table, false, false).includes("---") && !ghostLabel(table, false, false).endsWith("…"), true);
  eq("short ghost stays whole", ghostLabel("rac{§}{§}", false, true), "rac{}{}");
}

// The preview of "close the formula with $" is the formula itself, without the $ (it would show as an error)
{
  const doc = "$E=\\frac{1}{2}m";
  const state = EditorState.create({ doc, selection: { anchor: doc.length } });
  const items = [{ id: "close", from: doc.length, pos: doc.length, insert: "$", hint: "" }] as unknown as Suggestion[];
  attachPreview(state, items);
  eq("closing $ is not in the preview", items[0].preview?.tex, "E=\\frac{1}{2}m");
}

// A } that Obsidian put after the cursor is written over by \begin{cases}: the preview has it once (it was shown as an error)
{
  const doc = "$\\begin{cases}$", at = doc.length - 2;
  const state = EditorState.create({ doc, selection: { anchor: at } });
  const items = [{ id: "env:cases", from: at, pos: at, to: at + 1, insert: "}\nx\n\\end{cases}", hint: "" }] as unknown as Suggestion[];
  attachPreview(state, items);
  eq("what a suggestion writes over is not in its preview", items[0].preview?.tex, "\\begin{cases}\nx\n\\end{cases}");
}

// Boxes from a template go away when their place is deleted (no dashed boxes left over below a table)
{
  const doc = "| a |  |\n| --- | --- |\n|  |  |\nnext";
  let st = EditorState.create({ doc, extensions: [slotField] });
  const boxes = [doc.indexOf("|  |\n|") + 2, doc.indexOf("|  |  |\nnext") + 2];
  st = st.update({ effects: slotEffect.of({ list: boxes, from: 0, to: doc.length }) }).state;
  st = st.update({ changes: { from: doc.indexOf("|  |  |\nnext"), to: doc.indexOf("next") } }).state;
  eq("deleted row: its box is gone, the other stays", st.field(slotField)?.list.length, 1);
}
// Written on past a template (iPhone test 12-23: its dashed boxes stayed behind): a new line from its last line ends it
{
  const doc = "- [ ] \n- [ ] \n- [ ] ", at = (n: number) => EditorState.create({ doc, selection: { anchor: n }, extensions: [slotField] }).update({ effects: slotEffect.of({ list: [13], from: 0, to: doc.length }) }).state;
  const type = (from: number, insert: string) => at(from).update({ changes: { from, insert }, selection: { anchor: from + insert.length }, userEvent: "input.type" }).state.field(slotField);
  eq("Enter on the last line: the template is behind you", type(doc.length, "\n"), null);
  eq("typing in its last place: still in it", type(doc.length, "a")?.list, [13]);
  eq("typing in a place: that one is done", type(13, "a")?.list, []);
}

// To-dos typed a little wrong, with and without Obsidian's "auto pair brackets"
{
  const { Sim } = await import("./sim");
  for (const autoPair of [false, true]) {
    const tag = autoPair ? " (auto pair)" : "";
    const a = new Sim(autoPair); a.type("- ["); a.tab();
    eq("to-do: no stray ] after Tab" + tag, a.doc.includes("]\n") || a.doc.endsWith("] ]"), false);
    eq("to-do: three boxes" + tag, a.doc, "- [ ] \n- [ ] \n- [ ] ");
    const b = new Sim(autoPair); b.type("- [«买咖啡»");
    eq("to-do: - [买咖啡 → fix offered" + tag, b.top()?.id, "fix-task");
    b.tab();
    eq("to-do: fixed" + tag, b.doc, "- [ ] 买咖啡");
  }
  const c = new Sim(); c.type("- [x");
  eq("to-do: - [x is still being typed (no fix)", c.top()?.id === "fix-task", false);
}
{
  const { lineProblem } = await import("../src/features/fix");
  eq("line check: - [买咖啡] → - [ ] 买咖啡", lineProblem("- [买咖啡]", 0, null, null)?.insert, "- [ ] 买咖啡");
  eq("line check: a link in a list is fine", lineProblem("- [链接](https://example.com)", 0, null, null), null);
  eq("line check: - [x] done is fine", lineProblem("- [x] done", 0, null, null), null);
}

// "** 123": a space after the opening ** means no bold. Offer it without the space (never close it as it is)
{
  const { Sim } = await import("./sim");
  const a = new Sim(); a.type("** 123");
  eq("bold: ** 123 → fix, not close", a.top()?.id, "fix-bold");
  a.tab();
  eq("bold: fixed", a.doc, "**123**");
  const b = new Sim(); b.type("这是 ** 重点**");
  eq("bold: ** 重点** → fix", b.top()?.id, "fix-bold");
  b.tab();
  eq("bold: fixed after closing", b.doc, "这是 **重点**");
  const c = new Sim(); c.type("**重点");
  eq("bold: normal close still offered", c.top()?.id, "close-bold");
  const d = new Sim(); d.type("2 ** 3");
  eq("bold: 2 ** 3 is not bold", d.top()?.id === "fix-bold", false);
  const { lineProblem } = await import("../src/features/fix");
  eq("line check: ** 123** → **123**", lineProblem("** 123**", 0, null, null)?.insert, "**123**");
  eq("line check: **重点** is fine", lineProblem("这是 **重点** 和 ==高亮==", 0, null, null), null);
}

// An AI answer to ";;…" gets a preview of how it will look (its long gray source text is then cut short)
{
  const doc = "三角函数\n;;给我麦克斯韦方程";
  const state = EditorState.create({ doc, selection: { anchor: doc.length } });
  const answer = "$$\n\\begin{aligned}\n\\nabla \\cdot \\mathbf{E} &= \\frac{\\rho}{\\varepsilon_0}\n\\end{aligned}\n$$";
  const items = [{ id: "ai-ask", from: doc.indexOf(";;"), pos: doc.length, insert: answer, replace: true, math: false, hint: "" }] as unknown as Suggestion[];
  attachPreview(state, items);
  eq("ai answer: preview is the answer", items[0].preview?.md, answer);
  eq("ai answer: gray text cut short", ghostLabel(answer, true, true).endsWith(" …"), true);
}

// A flowchart template: its empty boxes are named in the preview (Mermaid refuses A[] --> B[]), never in the note
{
  const doc = "流程图";
  const state = EditorState.create({ doc, selection: { anchor: doc.length } });
  const insert = "```mermaid\ngraph LR\n  A[§] --> B[]\n```";
  const items = [{ id: "mermaid", from: 0, pos: doc.length, insert, replace: true, math: false, hint: "" }] as unknown as Suggestion[];
  attachPreview(state, items);
  eq("flowchart: the preview names the empty boxes", items[0].preview?.md, "```mermaid\ngraph LR\n  A[A] --> B[B]\n```");
  eq("flowchart: what goes in keeps them empty", items[0].insert.includes("B[]"), true);
}

// Changed your mind: Backspace back to "$" gets the same gray text as typing "$" did
{
  const { makeGhostField } = await import("../src/editor/ghost-field");
  const { fakeApp } = await import("./fake-app");
  const app = fakeApp();
  const plugin = { settings: app.settings, shown: (x: Suggestion) => app.service.shown(x), acceptNow: () => true, compute: (st: EditorState) => {
    const head = st.selection.main.head, line = st.doc.lineAt(head);
    return app.service.candidates({ textBefore: st.doc.sliceString(0, head), lineBefore: line.text.slice(0, head - line.from), lineAfter: line.text.slice(head - line.from), nextLine: null, pos: head, scene: "" });
  } } as never;
  const field = makeGhostField(plugin);
  let st = EditorState.create({ doc: "$123$", selection: { anchor: 5 }, extensions: [field] });
  for (let i = 0; i < 4; i++) st = st.update({ changes: { from: st.selection.main.head - 1, to: st.selection.main.head }, userEvent: "delete.backward" }).state;
  eq("backspace to $: hint again", [st.doc.toString(), st.field(field)?.items[0]?.id], ["$", "open-inline"]);
  st = st.update({ changes: { from: 0, to: 1 }, userEvent: "delete" }).state;
  eq("other deletes (cut, Tab-delete) stay quiet", st.field(field), null);
  // Typing on (0.4.4): sure ones show at once, less sure ones wait for a pause (editor/watcher.ts shows them then)
  const typeIn = (doc: string, text: string) => {
    let s2 = EditorState.create({ doc, selection: { anchor: doc.length }, extensions: [field] });
    for (const ch of text) s2 = s2.update({ changes: { from: s2.selection.main.head, insert: ch }, selection: { anchor: s2.selection.main.head + 1 }, userEvent: "input.type" }).state;
    return s2;
  };
  // A known word typed in full shows at once (user review, 0.5.0: Tab right after "表格" indented instead); a guess waits
  eq("typing: a known word typed in full (表格) shows at once", typeIn("", "表格").field(field)?.items[0]?.id, "intent:table");
  eq("typing: a word still being typed (biaog) waits for a pause", typeIn("", "biaog").field(field), null);
  eq("typing: a request with a verb shows at once", typeIn("", "做个表格").field(field)?.items[0]?.id, "intent:table");
  eq("typing: a named formula shows at once", typeIn("由勾股定理可得 ", "$").field(field)?.items[0]?.id, "formula-guess");
  eq("typing: the lone $ tip waits for a pause", typeIn("这里 ", "$").field(field), null);
  // Typing exactly what the gray text says: the rest stays, nothing recomputed
  const bold = typeIn("", "**粗体");
  const before = bold.field(field)?.items[0];
  const after = bold.update({ changes: { from: bold.selection.main.head, insert: "*" }, selection: { anchor: bold.selection.main.head + 1 }, userEvent: "input.type" }).state;
  eq("type-through: the rest of the gray text stays", [before?.insert, after.field(field)?.items[0]?.insert, after.field(field)?.items[0]?.pos], ["**", "*", after.selection.main.head]);
  const other = bold.update({ changes: { from: bold.selection.main.head, insert: "啊" }, selection: { anchor: bold.selection.main.head + 1 }, userEvent: "input.type" }).state;
  eq("type-through: typing something else computes again", other.field(field)?.items[0]?.insert, "**");
}

// New keys without a restart (main.ts applyKeys): the key bindings sit in their own array inside the registered
// extensions; changing that array in place and reconfiguring (what Obsidian's updateOptions does) uses the new one.
{
  const which = Facet.define<string, string>({ combine: v => v[v.length - 1] ?? "" });
  const slot: Extension[] = [which.of("Alt-]")];
  const registered: Extension[] = [slotField, slot];
  const st = EditorState.create({ extensions: registered });
  slot.splice(0, slot.length, which.of("Ctrl-]"));
  const after = st.update({ effects: StateEffect.reconfigure.of(registered) }).state;
  eq("keys: the slot's new bindings apply after reconfigure", [st.facet(which), after.facet(which)], ["Alt-]", "Ctrl-]"]);
}
