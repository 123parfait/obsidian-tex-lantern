// TeX Lantern paused, or going on again (the light at the bottom right, the command, the settings): said once to every
// editor, so what it draws beside your lines goes and comes back at once, not at the next key or click (user 12-27).
// Paused = hidden, nothing more: every discussion, unsent question and choice stays as it is, a box you have open stays
// open, and an answer that comes meanwhile waits.
import { StateEffect } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { taskChanged } from "./task-marks";

/** true = on again, false = paused. */
export const switched = StateEffect.define<boolean>();

/** Tells the open editors. taskChanged: their marks are drawn again, and an answer waiting at the cursor shows again. */
export function tellSwitched(views: Iterable<EditorView>, on: boolean) {
  for (const v of [...views]) { try { v.dispatch({ effects: [switched.of(on), taskChanged.of(0)] }); } catch { /* that editor is closing */ } }
}
