// Obsidian's own Vim key bindings (Settings → Editor). With them on, Esc is Vim's key: it is hit by habit, to leave
// insert mode or just to be sure of normal mode. So TeX Lantern's Esc is gentle there (editor/keys.ts): it only
// closes what shows (gray text, an answer, a discussion box) and never cancels a request, drops an answer or takes
// typed text away; in insert mode Vim gets the key as well, so one Esc still leaves insert mode.
import type { EditorView } from "@codemirror/view";

/** "" = Vim keys are off; else the mode Vim is in. Read from what Vim keeps on the editor; anything else counts as off. */
export function vimMode(view: EditorView): "" | "insert" | "normal" {
  const vim = (view as unknown as { cm?: { state?: { vim?: { insertMode?: boolean } | null } } }).cm?.state?.vim;
  return !vim || typeof vim !== "object" ? "" : vim.insertMode ? "insert" : "normal";
}
