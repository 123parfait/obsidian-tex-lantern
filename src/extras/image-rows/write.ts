// Writing a row back into the note: always one step to undo, and the cursor never left on the row
// (that would show its text instead of the pictures).
import { isolateHistory } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { type At, type Edit, type Goal, type Pic, equalWidths, moveEdits, picsOf, rowText } from "./rows";
import { roomFor, shapeOf } from "./row-dom";

/** Leave the note alone when it cannot be written in (the reading view, a locked note). */
export function write(view: EditorView, edits: Edit[], userEvent: string) {
  if (view.state.readOnly) return;
  const changes = view.state.changes(edits), doc = changes.apply(view.state.doc);
  let head = changes.mapPos(view.state.selection.main.head, 1);
  let line = doc.lineAt(head);
  if (picsOf(line.text)) {
    while (line.number < doc.lines && picsOf(line.text)) line = doc.line(line.number + 1);
    if (picsOf(line.text)) { line = doc.lineAt(head); while (line.number > 1 && picsOf(line.text)) line = doc.line(line.number - 1); head = line.to; } else head = line.from;
  }
  view.dispatch({ changes, selection: { anchor: head }, userEvent, annotations: isolateHistory.of("full") });
}

export function writeLine(view: EditorView, n: number, pics: Pic[], widths: number[] | null) {
  const line = view.state.doc.line(n), insert = rowText(pics.map(p => p.raw), widths);
  if (insert !== line.text) write(view, [{ from: line.from, to: line.to, insert }], "tl.picture-row");
}

/** The width of a line of text in this editor. */
export function lineWidth(view: EditorView): number {
  const css = getComputedStyle(view.contentDOM);
  return view.contentDOM.clientWidth - (parseFloat(css.paddingLeft) || 0) - (parseFloat(css.paddingRight) || 0);
}

/** Widths that make these pictures equally high in the room they have; null when their sizes are not known yet. */
export const evenWidths = (width: number, imgs: (HTMLImageElement | null)[]) => equalWidths(imgs.map(shapeOf), roomFor(width, imgs));

/** Do a move. `imgs` = the pictures on screen by link (for their shapes). */
export function move(view: EditorView, from: At, to: Goal, imgs: Map<string, HTMLImageElement>): boolean {
  const edits = moveEdits(view.state.doc, from, to, pics => evenWidths(lineWidth(view), pics.map(p => imgs.get(p.link) ?? null)));
  if (!edits) return false;
  write(view, edits, "tl.picture-row");
  return true;
}
