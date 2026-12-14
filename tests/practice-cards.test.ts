// The practice note in the editor: which headings become the level card or a green line, and the gray answer.
import { EditorSelection, EditorState } from "@codemirror/state";
import { editorInfoField } from "obsidian";
import { eq } from "./harness";
import { CardHost, CardState, cards, guardCards, targetAt } from "../src/editor/practice-cards";
import { LEVELS, practiceNote } from "../src/features/practice";

const host = (c: Partial<CardState>, name = "TeX Lantern 练习场.md"): CardHost => ({
  isPracticeFile: f => f?.name === name,
  card: () => ({ levels: LEVELS, level: 1, done: [], feedback: null, passing: false, aiReady: false, ...c }),
  act: () => {},
});
const at = (doc: string, head: number, file = "TeX Lantern 练习场.md") =>
  EditorState.create({ doc, selection: EditorSelection.cursor(head), extensions: [editorInfoField.init(() => ({ file: { name: file } } as never))] });
/** What each decoration is: card / done / grad, and the line it sits on. */
const kinds = (st: EditorState, h: CardHost) => {
  const out: string[] = [];
  const it = cards(st, h).iter();
  for (; it.value; it.next()) out.push(((it.value.spec as { widget: { key: string } }).widget.key.split("|")[0]) + "@" + st.doc.lineAt(it.from).number);
  return out;
};

const note1 = practiceNote(true); // top, empty, level 1 heading, empty
const end1 = note1.length - 1;    // the empty line under level 1
eq("level 1: its heading is the card", kinds(at(note1, end1), host({ level: 1 })), ["card@3"]);
eq("gray answer on the empty line under the level", targetAt(at(note1, end1), host({ level: 1 }))?.insert, "# 会议记录");
eq("gray answer has the practice hint", targetAt(at(note1, end1), host({ level: 1 }))?.hint, "照着灰字打，或者直接用它");
eq("no gray answer on the top line", targetAt(at(note1, 0), host({ level: 1 })), null);
eq("no gray answer while passing", targetAt(at(note1, end1), host({ level: 1, passing: true })), null);
eq("no gray answer in other notes", targetAt(at(note1, end1, "别的.md"), host({ level: 1 })), null);
eq("no cards in other notes", kinds(at(note1, end1, "别的.md"), host({ level: 1 })), []);
const note2 = note1 + "# 会议记录\n\n## 第 2 关 · 列 1、2、3\n\n";
eq("level 2: level 1 is a done line, level 2 the card", kinds(at(note2, note2.length - 1), host({ level: 2, done: ["heading"] })), ["done@3", "card@7"]);
eq("level 2: gray answer is the list", targetAt(at(note2, note2.length - 1), host({ level: 2 }))?.insert, "1. 买菜\n2. 做饭");
eq("written under level 1: no gray answer there for level 2", targetAt(at(note2, note1.length + "# 会议记录\n".length), host({ level: 2 })), null);
eq("something written in the area: no gray answer", targetAt(at(note2 + "1. a\n", note2.length + 5), host({ level: 2 })), null);
eq("back on level 1: level 2 left as it is", kinds(at(note2, end1), host({ level: 1 })), ["card@3"]);
eq("graduated: done lines and a card at the end", kinds(at(note2, 0), host({ level: LEVELS.length + 1 })), ["done@3", "done@7", "grad@9"]);

// The hidden heading under a card is safe from Backspace / typing next to it, and the cursor steps over it
{
  const h = host({ level: 2, done: ["heading"] });
  const st = at(note2, note2.indexOf("# 会议记录")); // start of the line right under the level 1 line
  const back = st.update({ changes: { from: st.selection.main.head - 1, to: st.selection.main.head }, userEvent: "delete.backward" });
  const kept = guardCards(back, h);
  eq("Backspace into a card heading does nothing", "changes" in kept && kept !== back, false);
  const l2 = st.doc.line(7); // level 2 heading
  const typed = st.update({ changes: { from: l2.to, insert: "x" }, selection: EditorSelection.cursor(l2.to + 1), userEvent: "input.type" });
  eq("typing on a card heading line does nothing", guardCards(typed, h) === typed, false);
  const down = st.update({ selection: EditorSelection.cursor(l2.to), userEvent: "select" });
  const moved = guardCards(down, h) as { selection: { head: number } };
  eq("cursor stepping onto a card goes past it", moved.selection.head, l2.to + 1);
  const ok = st.update({ changes: { from: st.selection.main.head, insert: "y" }, userEvent: "input.type" });
  eq("typing in the practice area is fine", guardCards(ok, h), ok);
  const all = at(note2, 0).update({ selection: EditorSelection.range(0, note2.length) });
  const del = all.state.update({ changes: { from: 0, to: note2.length }, userEvent: "delete" });
  eq("deleting a selection is left alone", guardCards(del, h), del);
}
