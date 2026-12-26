// The one-minute try: the note, and the steps read from it.
import { eq } from "./harness";
import { trialDone, trialText } from "../src/features/practice/trial";

eq("try note: three steps, one empty line under each", (trialText(true).match(/^[①②③]/gm) ?? []).length, 3);
eq("try note: nothing about AI", /AI/.test(trialText(true) + trialText(false)), false);
eq("nothing done yet", trialDone(trialText(true)), { todo: false, table: false, square: false });
const done = trialText(true) + "- [ ] \n- [ ] \n- [ ] \n\n|  |  |  |  |  |\n| --- | --- | --- | --- | --- |\n|  |  |  |  |  |\n\n$x^{2}$\n";
eq("all three, as Tab puts them in", trialDone(done), { todo: true, table: true, square: true });
eq("x^2 written by hand counts too", trialDone("$x^2$").square, true);
eq("a 3-column table is not the 5-column one asked for", trialDone("| a | b | c |\n| --- | --- | --- |").table, false);

// The card: only in the try note, at its top, and the last part once all three are done
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { editorInfoField } from "obsidian";
import { trialCard } from "../src/editor/trial-card";
{
  let first = 0;
  const ext = trialCard({ write() {}, more() {}, firstDone: () => { first++; } });
  const mk = (name: string, doc: string) => EditorState.create({ doc, extensions: [editorInfoField.init(() => ({ file: { name } } as never)), ext] });
  const widgets = (st: EditorState) => { const out: string[] = []; for (const f of st.facet(EditorView.decorations)) { const set = typeof f === "function" ? null : f; const it = set?.iter(); while (it?.value) { out.push(JSON.stringify(((it.value.spec as { widget: { done: object } }).widget).done)); it.next(); } } return out; };
  eq("card: not in other notes", widgets(mk("a.md", trialText(true))), []);
  const st = mk("TeX Lantern 一分钟试写.md", trialText(true));
  eq("card: in the try note, nothing done", widgets(st), [JSON.stringify({ todo: false, table: false, square: false })]);
  const st2 = st.update({ changes: { from: st.doc.length, insert: "$x^{2}$" } }).state;
  await Promise.resolve();
  eq("card: a step done shows, and AI may be mentioned from now on", [widgets(st2), first], [[JSON.stringify({ todo: false, table: false, square: true })], 1]);
}
