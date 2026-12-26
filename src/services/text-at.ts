// The text around the cursor, as the rules of every feature see it. Read from the editor state on each keystroke.
import type { EditorState } from "@codemirror/state";
import { MathCtx, contextAt } from "../core";

/** The text around the cursor. scene = the note's folder (habits are also remembered per folder). */
export interface TextAt { textBefore: string; lineBefore: string; lineAfter: string; nextLine: string | null; pos: number; scene: string; ctx?: MathCtx;
  /** Where textBefore starts in the note (0 = the top). */
  offset?: number }

/**
 * How much of the note before the cursor the rules look at. A long note is not copied whole on every keystroke (a
 * 30,000-line note: about 1.5 MB each time, most of the time the plugin added to a keystroke); every rule only looks
 * near the cursor, into the formula it is in, or at the properties at the very top.
 */
export const BEFORE_WINDOW = 20000;

/** Where the text the rules see starts: the top of a short note, else a line break this far back (and never inside the formula at the cursor). */
export function windowStart(state: EditorState, pos: number, ctx: MathCtx): number {
  if (pos <= BEFORE_WINDOW) return 0;
  const want = Math.min(pos - BEFORE_WINDOW, ctx.mode !== "none" ? ctx.start - 400 : Infinity);
  const line = state.doc.lineAt(Math.max(0, want));
  return line.from === 0 ? 0 : line.from - 1; // starts with "\n": never mistaken for the note's first line
}

/** The text around the cursor of an editor state. */
export function textAt(state: EditorState, scene = ""): TextAt {
  const pos = state.selection.main.head;
  const line = state.doc.lineAt(pos), ctx = contextAt(state.doc, pos), offset = windowStart(state, pos, ctx);
  return {
    textBefore: state.doc.sliceString(offset, pos), offset,
    lineBefore: line.text.slice(0, pos - line.from),
    lineAfter: line.text.slice(pos - line.from),
    nextLine: line.number < state.doc.lines ? state.doc.line(line.number + 1).text : null,
    pos, scene, ctx, // the scan shared with the rest of this keystroke
  };
}
