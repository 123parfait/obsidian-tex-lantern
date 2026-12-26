// The seam between two pictures of a row: dragging it gives one what the other loses; a double click makes the row
// equally high again. Written into the note once, when the button is let go. Esc puts it back.
import type { EditorView } from "@codemirror/view";
import { glide } from "./glide";
import { picsAt, writeWidths } from "./widget";
import { evenWidths } from "./write";

const LEAST = 48; // px: a picture never gets narrower than this
const itemsOf = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>(".tl-ir-item"));

export function evenOut(view: EditorView, root: HTMLElement) {
  writeWidths(view, root, evenWidths(root.clientWidth, itemsOf(root).map(i => i.querySelector("img"))));
}

export function startSeam(e: PointerEvent, view: EditorView, root: HTMLElement, i: number) {
  if (e.button !== 0) return;
  e.preventDefault(); e.stopPropagation();
  const seam = e.currentTarget as HTMLElement, items = itemsOf(root), doc = seam.ownerDocument;
  const before = items.map(x => x.style.getPropertyValue("--tl-ir-share")), start = items.map(x => x.getBoundingClientRect().width);
  const widths = start.slice(), both = start[i] + start[i + 1];
  if (both < LEAST * 2) return;
  let moved = false;
  const set = (all: (string | number)[]) => items.forEach((x, k) => { x.setCssProps({ "--tl-ir-share": String(all[k]) }); });
  seam.setPointerCapture(e.pointerId);
  root.classList.add("is-sizing");
  const onMove = (m: PointerEvent) => {
    const dx = m.clientX - e.clientX;
    if (!moved && Math.abs(dx) < 3) return;
    moved = true;
    widths[i] = Math.min(both - LEAST, Math.max(LEAST, start[i] + dx));
    widths[i + 1] = both - widths[i];
    set(widths);
  };
  const stop = (keep: boolean) => {
    seam.removeEventListener("pointermove", onMove);
    seam.removeEventListener("pointerup", onUp);
    seam.removeEventListener("pointercancel", onCancel);
    doc.removeEventListener("keydown", onKey, true);
    root.classList.remove("is-sizing");
    if (keep && moved && picsAt(root).length === widths.length) writeWidths(view, root, widths.map(w => Math.floor(w)));
    else if (moved) glide(view, () => set(before));
    view.requestMeasure();
  };
  const onUp = () => stop(true), onCancel = () => stop(false);
  const onKey = (k: KeyboardEvent) => { if (k.key === "Escape") { k.preventDefault(); k.stopPropagation(); stop(false); } };
  seam.addEventListener("pointermove", onMove);
  seam.addEventListener("pointerup", onUp);
  seam.addEventListener("pointercancel", onCancel);
  doc.addEventListener("keydown", onKey, true);
}
