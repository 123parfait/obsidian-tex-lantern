// The picture in the hand: it lifts off its place, gets smaller around the pointer and follows it, then lands where it
// belongs (its new place, or back home). Drawn here because the browser's own drag picture can neither grow nor land.
import { EASE, GLIDE_MS, still } from "./glide";

const HELD_WIDTH = 220, HELD_HEIGHT = 160; // px, at most: small enough to see where it goes
const WAIT_FRAMES = 12;                    // for a picture Obsidian still has to draw

interface Carried {
  to(x: number, y: number): void;
  show(on: boolean): void;
  /** Go where `find` says and be gone; it may take a few frames until there is such a place. */
  land(find: () => HTMLElement | null): void;
  drop(): void;
}

function carry(img: HTMLImageElement, x: number, y: number): Carried {
  const page = img.ownerDocument, win = page.defaultView ?? window, box = img.getBoundingClientRect();
  const outer = page.createElement("div"), inner = outer.appendChild(img.cloneNode() as HTMLImageElement);
  const k = Math.min(1, HELD_WIDTH / box.width, HELD_HEIGHT / box.height);
  outer.className = "tl-ir-held";
  inner.removeAttribute("width"); inner.removeAttribute("height"); inner.removeAttribute("style"); inner.className = "";
  inner.decoding = "sync";
  Object.assign(outer.style, { width: `${box.width}px`, height: `${box.height}px` });
  // The spot that was taken stays under the pointer
  inner.setCssProps({ "--tl-ir-grab": `${x - box.left}px ${y - box.top}px` });
  let at = { x: box.left, y: box.top }, landed = false;
  const place = () => { outer.style.transform = `translate(${at.x}px, ${at.y}px)`; };
  place();
  page.body.appendChild(outer);
  void inner.offsetWidth; // the size it starts from
  inner.style.transform = `scale(${k})`;
  outer.classList.add("is-up");
  const drop = () => { landed = true; outer.remove(); };
  const fade = () => { if (still(page)) drop(); else outer.animate([{ opacity: 0 }], { duration: 120 }).onfinish = drop; };

  const flyTo = (goal: HTMLElement) => {
    const from = inner.getBoundingClientRect(), end = goal.getBoundingClientRect(), w = box.width;
    if (still(page)) { drop(); return; }
    outer.classList.remove("is-up");
    Object.assign(inner.style, { transition: "none", transform: "none" });
    // The real one stays out of sight until this one lies on top of it
    const hidden = goal.animate([{ opacity: 0 }, { opacity: 0 }], { duration: GLIDE_MS * 2 });
    const move = (r: DOMRect) => `translate(${r.left}px, ${r.top}px) scale(${r.width / w})`;
    outer.animate([{ transform: move(from) }, { transform: move(end) }], { duration: GLIDE_MS, easing: EASE, fill: "forwards" }).onfinish = () => { hidden.cancel(); drop(); };
  };
  return {
    to(px, py) {
      if (landed) return;
      at = { x: box.left + px - x, y: box.top + py - y };
      place();
    },
    show(on) { outer.classList.toggle("is-away", !on); },
    land(find) {
      if (landed) return;
      landed = true;
      let left = WAIT_FRAMES;
      const look = () => {
        const goal = find();
        if (goal && goal.getBoundingClientRect().height >= 8) flyTo(goal);
        else if (left-- > 0) win.requestAnimationFrame(look);
        else fade();
      };
      look();
    },
    drop,
  };
}

/** The browser's own drag picture is an empty one: the picture in the hand is drawn by carry.ts. */
function noDragPicture(page: Document, data: DataTransfer) {
  const c = page.createElement("canvas");
  c.width = c.height = 1;
  c.className = "tl-ir-ghost";
  page.body.appendChild(c);
  data.setDragImage(c, 0, 0);
  (page.defaultView ?? window).setTimeout(() => c.remove(), 0);
}

/** The hand of one editor: empty, or holding one picture. It listens to the page only while it holds something. */
export function handOver(dom: HTMLElement) {
  const page = dom.ownerDocument;
  let held: Carried | null = null, own = false;
  // Over the note the picture is drawn here; over the rest of the window, Obsidian's drag looks as it always does
  const inNote = (on: boolean) => { held?.show(on || own); page.body.classList.toggle("tl-ir-holding", on); };
  const follow = (e: DragEvent) => { held?.to(e.clientX, e.clientY); inNote(dom.contains(e.target as Node | null)); };
  const away = (e: DragEvent) => { if (!e.relatedTarget) held?.show(false); }; // out of the window
  const letGo = () => {
    const was = held;
    held = null;
    page.removeEventListener("dragover", follow, true);
    page.removeEventListener("dragleave", away, true);
    page.body.classList.remove("tl-ir-holding");
    return was;
  };
  return {
    take(e: DragEvent, img: HTMLImageElement, isOwn: boolean) {
      if (!e.dataTransfer) return;
      if (still(page)) { if (isOwn) e.dataTransfer.setDragImage(img, 20, 20); return; }
      noDragPicture(page, e.dataTransfer);
      held = carry(img, e.clientX, e.clientY); own = isOwn;
      inNote(true);
      page.addEventListener("dragover", follow, true);
      page.addEventListener("dragleave", away, true);
    },
    land(find: () => HTMLElement | null) { letGo()?.land(find); },
    free() { letGo()?.drop(); },
  };
}
