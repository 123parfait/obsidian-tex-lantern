// A button drawn inside the note (gray text, a discussion): pressing it never takes the keyboard away from the note.
// With a mouse it acts on the press. With a finger it acts when the finger lifts: iOS moves the focus only after the
// press, from the touch itself, so a button that was already gone by then closed the keyboard (iPhone test 12-23).
import type { EditorView } from "@codemirror/view";

const SLIPPED = 24; // px: the finger moved on, it was a swipe and not a press

/** Something that opens a menu: only when the mouse is let go. Opened on the press, that same button let go closed the menu again (user 12-28). */
export const pressMenu = (el: HTMLElement, run: () => void) => press(el, run, undefined, true);

/** Call `run` when `el` is pressed. note = the editor that keeps the keyboard; up = with a mouse only when it is let go there. */
export function press(el: HTMLElement, run: () => void, note?: EditorView, up = false) {
  const quiet = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
  let from: { x: number; y: number } | null = null;
  el.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch") { e.stopPropagation(); return; }
    quiet(e);
    if (!e.button && !up) run(); // the right button opens a menu, where there is one
  });
  if (up) el.addEventListener("click", e => { quiet(e); run(); }); // (a finger's click never comes: its touchend is taken)
  el.addEventListener("mousedown", quiet);
  el.addEventListener("touchstart", e => {
    quiet(e);
    const t = e.touches.length === 1 ? e.touches[0] : null;
    from = t && { x: t.clientX, y: t.clientY };
  }, { passive: false });
  el.addEventListener("touchend", e => {
    quiet(e);
    const t = e.changedTouches[0], was = from;
    from = null;
    if (!was || !t || Math.hypot(t.clientX - was.x, t.clientY - was.y) > SLIPPED) return;
    if (note) keepIn(note);
    run();
    if (note) keepIn(note);
  });
  el.addEventListener("touchcancel", () => { from = null; });
}

/** The same inside gray text, which is drawn anew by what you press: on the last event of the press, or that one would hit what stands there then. */
export function pressLast(el: HTMLElement, run: () => void) {
  el.addEventListener("mousedown", e => { e.preventDefault(); e.stopPropagation(); if (!e.button) run(); });
}

/** Nothing has the keyboard any more: back into the note. Something else has it now (a window that opened): left alone. */
function keepIn(note: EditorView) {
  const page = note.dom.ownerDocument, a = page.activeElement;
  if ((!a || a === page.body) && !page.querySelector(".modal-container")) note.focus();
}
