// Who gets a key (design baseline 1.0, "按键冲突的优先级"). One key can mean several things: Tab can pick an input
// method's word, jump in an Obsidian table, indent a list, take gray text, jump to the next spot of a template, or act
// in a discussion box. It is decided from the top down, and the first layer that holds keeps the key:
//   1  an input method is composing                                  → the input method
//   2  the keyboard focus is in a box of its own (request box,       → that box or menu
//      toolbar, lantern menu, discussion, side-by-side panel)
//   3  an edit you started on purpose (an Obsidian table cell,       → that editor (TeX Lantern stays out)
//      a canvas card, any small editor inside the note)
//   4  gray text of TeX Lantern you can see, and that still holds    → TeX Lantern takes it
//   5  anything else                                                 → Obsidian, as without the plugin
// It goes by the real keyboard focus (document.activeElement), never by what the screen seems to show: the bug of
// practice level 8 was a screen showing one place while the keys went to another.
// The same order for each key TeX Lantern has (what each layer does with it):
//   Tab       1 word chosen · 2 the box's own Tab (send, choose) · 3 next cell · 4 take the gray text, else the next
//             spot of a template · 5 jump out of a closing bracket in math, else Obsidian (indent)
//   Esc       1 composing cancelled · 2 the box closes, back where you were · 3 the cell editor's · 4 the gray text
//             goes (a finished answer folds) · 5 Obsidian (and Vim) as always
//   Enter     1 word confirmed · 2 picking an answer: take it; a sentence being edited: back to picking; the
//             request box / ask line: send; a menu: choose · 3, 4, 5 Obsidian: Enter never takes gray text
//   lantern   1 nothing · 2 the box's own · 3 nothing · then by what is there: text selected → the selection
//   key       toolbar; a question not sent yet → back into it; at a discussion → into it; a ready discussion offered → the panel; nothing selected →
//             the lantern menu (the same as the lantern on an empty line). It never asks AI by itself.
//   Boxes, lists and windows of TeX Lantern share four keys (user 12-26: no extra ones): the arrows move, Enter does
//   it, Esc goes back, Delete takes away (a discussion: asked first). key-table.ts lists them where you are.
import type { EditorView } from "@codemirror/view";

export type KeyOwner = "ime" | "box" | "edit" | "ghost" | "native";
/** Where the keyboard focus really is: the note's text, a box of TeX Lantern's own, or somewhere else. */
export type FocusAt = "note" | "box" | "away";
export interface KeyFacts {
  composing: boolean;
  focus: FocusAt;
  /** A small editor inside the note (an Obsidian table cell, a canvas card) has the keys. */
  edit: boolean;
  /** Gray text (or a template's spots) of TeX Lantern can be seen at the cursor. */
  ghost: boolean;
}

/** The layer that gets the key: the first that holds, from the top. */
export function keyOwner(f: KeyFacts): KeyOwner {
  if (f.composing) return "ime";
  if (f.focus !== "note") return "box";
  if (f.edit) return "edit";
  return f.ghost ? "ghost" : "native";
}

/** The boxes of TeX Lantern that have keys of their own (outside the note's text, or drawn inside it as widgets). */
const OWN_BOXES = ".tl-lmenu, .tl-selbar, .tl-panel, .tl-talk, .tl-askbox, .tl-trial";
const SMALL_EDITORS = ".canvas-node, .table-cell-wrapper, .cm-table-widget";

export function focusOf(view: EditorView): FocusAt {
  const doc = view.dom?.ownerDocument as Document | undefined;
  if (!doc) return "note"; // no page to ask (a test's editor stand-in): the keys are the note's
  const a = doc.activeElement;
  if (!a || a === doc.body) return "away";
  if (a === view.contentDOM) return "note";
  if (a.closest(OWN_BOXES)) return "box";
  return "away";
}

/** The facts for a key in this editor now (`ghost`: what the key would act on can be seen). */
export function keyFacts(view: EditorView, ghost: boolean): KeyFacts {
  return { composing: view.composing, focus: focusOf(view), edit: !!view.dom?.closest?.(SMALL_EDITORS), ghost };
}
