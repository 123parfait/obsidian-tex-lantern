// When may TeX Lantern act at all? One place for the rules every key and the gray text follow.
import { EditorState, type Text } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { MarkdownView, editorInfoField, editorLivePreviewField } from "obsidian";
import { hasTable } from "./table-range";

/**
 * Only in a normal note editor. Canvas cards, table cells and other small editors keep Obsidian's own behaviour
 * (gray text and boxes there would sit in the wrong place, and Tab has jobs of its own there).
 */
export function normalEditor(state: EditorState): boolean {
  const info = state.field(editorInfoField, false);
  return !info || info instanceof MarkdownView;
}

/** The text an input method was taken as done with, though it never said so (editor/touch-look.ts). */
const done = new WeakMap<EditorView, Text>();
export const settled = (view: EditorView) => { done.set(view, view.state.doc); };
/** An input method is at work (pinyin not chosen yet): the keys and the text are its own. */
export const composing = (view: EditorView) => view.composing && done.get(view) !== view.state.doc;

const IN_SMALL_EDITOR = ".canvas-node, .table-cell-wrapper, .cm-table-widget";

/**
 * A key (Tab, Esc, Backspace, …) may only be taken when: no input method is composing (pinyin: Tab/Esc/Enter are
 * the input method's), exactly one cursor and nothing selected (selected lines + Tab = indent, as always),
 * and it is a normal note editor.
 */
export function mayTakeKey(view: EditorView): boolean {
  const sel = view.state.selection;
  return !composing(view) && sel.ranges.length === 1 && sel.main.empty && normalEditor(view.state) && !view.dom.closest(IN_SMALL_EDITOR);
}

/** A small editor inside the note (an Obsidian table cell, a canvas card): nothing of ours is drawn there. */
export const inSmallEditor = (view: EditorView) => !normalEditor(view.state) || !!view.dom.closest(IN_SMALL_EDITOR);

/** The same, for gray text about the selection: the selection must still be exactly what it was made for (inCell: a table cell counts too). */
export function mayTakeSelectionKey(view: EditorView, from: number, to: number, inCell = false): boolean {
  const sel = view.state.selection;
  return !view.composing && sel.ranges.length === 1 && sel.main.from === from && sel.main.to === to && normalEditor(view.state) && !view.dom.closest(inCell ? ".canvas-node" : IN_SMALL_EDITOR);
}

/** Tables are drawn here (not source mode, where each row is a line of its own). */
export const tablesDrawn = (state: EditorState) => state.field(editorLivePreviewField, false) !== false;
/** Text with a drawn table in it: nothing can be shown or pointed at inside that, so a rewrite of it is taken as a whole, not change by change. */
export const inOnePiece = (state: EditorState, from: number, to: number) => tablesDrawn(state) && hasTable(state.sliceDoc(from, to));
