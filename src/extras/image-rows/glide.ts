// When pictures change places, everything on screen slides from where it was to where it is now: the pictures (with
// their size) and the text around them. Only the drawing moves; the note and the layout are final from the start, so
// typing on, or changing it again half way, is never held up.
import { type Extension, type Text, type Transaction } from "@codemirror/state";
import { EditorView, ViewPlugin } from "@codemirror/view";
import { picsOf } from "./rows";

export const GLIDE_MS = 240;
/** Quick at first, then settling. */
export const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const MOST_READ = 5000; // characters of an undo that are looked at for pictures

/** No movement: asked for in the system's settings, or not possible here. */
export function still(page: Document): boolean {
  const win = page.defaultView;
  return !win?.matchMedia || win.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof page.body.animate !== "function";
}

interface Look { pics: Map<string, { el: HTMLElement; box: DOMRect }>; lines: Map<Element, { top: number; text: string }> }

/** Where everything is right now, slides under way included. */
function look(view: EditorView): Look {
  const out: Look = { pics: new Map(), lines: new Map() }, seen = new Map<string, number>();
  for (const child of Array.from(view.contentDOM.children)) {
    const alone = child.matches(".tl-ir, .image-embed") || (!!child.querySelector(".image-embed") && !child.textContent?.trim());
    if (!alone) { out.lines.set(child, { top: child.getBoundingClientRect().top, text: child.textContent ?? "" }); continue; }
    for (const img of Array.from(child.querySelectorAll("img"))) {
      const n = seen.get(img.src) ?? 0, el = img.closest<HTMLElement>(".tl-ir-item") ?? img, box = el.getBoundingClientRect();
      seen.set(img.src, n + 1); // the same picture twice: told apart by their order
      if (box.width && box.height) out.pics.set(`${n} ${img.src}`, { el, box });
    }
  }
  return out;
}

const running = new WeakMap<EditorView, Animation[]>();

/** Slide from `was` to what the page shows now. */
function play(view: EditorView, was: Look) {
  if (!view.dom.isConnected) return;
  running.get(view)?.forEach(a => a.cancel());
  const now = look(view), all: Animation[] = [], timing = { duration: GLIDE_MS, easing: EASE };
  // Only what is on screen before or after moves: the rest of a long note costs nothing
  const { top: high, bottom: low } = view.scrollDOM.getBoundingClientRect();
  const seen = (a: number, b: number, tall: number) => Math.max(a, b) + tall > high && Math.min(a, b) < low;
  for (const [key, { el, box }] of now.pics) {
    const old = was.pics.get(key)?.box;
    if (!seen(old?.top ?? box.top, box.top, Math.max(old?.height ?? 0, box.height))) continue;
    if (!old) { all.push(el.animate([{ opacity: 0 }, { opacity: 1 }], timing)); continue; }
    const x = old.left - box.left, y = old.top - box.top, k = old.width / box.width;
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5 && Math.abs(k - 1) < 0.005) continue;
    const transformOrigin = "0 0";
    all.push(el.animate([{ transformOrigin, transform: `translate(${x}px, ${y}px) scale(${k})` }, { transformOrigin, transform: "none" }], timing));
  }
  // The editor draws some lines again, or puts another text into an old one: those are known by their text
  const gone = new Map<string, number[]>();
  for (const [el, { top, text }] of was.lines) if (now.lines.get(el)?.text !== text) gone.set(text, [...(gone.get(text) ?? []), top]);
  for (const [el, { top, text }] of now.lines) {
    const old = was.lines.get(el), y = (old?.text === text ? old.top : gone.get(text)?.shift() ?? top) - top;
    if (Math.abs(y) >= 0.5 && seen(top, top + y, el.clientHeight)) all.push(el.animate([{ transform: `translateY(${y}px)` }, { transform: "none" }], timing));
  }
  running.set(view, all);
  // The cursor and the selection may have been measured half way
  if (all.length) all[all.length - 1].onfinish = () => { if (view.dom.isConnected) view.requestMeasure(); };
}

/** Do a change of the drawing that is not a change of the note, and slide to it. */
export function glide(view: EditorView, change: () => void) {
  const was = still(view.dom.ownerDocument) ? null : look(view);
  change();
  if (was) play(view, was);
}

/** Written by this folder, or the undo of that. */
function movesPics(tr: Transaction): boolean {
  if (tr.isUserEvent("tl.picture-row")) return true;
  if (!tr.isUserEvent("undo") && !tr.isUserEvent("redo")) return false;
  const has = (doc: Text, from: number, to: number) => {
    const a = doc.lineAt(from).from, b = doc.lineAt(to).to;
    return b - a <= MOST_READ && doc.sliceString(a, b).split("\n").some(l => picsOf(l) !== null);
  };
  let yes = false;
  tr.changes.iterChangedRanges((fromA, toA, fromB, toB) => { yes ||= has(tr.startState.doc, fromA, toA) || has(tr.state.doc, fromB, toB); });
  return yes;
}

export const glidePictures: Extension = ViewPlugin.define(view => ({
  // Called before the page is drawn again, so it still shows how things were
  update(u) {
    if (!u.docChanged || !u.transactions.some(movesPics) || still(view.dom.ownerDocument)) return;
    const was = look(view);
    queueMicrotask(() => play(view, was));
  },
  destroy() { running.get(view)?.forEach(a => a.cancel()); },
}));
