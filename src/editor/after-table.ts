// Text of ours put into the note that ends with a table: the cursor goes to the line below it. Right at the end of a
// table Obsidian would move it into the last cell and start changing the table itself (seen in a real Obsidian, 12-25).
import { EditorState, type Extension } from "@codemirror/state";
import { tablesDrawn } from "./guard";
import { endsInTable } from "./table-range";

/** How much text before the cursor is looked at: enough for any table, whatever the note's length. */
const LOOK = 20000;

export function belowTable(): Extension {
  return EditorState.transactionFilter.of(tr => {
    if (!tr.docChanged || !(tr.isUserEvent("input.complete") || tr.isUserEvent("input.review")) || !tablesDrawn(tr.startState)) return tr;
    const doc = tr.newDoc, sel = tr.newSelection.main, line = doc.lineAt(sel.head);
    if (!sel.empty || sel.head !== line.to || !line.text.includes("|") || !endsInTable(doc.sliceString(Math.max(0, sel.head - LOOK), sel.head))) return tr;
    const last = line.number === doc.lines;
    return [tr, { ...(last ? { changes: { from: sel.head, insert: "\n" } } : {}), selection: { anchor: sel.head + 1 }, sequential: true }];
  });
}
