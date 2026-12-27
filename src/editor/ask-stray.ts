// Keys that miss the open request box (user test 12-25): Obsidian draws a table anew right after the box opened next to
// it, the box loses the keyboard for a moment, and what you type would replace the text the request is about. While the
// cursor of the note stands where it stood when the box opened, you did not go anywhere: the keys are the box's.
import { type Extension, Prec } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import { T } from "../i18n";
import { platform } from "../platform";
import { askBoxField, askingHere, closeBox, focusBox } from "./ask-box";
import { ctls } from "./ask-box-dom";

/** The box is open and nothing in the note was clicked or moved since. */
export function stillAsking(view: EditorView): boolean {
  return !platform.touch && !!view.state.field(askBoxField, false)?.at && askingHere(view.state);
}

/** The box could not be drawn at all: closed, its words kept, and the text it was about not left selected for the next key to replace. */
function giveUp(view: EditorView) {
  const b = view.state.field(askBoxField, false);
  if (!b || focusBox(view)) return;
  closeBox(view, "keep");
  if (b.sel) view.dispatch({ selection: { anchor: Math.min(b.sel.to, view.state.doc.length) } });
  new Notice(T("这里放不下输入框，请换一行再打 ;;（写了的字留着，按 ↑ 找回）", "The request box cannot be shown here: type ;; on another line (your words are kept, ↑ brings them back)"));
}

/** The lantern key while a question waits (you clicked somewhere else): the cursor goes back into it, wherever it is. */
export function backToBox(view: EditorView): boolean {
  const b = view.state.field(askBoxField, false);
  if (!b || platform.touch) return false;
  if (focusBox(view)) return true;
  view.dispatch({ effects: EditorView.scrollIntoView(b.pos, { y: "center" }) }); // scrolled away: it is drawn first
  window.setTimeout(() => focusBox(view), 60);
  return true;
}

export const strayKeys = (): Extension => Prec.highest(EditorView.inputHandler.of((view, _from, _to, text) => {
  if (!stillAsking(view) || view.composing) return false;
  const input = ctls.get(view)?.input;
  if (input) {
    input.value += text.replace(/\r?\n/g, " ");
    input.dispatchEvent(new Event("input"));
    input.setSelectionRange(input.value.length, input.value.length);
  }
  if (!focusBox(view)) {
    view.dispatch({ effects: EditorView.scrollIntoView(view.state.field(askBoxField)?.pos ?? 0) });
    window.setTimeout(() => giveUp(view), 60);
  }
  return true;
}));
