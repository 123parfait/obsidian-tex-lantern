// Where the box under the gray text goes, and how tall it may be.
import type { EditorView } from "@codemirror/view";
import { platform } from "../platform";
import { keysTop } from "./over-keys";

/** Room kept free under the box (Obsidian's status bar sits over the bottom of the note), and its smallest height. */
const BOTTOM_ROOM = 40, MIN_BOX_H = 120;
/** On a phone: the gap to Obsidian's toolbar above the keyboard, and the height the box may have when that toolbar is not there. */
const TOOLBAR_GAP = 6, PHONE_BOX_H = 260;
/** The line you are in never goes higher than this under the top of the note (Obsidian's round buttons float there). */
const PHONE_TOP = 110;

/** What is open goes no higher than this under the top of the note: the line it belongs to stays in sight (computer). */
const TOP_ROOM = 70;
type Seen = Pick<DOMRect, "top" | "bottom">;
/** Where what you can see of the note ends: over the status bar, which lies on the note's bottom edge. */
const bottomOf = (area: Seen, winH: number) => Math.min(area.bottom, winH) - BOTTOM_ROOM;
/** How far the note has to go up so that something reaching from `top` to `bottom` is in sight (0 = it is, or it cannot go higher). */
export const missing = (box: Seen, area: Seen, winH: number) => Math.max(0, Math.ceil(Math.min(box.bottom - bottomOf(area, winH), box.top - area.top - TOP_ROOM)));

/** What you see of the note, without its scroll bar: a box that ends under the bar makes the note scroll sideways. */
function areaOf(view: EditorView) {
  const s = view.scrollDOM, { top, bottom, left, right } = s.getBoundingClientRect();
  return { top, bottom, left, right: Math.min(right, left + s.clientLeft + s.clientWidth) };
}
const measured = (view: EditorView, el: HTMLElement) => ({ box: el.getBoundingClientRect(), area: areaOf(view), winH: el.win?.innerHeight ?? Infinity });

/**
 * Something was opened at your cursor (the request box, a discussion): the note goes up when it would end below what
 * you see (user test 12-25: on the last line it all stood under the window). Only for what you opened yourself.
 */
export function reveal(view: EditorView, el: HTMLElement | null | undefined) {
  if (!el || platform.touch) return; // a phone has its sheet
  view.requestMeasure({ key: el, read: () => measured(view, el), write: m => { if (el.isConnected && m.box.height) view.scrollDOM.scrollTop += missing(m.box, m.area, m.winH); } });
}

/** It grows (found notes under the question, an answer being written): its end stays in sight if it was, and never when you had scrolled away. */
export function followGrowth(view: EditorView, el: HTMLElement) {
  if (platform.touch || typeof ResizeObserver === "undefined") return;
  let last = 0;
  new ResizeObserver(() => {
    const { box, area, winH } = measured(view, el), before = last;
    last = box.height;
    if (!before || box.height <= before || box.bottom - (box.height - before) > bottomOf(area, winH) || box.bottom < area.top) return;
    reveal(view, el);
  }).observe(el);
}

/** What each editor last moved up for: drawn again (you scrolled away and back), it does not move the note once more. */
const moved = new WeakMap<EditorView, string>();

/** The box each editor shows now, and how to place it again. One watcher for each editor, not one for each box. */
const shown = new WeakMap<EditorView, { box: HTMLElement; again: () => void }>();
/** The note got narrower or wider (window, side bar) while the box stays open: it gets its place and width once more. */
function onResize(view: EditorView, box: HTMLElement, again: () => void) {
  const first = !shown.has(view);
  shown.set(view, { box, again });
  if (first) new ResizeObserver(() => { const s = shown.get(view); if (s?.box.isConnected) s.again(); }).observe(view.scrollDOM);
}

/** The box is the same one, only the words before it are not: the note does not move, the box gets its place once more. */
export function placeAgain(view: EditorView, wrap: HTMLElement) { const s = shown.get(view); if (s && wrap.contains(s.box)) s.again(); }

