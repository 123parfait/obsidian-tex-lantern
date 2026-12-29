// The way from the editor to 讨论搜索 (ui/talk-search.ts, an Obsidian popup the editor cannot make by itself): the
// lantern key with nothing selected opens it (spec v0.9: Alt+/ = 讨论搜索; with a selection, the selection bar).
import type { EditorView } from "@codemirror/view";

type Opener = (view: EditorView | null, back?: () => void) => void;
let opener: Opener | null = null;
export function setSearchOpener(f: Opener | null) { opener = f; }
/** Opens 讨论搜索 for this editor (null = no note open: all of them; false = it cannot be opened here). back = the menu it was chosen in. */
export function openSearch(view: EditorView | null, back?: () => void): boolean { if (!opener) return false; opener(view, back); return true; }
