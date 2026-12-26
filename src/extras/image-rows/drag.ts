// Dragging a picture next to another one (computers). The drag itself is the browser's (and Obsidian's) own: only when
// it is over another picture of the same note does this show where the picture will go, and take the drop. Anywhere
// else, a drag does what it always did.
import type { Text } from "@codemirror/state";
import { EditorView, ViewPlugin } from "@codemirror/view";
import { editorLivePreviewField } from "obsidian";
import { T } from "../../i18n";
import { handOver } from "./carry";
import { still } from "./glide";
import { type At, type Goal, MAX_IN_ROW, type Pic, canMove, picsOf } from "./rows";
import { lineOf } from "./widget";
import { move } from "./write";

/** Pictures of one line as they are on screen. */
interface Shown { line: number; boxes: HTMLElement[]; imgs: (HTMLImageElement | null)[]; root: HTMLElement }

/** Every line of pictures on screen: rows drawn here, and single pictures drawn by Obsidian. */
export function shownPics(view: EditorView): Shown[] {
  const out: Shown[] = [], doc = view.state.doc;
  for (const el of Array.from(view.contentDOM.querySelectorAll<HTMLElement>(".tl-ir, .image-embed"))) {
    const own = el.classList.contains("tl-ir");
    if (!own && el.parentElement?.closest(".tl-ir, .image-embed, .markdown-embed, .markdown-rendered, .cm-table-widget")) continue;
    const line = lineOf(view, el);
    const pics = line ? picsOf(doc.line(line).text) : null;
    if (!pics) continue;
    if (own) {
      const boxes = Array.from(el.querySelectorAll<HTMLElement>(".tl-ir-item"));
      if (boxes.length === pics.length) out.push({ line, boxes, imgs: boxes.map(b => b.querySelector("img")), root: el });
    } else {
      const img = el.querySelector("img");
      const last = out[out.length - 1];
      if (last && last.line === line) { last.boxes.push(img ?? el); last.imgs.push(img); } // the text of a row is open: its pictures one by one
      else out.push({ line, boxes: [img ?? el], imgs: [img], root: el });
    }
  }
  return out;
}
/** Those pictures by link, for their shapes. */
export function imgsByLink(view: EditorView, shown = shownPics(view)): Map<string, HTMLImageElement> {
  const by = new Map<string, HTMLImageElement>();
  for (const s of shown) picsOf(view.state.doc.line(s.line).text)?.forEach((p, i) => { const img = s.imgs[i]; if (img) by.set(p.link, img); });
  return by;
}

interface Place { goal: Goal; bar: { x: number; y: number; w: number; h: number }; full: boolean }

/** The pictures on screen with where they are: asked for at every move of the pointer, looked up only now and then. */
interface Spot { line: number; pics: Pic[]; rects: DOMRect[] }
const FRESH_MS = 200;
function spots(view: EditorView) {
  let kept: Spot[] = [], doc: Text | null = null, top = 0, time = 0;
  return (fresh: boolean): Spot[] => {
    const now = performance.now();
    if (fresh || doc !== view.state.doc || top !== view.scrollDOM.scrollTop || now - time > FRESH_MS) {
      doc = view.state.doc; top = view.scrollDOM.scrollTop; time = now;
      kept = shownPics(view).map(s => ({ line: s.line, pics: picsOf(view.state.doc.line(s.line).text) ?? [], rects: s.boxes.map(b => b.getBoundingClientRect()) })).filter(s => s.pics.length === s.rects.length);
    }
    return kept;
  };
}

/** Where a picture let go at x, y would go. */
function placeAt(shown: Spot[], x: number, y: number): Place | null {
  for (const s of shown) {
    const { pics, rects } = s;
    const top = Math.min(...rects.map(r => r.top)), bottom = Math.max(...rects.map(r => r.bottom));
    if (y < top - 4 || y > bottom + 4 || bottom - top < 8) continue;
    // One under the other (a narrow pane): only above and below make sense
    const stacked = rects.some((r, i) => i > 0 && r.top >= rects[i - 1].bottom - 2);
    const left = rects[0].left, right = Math.max(...rects.map(r => r.right));
    const edge = stacked ? (bottom - top) / 2 : Math.min(44, (bottom - top) * 0.2);
    if (y < top + edge || y > bottom - edge) {
      const side = y < top + edge ? "above" : "below";
      return { goal: { line: s.line, side }, bar: { x: left, y: side === "above" ? top - 6 : bottom + 3, w: right - left, h: 3 }, full: false };
    }
    let index = rects.findIndex(r => x < (r.left + r.right) / 2);
    if (index < 0) index = rects.length;
    const at = index === 0 ? left - 6 : index === rects.length ? right + 3 : (rects[index - 1].right + rects[index].left) / 2 - 1.5;
    return { goal: { line: s.line, index }, bar: { x: at, y: top, w: 3, h: bottom - top }, full: pics.length >= MAX_IN_ROW };
  }
  return null;
}

