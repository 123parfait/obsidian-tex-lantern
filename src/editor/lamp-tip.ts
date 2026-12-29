// The small card beside a lantern you point at (0.5.5, picture approved by the user 12-27): what was asked, and under it
// in small gray words how far it is, with a dot in the lantern's own colour. It stands to the right of the lantern and
// never on your text: where two lines of it would touch the lines around, it is one line; where there is no room at the
// right, it goes below. Drawn over the note, never part of it. A finger cannot point: none on a phone or tablet.
import type { EditorView } from "@codemirror/view";
import { platform } from "../platform";
import type { LampKind } from "./lamps";

export interface LampTip { ask: string; state: string; kind: LampKind | "none" }

/** The pause before it shows, so that a mouse passing by shows nothing. */
const PAUSE = 300;
const GAP = 8;
let close: (() => void) | undefined;

/** Pointing at `el` shows the card; a screen reader hears the same words at the mark (`dot`). */
export function lampTip(view: EditorView, el: HTMLElement, dot: HTMLElement, tip: LampTip) {
  dot.setAttribute("role", "img");
  dot.setAttribute("aria-label", `${tip.state} · ${tip.ask}`);
  if (platform.touch) return;
  el.addEventListener("mouseenter", () => {
    close?.();
    const win = el.ownerDocument.defaultView ?? window, wait = win.setTimeout(() => { close = el.isConnected ? show(view, el, tip) : undefined; }, PAUSE);
    close = () => { win.clearTimeout(wait); close = undefined; };
  });
  el.addEventListener("mouseleave", () => close?.());
}

/** The lantern is gone or was drawn again: its card goes too. */
export const closeLampTip = () => close?.();

function show(view: EditorView, el: HTMLElement, tip: LampTip): () => void {
  const doc = el.ownerDocument, card = doc.body.createDiv({ cls: "tl-lamp-tip" });
  card.setAttribute("aria-hidden", "true"); // said at the mark already
  card.createDiv({ cls: "tl-lamp-tip-ask", text: tip.ask });
  const state = card.createDiv({ cls: "tl-lamp-tip-state" });
  if (tip.kind !== "none") state.createSpan({ cls: `tl-lamp-tip-dot is-${tip.kind}` });
  state.createSpan({ text: tip.state });
  place(view, el, card);
  const off = () => {
    for (const t of ["pointerdown", "keydown", "scroll", "wheel"]) doc.removeEventListener(t, off, true);
    card.remove();
    close = undefined;
  };
  for (const t of ["pointerdown", "keydown", "scroll", "wheel"]) doc.addEventListener(t, off, { capture: true, passive: true });
  return off;
}

/** To the right of the lantern in two lines or, between lines of text, in one; else below or above; long words are cut. */
function place(view: EditorView, el: HTMLElement, card: HTMLElement) {
  const at = el.getBoundingClientRect(), pane = view.dom.getBoundingClientRect(), around = textAround(view, el), state = card.lastElementChild!;
  const right = at.right + GAP, room = pane.right - 4 - right;
  const put = (x: number, y: (h: number) => number, w: number, one = false) => {
    card.classList.toggle("is-one", one);
    card.style.setProperty("--tl-tip-w", `${Math.max(0, Math.round(w))}px`);
    const r = card.getBoundingClientRect(), left = Math.max(pane.left + 4, Math.min(x, pane.right - 4 - r.width)), top = y(r.height);
    card.style.setProperty("--tl-tip-x", `${Math.round(left)}px`);
    card.style.setProperty("--tl-tip-y", `${Math.round(top)}px`);
    return state.scrollWidth <= state.clientWidth && card.scrollWidth <= card.clientWidth && top >= pane.top && top + r.height <= pane.bottom
      && !around.some(t => t.left < left + r.width && t.right > left && t.top < top + r.height && t.bottom > top);
  };
  const middle = (h: number) => (at.top + at.bottom - h) / 2, below = () => at.bottom + 4, wide = Math.min(320, pane.width - 8);
  if (room > 0 && (put(right, middle, Math.min(room, 320)) || put(right, middle, Math.min(room, 440), true))) return;
  if (put(at.left, below, wide) || put(at.left, h => at.top - 4 - h, wide)) return;
  put(at.left, below, wide);
}

/** Where the words (or a table, a drawing) of the lantern's line and its neighbours are on the screen. */
function textAround(view: EditorView, el: HTMLElement): DOMRect[] {
  let line: Element | null = el;
  while (line && line.parentElement !== view.contentDOM) line = line.parentElement;
  const out: DOMRect[] = [], own = el.getBoundingClientRect(), near = Array.from(view.contentDOM.children), i = line ? near.indexOf(line) : -1;
  for (const l of i < 0 ? [] : near.slice(Math.max(0, i - 3), i + 4)) {
    const range = el.ownerDocument.createRange();
    range.selectNodeContents(l);
    out.push(...Array.from(range.getClientRects()).filter(r => r.width > 1 && !(r.left >= own.left && r.right <= own.right && r.top >= own.top - 8 && r.bottom <= own.bottom + 8)));
  }
  return out;
}
