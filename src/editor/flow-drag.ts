// Dragging a box of a drawn flowchart (0.5.5 灯笺 ⑧): it follows the mouse with its lines, and where you let go it stays:
// one line in the code (core/flow-place.ts), one undo. Esc while dragging leaves it where it was. By a finger the same; a
// second finger or a call coming in leaves it where it was.
import type { Flow } from "../core/flow";
import { type Places, readPlaces } from "../core/flow-place";
import { moveBoxes, snapped } from "./flow-move";

const FAR = 4, FAR_FINGER = 8;
const at = (e: MouseEvent | TouchEvent) => ("touches" in e ? e.touches[0] ?? e.changedTouches[0] : e);

/** Watches a press on box `id`: `click` when it hardly moved, `drop` with the new places otherwise. A finger that moves
 *  over a box it may not drag (`can` false) is turning the page: nothing happens. */
export function pressBox(e: MouseEvent | TouchEvent, o: { svg: SVGSVGElement; id: string; code: string; flow: Flow; can: boolean; click(): void; start(): void; drop(p: Places): void }) {
  const win = o.svg.ownerDocument.defaultView ?? window, was = readPlaces(o.code), old = was[o.id] ?? [0, 0];
  const scale = (o.svg.getBoundingClientRect().width || 1) / (o.svg.viewBox.baseVal.width || 1), box = o.svg.querySelector(`[data-id="${CSS.escape(o.id)}"]`);
  const finger = "touches" in e, first = at(e), x0 = first.clientX, y0 = first.clientY, far = finger ? FAR_FINGER : FAR;
  const part = o.svg.closest(".cm-embed-block");
  let going = false, slid = false, now: [number, number] = [old[0], old[1]];
  const show = (p: Places, grow: boolean) => moveBoxes(o.svg, o.flow, p, grow);
  const move = (m: MouseEvent | TouchEvent) => {
    if ("touches" in m && m.touches.length > 1) { stop(); return; }
    const p = at(m), x = p.clientX - x0, y = p.clientY - y0;
    if (!going) {
      if (Math.hypot(x, y) < far) return;
      slid = true;
      if (!o.can) return;
      going = true; o.start();
      o.svg.classList.add("tl-flow-dragging"); part?.classList.add("tl-part-dragged"); box?.classList.add("tl-flow-held");
    }
    m.preventDefault(); if (finger) m.stopPropagation();
    now = snapped(o.svg, o.id, [old[0] + x / scale, old[1] + y / scale]);
    show({ ...was, [o.id]: now }, false);
  };
  // (a finger's events keep coming to the element it went down on, wherever it goes)
  const on = finger ? e.target as Element : win, names = finger ? ["touchmove", "touchend"] : ["mousemove", "mouseup"];
  const end = () => {
    on.removeEventListener(names[0], move as EventListener, true); on.removeEventListener(names[1], up as EventListener, true); on.removeEventListener("touchcancel", stop, true); win.removeEventListener("keydown", key, true);
    o.svg.classList.remove("tl-flow-dragging"); part?.classList.remove("tl-part-dragged"); box?.classList.remove("tl-flow-held");
  };
  const stop = () => { end(); if (going) show(was, true); };
  const up = (m: MouseEvent | TouchEvent) => {
    end();
    if (!going && finger && slid) return;
    if (!going) { if (finger) m.preventDefault(); o.click(); return; } // (a tap is all used up: no mouse press after it)
    m.preventDefault(); m.stopPropagation(); o.drop({ ...was, [o.id]: now });
  };
  const key = (k: KeyboardEvent) => { if (k.key !== "Escape") return; k.preventDefault(); k.stopPropagation(); stop(); };
  on.addEventListener(names[0], move as EventListener, { capture: true, passive: false }); on.addEventListener(names[1], up as EventListener, true); on.addEventListener("touchcancel", stop, true); win.addEventListener("keydown", key, true);
}
