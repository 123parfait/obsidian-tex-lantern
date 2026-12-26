// Selected text with a table in it, where Obsidian draws tables as one piece (user test in a real Obsidian, 12-25).
import { EditorState, Text } from "@codemirror/state";
import { eq } from "./harness";
import { convertSelection } from "../src/features/intents/selection";
import { endsInTable, hasTable, keepBreak, linedUp, wholeTables } from "../src/editor/table-range";
import { markTask, taskMarks } from "../src/editor/task-marks";

const T = "| a | b |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |";
const note = `before\n\n${T}\n\nafter\n`, doc = Text.of(note.split("\n")), start = note.indexOf("| a"), end = start + T.length;
const whole = (from: number, to: number) => { const r = wholeTables(doc, { from, to }); return note.slice(r.from, r.to); };

eq("table: a selection that ends inside takes the whole table and its line break", whole(0, note.indexOf("| 3")), `before\n\n${T}\n`);
eq("table: one that starts inside, too", whole(note.indexOf("| 1"), note.length - 1), `${T}\n\nafter`);
eq("table: exactly the table: its line break too, so its place is the line below", whole(start, end), T + "\n");
eq("table: the head row alone, or part of one row, takes the whole table (12-25)", [whole(start, start + 9), whole(start + 2, start + 7), whole(note.indexOf("| 3"), end)], [T + "\n", T + "\n", T + "\n"]);
eq("table: up to the start of its first row only: the table is not in it", whole(0, start), "before\n\n");
eq("table: text without one is left alone", whole(0, 6), "before");

eq("table: found in a text; a rule under a sentence is none", [hasTable(T), hasTable("a | b\n--- | ---"), hasTable("text\n---\n| x"), hasTable("|a|")], [true, true, false, false]);
eq("table: does the text end in one", [endsInTable("x\n\n" + T), endsInTable(T + "\n"), endsInTable(T + "\n\nx | y"), endsInTable("a | b")], [true, false, false, false]);
eq("table: the break that was taken along stays", [keepBreak(T + "\n", "| n |"), keepBreak(T + "\n", "| n |\n"), keepBreak("text\n", "new"), keepBreak(T, "| n |")], ["| n |\n", "| n |\n", "new", "| n |"]);

const padded = "| a   | b   |\n| --- | --- |\n| 1   | 2   |\n| 3   | 4   |";
eq("table: only lined up anew is the same text", [linedUp(T, padded), linedUp(T, padded.replace("4", "5")), linedUp("a  b", "a b"), linedUp(T, padded + "\n")], [true, false, false, false]);

// Obsidian lines a table up by itself: the request about it stays; a real change to the text still takes it away
{
  const at = end + 1, base = EditorState.create({ doc: note, extensions: [taskMarks] }).update({ effects: markTask.of({ id: 1, from: at, to: at, point: true, sel: 0 }) }).state;
  const marks = (s: EditorState) => s.field(taskMarks).map(m => [m.sel, m.from]);
  eq("mark: the table was only lined up: the request stays, at the line below it", marks(base.update({ changes: { from: start, to: end, insert: padded } }).state), [[0, start + padded.length + 1]]);
  eq("mark: a cell was changed: the request is gone", marks(base.update({ changes: { from: start, to: end, insert: padded.replace("4", "5") } }).state), []);
}

eq("selected lines with a table in them are never offered as a list", [`before\n\n${T}\n`, T, "before\n| a | b |", "| a | b |\n| 1 | 2 |"].map(t => convertSelection(t, true, false).map(c => c.id)[0] ?? "none"), ["none", "none", "none", "table"]);
