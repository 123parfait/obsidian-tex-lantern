// Picking sentences of an answer with a finger (iPhone test 12-23): a tap keeps the sentence, another tap lets it go,
// several may be kept; "Put into note" says how many. A swipe scrolls and a long press selects words as always:
// neither is a tap. A diagram or a picture is one thing: its words cannot be selected (styles), and a long press on it
// is a tap as well. Nothing is lit before the first tap. The keys do the same in talk-pick.ts.
import { pickingOf, selectedIn, setPicking, showPicking } from "./talk-pick";

/** What is taken as a whole. */
const WHOLE = ".mermaid, svg, img";
/** A press this long is no click any more on iOS (ms); the finger may move this far meanwhile (px). */
const LONG = 450, STILL = 10;

export function tapPick(dom: HTMLElement, a: HTMLElement, talk: number, answer: string) {
  let hadWords = false, down = { x: 0, y: 0, t: 0 }, pressed = false;
  // (heard before the box's own handler clears the selection)
  a.addEventListener("pointerdown", e => { pressed = false; hadWords = a.hasClass("has-mouse"); down = { x: e.clientX, y: e.clientY, t: Date.now() }; }, true);
  const toggle = (t: Element) => {
    const el = t.closest<HTMLElement>(".tl-talk-s");
    if (!el) return;
    const k = Number(el.dataset.k), picked = new Set(pickingOf(talk, answer).picked), on = !picked.delete(k);
    if (on) picked.add(k);
    const last = [...picked].pop(), to = { at: on ? k : last ?? k, picked };
    setPicking(talk, answer, to);
    showPicking(a, to);
    dom.toggleClass("is-picking", picked.size > 0);
    a.dispatchEvent(new CustomEvent("tl-pick", { bubbles: true, detail: { what: on ? "keep" : last === undefined ? "esc" : "drop" } }));
  };
  a.addEventListener("pointerup", e => {
    const t = e.target as Element, still = Math.hypot(e.clientX - down.x, e.clientY - down.y) < STILL;
    if (Date.now() - down.t < LONG || !still || !t.closest(WHOLE)) return;
    pressed = true;
    toggle(t);
  });
  a.addEventListener("click", e => {
    const t = e.target as Element;
    if (pressed) return; // the long press did it
    if (hadWords || selectedIn(a) || t.closest("a, button, textarea, input, [contenteditable='true']")) return;
    toggle(t);
  });
}
