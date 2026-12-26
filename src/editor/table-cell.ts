// ";;" typed in a cell of a table Obsidian draws. The cell is a small editor of its own, a finger wide: a box in there
// cannot be read, its answer cannot be a table, and Tab goes to the next cell. So the request is about the whole table
// and opens below it, in the note. (A table at the end of a note is always entered this way: selecting it, by mouse or
// keys, puts the cursor into its last cell.)
import { EditorView } from "@codemirror/view";
import { tableAt } from "./table-range";

/** The note around a table cell, and the table the cell is in (null: not a table cell). */
export function noteAround(view: EditorView): { view: EditorView; from: number; to: number } | null {
  const table = view.dom.closest<HTMLElement>(".cm-table-widget"), outer = table?.parentElement?.closest<HTMLElement>(".cm-editor");
  const note = outer ? EditorView.findFromDOM(outer) : null;
  if (!table || !note) return null;
  const at = tableAt(note.state.doc, note.state.doc.lineAt(note.posAtDOM(table)).number);
  return at ? { view: note, ...at } : null;
}