/**
 * The box starts at the cursor; near the right edge of a narrow note (a phone) it moves left to stay inside,
 * and it is never taller or wider than the part of the note you can see below and right of it. `key` = it is worth
 * moving the note up for (an answer, a preview), once for each key.
 */
export function keepInside(view: EditorView, h: HTMLElement, key = "") {
  if (platform.touch) { keepInsidePhone(view, h); return; }
  const may = !!key && moved.get(view) !== key;
  if (key) moved.set(view, key);
  const again = (lift = may) => view.requestMeasure({
    key: h,
    read: () => ({ ...measured(view, h), need: h.scrollHeight + 2 }),
    write: ({ box, area, winH, need }) => {
      if (!h.isConnected || !box.width) return;
      const up = lift ? missing({ top: box.top, bottom: box.top + Math.min(need, winH * 0.7) }, area, winH) : 0;
      if (up) view.scrollDOM.scrollTop += up;
      // A long answer: the box ends above the bottom of what you see (and the status bar), so its drag corner
      // stays reachable; what does not fit scrolls inside the box
      place(h, box, area, Math.max(MIN_BOX_H, Math.round(bottomOf(area, winH) - (box.top - up))));
    },
  });
  again();
  onResize(view, h, () => again(false));
  if (!may) return;
  const watch = new ResizeObserver(() => { if (h.isConnected) again(); else watch.disconnect(); }); // its preview is drawn a moment later
  h.querySelectorAll(".tl-preview").forEach(p => watch.observe(p));
}

function place(h: HTMLElement, box: DOMRect, area: Pick<DOMRect, "left" | "right">, maxH: number) {
  const left = box.left - (parseFloat(h.style.getPropertyValue("--tl-shift")) || 0), over = left + box.width - (area.right - 8);
  const shift = over > 0 ? -Math.min(over, Math.max(0, left - area.left - 4)) : 0;
  h.setCssProps({ "--tl-shift": shift ? `${Math.round(shift)}px` : "", "--tl-max-h": `${maxH}px`, "--tl-max-w": `${Math.max(160, Math.round(area.right - 8 - left - shift))}px` });
}

/**
 * A phone: what you can see ends at Obsidian's toolbar above the keyboard. The size the browser gives for "what you can
 * see" was too small there and cut a three-line preview in half (iPhone test 12-23), so the toolbar itself (or our bar in its place) is measured.
 * No room under the line: the note goes up by what is missing, so the box covers nothing you wrote before (12-23). Only
 * where it cannot go up, and there is more room above, the box goes over the line. Looked at again when its preview has been drawn.
 */
function keepInsidePhone(view: EditorView, h: HTMLElement) {
  const again = () => view.requestMeasure({
    key: h,
    read: () => {
      return { box: h.getBoundingClientRect(), line: h.parentElement?.getBoundingClientRect(), need: h.scrollHeight + 2, area: areaOf(view), bar: keysTop(h.ownerDocument), left: view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight - view.scrollDOM.scrollTop };
    },
    write: ({ box, line, need, area, bar, left }) => {
      if (!h.isConnected || !box.width || !line) return;
      const top = h.hasClass("tl-above") ? line.bottom + 2 : box.top;
      const known = bar !== null && bar > line.bottom, below = known ? bar - TOOLBAR_GAP - top : PHONE_BOX_H, above = line.top - area.top - TOOLBAR_GAP;
      const missing = Math.ceil(need - below);
      if (known && missing > 0 && missing <= left && line.top - missing >= area.top + PHONE_TOP) {
        h.removeClass("tl-above");
        view.scrollDOM.scrollTop += missing;
        again();
        return;
      }
      const up = known && need > below && above > below;
      h.toggleClass("tl-above", up);
      place(h, box, area, Math.round(Math.max(MIN_BOX_H, up ? above : below)));
    },
  });
  again();
  const watch = new ResizeObserver(() => { if (h.isConnected) again(); else watch.disconnect(); });
  h.querySelectorAll(".tl-preview").forEach(p => watch.observe(p));
}
