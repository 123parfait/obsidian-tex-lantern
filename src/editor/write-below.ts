// Writing on under a discussion box, a request not sent yet, or an answer of AI that shows (user 12-27: a click on the empty space below it did nothing, the way there was the
// lantern's line and then Enter). A click there, or ↓ while AI thinks, goes to the next line. Where the box is under the
// note's last line, an empty line is made for it, and goes again when you leave it without a word: a click changes nothing.
import { type Extension, StateEffect, StateField, Transaction } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

const made = StateEffect.define<number | null>();
/** Where the line made for you starts, as long as nothing was written since. */
const madeLine = StateField.define<number | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(made)) return e.value;
    if (v === null || !tr.docChanged) return v;
    const at = tr.changes.mapPos(v, -1), line = tr.newDoc.lineAt(at);
    // Something stands on it, or it is not the last one any more: it is yours
    return line.from === at && !line.length && line.number === tr.newDoc.lines ? at : null;
  },
});

/** The cursor goes to the line after the one at `pos` (made when there is none). */
export function writeBelow(view: EditorView, pos: number) {
  const doc = view.state.doc, line = doc.lineAt(Math.min(pos, doc.length));
  if (line.number < doc.lines) view.dispatch({ selection: { anchor: doc.line(line.number + 1).from }, scrollIntoView: true });
  else view.dispatch({ changes: { from: doc.length, insert: "\n" }, selection: { anchor: doc.length + 1 }, effects: made.of(doc.length + 1), annotations: Transaction.addToHistory.of(false), scrollIntoView: true });
  view.focus();
}

/** Its box, or its answer, at the note's last line, when the click was below it. */
function boxAbove(view: EditorView, y: number): boolean {
  const boxes = Array.from(view.contentDOM.querySelectorAll<HTMLElement>(".tl-talk.is-open, .tl-ans, .tl-ans-line, .tl-askbox")), last = boxes[boxes.length - 1];
  return !!last && y > last.getBoundingClientRect().bottom && view.state.doc.lineAt(view.posAtDOM(last)).number === view.state.doc.lines;
}

export const writeOnBelow = (): Extension => [madeLine,
  EditorView.domEventHandlers({
    mousedown: (e, view) => {
      if (e.button !== 0 || e.shiftKey || view.state.readOnly || (e.target as HTMLElement).closest?.(".tl-talk, .tl-askbox") || !boxAbove(view, e.clientY)) return false;
      e.preventDefault();
      writeBelow(view, view.state.doc.length);
      return true;
    },
  }),
  ViewPlugin.define(view => ({ update(u: ViewUpdate) {
    const at = u.state.field(madeLine);
    if (at === null || !(u.selectionSet || u.docChanged) || u.state.selection.ranges.some(r => r.head === at)) return;
    window.setTimeout(() => {
      const now = view.state.field(madeLine, false);
      if (now === null || now === undefined || view.state.selection.main.head === now) return;
      view.dispatch({ changes: { from: now - 1, to: now }, effects: made.of(null), annotations: Transaction.addToHistory.of(false) });
    }, 0);
  } })),
];