/** The bar that says where the picture goes. Along one row it glides; on another line it appears anew. */
function placeBar(dom: HTMLElement) {
  const page = dom.ownerDocument;
  let bar: HTMLElement | null = null, last = "";
  const hide = () => {
    const old = bar;
    bar = null; last = "";
    if (!old) return;
    if (still(page)) old.remove(); else old.animate([{ opacity: 0 }], { duration: 100 }).onfinish = () => old.remove();
  };
  const show = (p: Place) => {
    const kind = `${p.goal.line} ${"side" in p.goal ? p.goal.side : "in"}`;
    if (kind !== last) hide();
    if (!bar) { bar = page.createElement("div"); bar.appendChild(page.createElement("span")); page.body.appendChild(bar); }
    last = kind;
    bar.className = "tl-ir-bar" + ("side" in p.goal ? " is-line" : "") + (p.full ? " is-full" : "") + (p.bar.y < dom.getBoundingClientRect().top + 28 ? " is-low" : "");
    Object.assign(bar.style, { transform: `translate(${p.bar.x}px, ${p.bar.y}px)`, width: `${p.bar.w}px`, height: `${p.bar.h}px` });
    bar.firstElementChild!.textContent = p.full ? T(`一行最多 ${MAX_IN_ROW} 张`, `At most ${MAX_IN_ROW} in a row`) : "side" in p.goal ? T("单独一行", "A line of its own") : T("并排放这里", "Side by side here");
  };
  return { show, hide };
}

/** The picture with this address nearest to x, y (the same picture can be in a note twice). */
function nearest(view: EditorView, src: string, x: number, y: number): HTMLElement | null {
  let best: HTMLElement | null = null, least = Infinity;
  for (const s of shownPics(view)) s.imgs.forEach(img => {
    if (img?.src !== src) return;
    const r = img.getBoundingClientRect(), far = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
    if (far < least) { least = far; best = img; }
  });
  return best;
}

export const dragPictures = ViewPlugin.define(view => {
  let from: At | null = null, doc: Text | null = null, source: HTMLElement | null = null, dropped = false;
  const dom = view.dom, page = dom.ownerDocument, { show, hide } = placeBar(dom), spotsNow = spots(view), hand = handOver(dom);
  const end = () => { hide(); hand.free(); source?.classList.remove("tl-ir-dragging"); source = null; from = null; doc = null; dropped = false; };

  const onStart = (e: DragEvent) => {
    end();
    const t = e.target as HTMLElement | null;
    if (!t?.closest || view.state.readOnly || view.state.field(editorLivePreviewField, false) !== true) return;
    const box = t.closest<HTMLElement>(".tl-ir-item") ?? t.closest<HTMLElement>(".image-embed");
    if (!box) return;
    const s = shownPics(view).find(x => x.boxes.some(b => box.contains(b)));
    const index = s ? s.boxes.findIndex(b => box.contains(b)) : -1;
    if (!s || index < 0) return;
    from = { line: s.line, index }; doc = view.state.doc; source = box;
    const img = s.imgs[index], own = box.classList.contains("tl-ir-item");
    if (own && e.dataTransfer) {
      // Only for this note: let go over text, nothing is dropped there
      e.dataTransfer.clearData();
      e.dataTransfer.setData("application/x-tl-picture", "1");
      e.dataTransfer.effectAllowed = "move";
      e.stopPropagation();
    }
    if (img) hand.take(e, img, own);
    box.classList.add("tl-ir-dragging");
  };
  const placeNow = (e: DragEvent, fresh = false): Place | null => {
    if (!from || doc !== view.state.doc) return null;
    const p = placeAt(spotsNow(fresh), e.clientX, e.clientY);
    if (!p) return null;
    if (canMove(view.state.doc, from, p.goal)) return { ...p, full: false };
    return p.full && !("side" in p.goal) && p.goal.line !== from.line ? p : null;
  };
  const onOver = (e: DragEvent) => {
    if (!from) return;
    const p = placeNow(e);
    if (!p) { hide(); return; }
    show(p);
    e.preventDefault(); e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = p.full ? "none" : "move";
  };
  const onDrop = (e: DragEvent) => {
    if (!from) return;
    const p = placeNow(e, true), at = from, was = doc, src = source?.querySelector("img")?.src;
    hide();
    if (!p || p.full) return;
    dropped = true;
    e.preventDefault(); e.stopPropagation();
    // The note is written once the drag is over: the picture that was dragged goes away then, and with it the
    // "dragend" Obsidian waits for to end the drag on its side
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      page.removeEventListener("dragend", finish, true);
      const moved = view.state.doc === was && move(view, at, p.goal, imgsByLink(view));
      if (src && moved) hand.land(() => nearest(view, src, e.clientX, e.clientY));
      end();
    };
    const later = () => (page.defaultView ?? window).setTimeout(finish, 0);
    page.addEventListener("dragend", later, { capture: true, once: true });
    (page.defaultView ?? window).setTimeout(finish, 200);
  };
  const onLeave = (e: DragEvent) => { if (!dom.contains(e.relatedTarget as Node | null)) hide(); };
  const onEnd = (e: DragEvent) => {
    hide();
    if (dropped) return; // the drop does the rest
    const home = source;
    source?.classList.remove("tl-ir-dragging");
    // Let go over nothing: back to where it was. Taken by something else: just gone
    if (e.dataTransfer?.dropEffect === "none" && home) hand.land(() => home.querySelector("img"));
    end();
  };

  const on: [keyof HTMLElementEventMap, (e: DragEvent) => void][] = [["dragstart", onStart], ["dragover", onOver], ["drop", onDrop], ["dragleave", onLeave], ["dragend", onEnd]];
  for (const [name, run] of on) dom.addEventListener(name, run as EventListener, true);
  return {
    destroy() { end(); for (const [name, run] of on) dom.removeEventListener(name, run as EventListener, true); },
  };
});
