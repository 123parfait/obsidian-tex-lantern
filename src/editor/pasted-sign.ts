// A line pasted with its ";;" in front opens no request box: only signs you type do (ask-trigger.ts), so that text from
// elsewhere never asks AI anything. It is said once, small and gray behind that line, and goes with the next thing you
// do (user 12-28: it looked broken). Not in code or a formula, where ;; is what was meant.
import { type EditorState, type Extension, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { T } from "../i18n";
import { placeAllows, signsOf, triggerAtEnd } from "./ask-sign";

class Note extends WidgetType {
  eq() { return true; }
  toDOM() { return createSpan({ cls: "tl-pasted-sign", text: T("粘贴的 ;; 不会打开输入框，要自己打出来", "A pasted ;; opens no box: type it yourself") }); }
}
const note = Decoration.widget({ widget: new Note(), side: 1 });

/** Where the line that was pasted with the sign in front ends (-1 = none). */
export function pastedSign(state: EditorState, from: number, text: string, trigger: string): number {
  const line = state.doc.lineAt(from), sign = signsOf(trigger), t = line.text.trim(), lead = line.from + line.text.indexOf(t);
  let n = 0;
  while (sign(t.charAt(n)) && n < t.length) n++;
  // (all of the signs came with it, and words after them)
  if (!n || n === t.length || from > lead || !text.trim() || !triggerAtEnd(t.slice(0, n), n, trigger)) return -1;
  return placeAllows(state, lead) ? line.to : -1;
}

export function pastedSigns(trigger: () => string, on: (s: EditorState) => boolean): Extension {
  return StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(set, tr) {
      if (tr.docChanged && tr.isUserEvent("input.paste") && on(tr.state)) {
        let n = 0, at = 0, text = "";
        tr.changes.iterChanges((_a, _b, from, _to, t) => { n++; at = from; text = t.toString(); });
        const end = n === 1 ? pastedSign(tr.state, at, text, trigger()) : -1;
        return end < 0 ? Decoration.none : Decoration.set(note.range(end));
      }
      return tr.docChanged || tr.selection ? Decoration.none : set;
    },
    provide: f => EditorView.decorations.from(f),
  });
}
