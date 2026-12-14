// When may TeX Lantern act at all? One place for the rules every key and the gray text follow.
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { MarkdownView, editorInfoField } from "obsidian";

/**
 * Only in a normal note editor. Canvas cards, table cells and other small editors keep Obsidian's own behaviour
 * (gray text and boxes there would sit in the wrong place, and Tab has jobs of its own there).
 */
export function normalEditor(state: EditorState): boolean {
  const info = state.field(editorInfoField, false);
  return !info || info instanceof MarkdownView;
}
const IN_SMALL_EDITOR = ".canvas-node, .table-cell-wrapper, .cm-table-widget";

/**
 * A key (Tab, Esc, Backspace, …) may only be taken when: no input method is composing (pinyin: Tab/Esc/Enter are
 * the input method's), exactly one cursor and nothing selected (selected lines + Tab = indent, as always),
 * and it is a normal note editor.
 */
export function mayTakeKey(view: EditorView): boolean {
  const sel = view.state.selection;
  return !view.composing && sel.ranges.length === 1 && sel.main.empty && normalEditor(view.state) && !view.dom.closest(IN_SMALL_EDITOR);
}

/** The same, for gray text about the selection: the selection must still be exactly what it was made for. */
export function mayTakeSelectionKey(view: EditorView, from: number, to: number): boolean {
  const sel = view.state.selection;
  return !view.composing && sel.ranges.length === 1 && sel.main.from === from && sel.main.to === to && normalEditor(view.state) && !view.dom.closest(IN_SMALL_EDITOR);
}
