// A drawn flowchart you can change where you see it (0.5.5 灯笺), in Live Preview:
//   click a box        picks it, and only it; with Ctrl (⌘) or Shift one more, or one less; a bar offers: words, remove, ✦
//   double click       its words can be typed over right there (Enter or a click elsewhere keeps them, Esc does not),
//                      the words on an arrow too
//   drag               it stays where you let go (flow-drag.ts)
//   Delete             takes the picked boxes away (never the letter at a cursor you do not see), Esc lets go of them
//   ✦                  AI changes only the picked boxes and what is between them
// With a finger (user 12-23): a tap picks, a picked box can be dragged (any other turns the page as ever), and the same
// buttons stand in the bar of a phone or tablet (touch-bar.ts) while the box, dragged or not, stays picked.
// A box is found by the words in it, not by how the drawing is built (Obsidian has changed its Mermaid drawer before);
// two boxes with the same words are told apart by the drawer's own id, and when that is missing nothing is guessed: the
// click then does what it always did. A click beside the boxes is Obsidian's as before.
import type { Extension } from "@codemirror/state";
import { EditorView, ViewPlugin } from "@codemirror/view";
import { removeNode } from "../core/flow";
import { readPlaces, writePlaces } from "../core/flow-place";
import { T } from "../i18n";
import { pressBox } from "./flow-drag";
import { type Drawn, type Hit, arrowUnder, blockAt, boxNear, boxUnder, drawnAt, writeCode } from "./flow-find";
import { boxOf, canMove } from "./flow-move";
import { typeArrow, typeWords } from "./flow-words";
import { keysTop } from "./over-keys";
import { platform } from "../platform";
import { type BarButton } from "./sel-bar-acts";
import { barOpen, showPart } from "./sel-bar";

export interface FlowPickHost { on(): boolean }
class FlowPick {
  private picked: Hit[] = [];
  private at: Drawn | null = null;
  private typing: HTMLElement | null = null;
  constructor(readonly view: EditorView, private host: FlowPickHost) { this.listen("addEventListener"); }
  destroy() { this.listen("removeEventListener"); this.typing?.remove(); }
  // first in line (capture): Obsidian opens the code of a drawn block on a click, a box is ours
  private listen(how: "addEventListener" | "removeEventListener") {
    this.view.contentDOM[how]("mousedown", this.down as EventListener, true);
    this.view.contentDOM[how]("pointerdown", this.press as EventListener, true); // (Pele moves a zoomed drawing with it)
    if (platform.touch) this.view.contentDOM[how]("touchstart", this.finger as EventListener, { capture: true, passive: false });
    this.view.contentDOM[how]("click", this.still as EventListener, true);
    this.view.contentDOM[how]("dblclick", this.twice as EventListener, true);
    this.view.dom[how]("keydown", this.key as EventListener, true);
  }
  private hit(e: MouseEvent) {
    const el = e.target as Element, d = this.host.on() && e.button === 0 ? drawnAt(this.view, el) : null, box = d && boxUnder(d, el);
    return d && box ? { d, box } : null;
  }
  /** The words on an arrow under the mouse. */
  private words(e: MouseEvent) {
    const el = e.target as Element, d = this.host.on() && e.button === 0 ? drawnAt(this.view, el) : null, a = d && arrowUnder(d, el);
    return d && a ? { d, a } : null;
  }
  private press = (e: MouseEvent) => { if (this.hit(e) || this.words(e)) e.stopPropagation(); };
  private still = (e: MouseEvent) => {
    const w = this.hit(e) ? null : this.words(e);
    if (!w && !this.hit(e)) return;
    e.preventDefault(); e.stopPropagation();
    if (w && platform.touch) this.overArrow(w); // (a finger has no double click there)
  };
  private overArrow(w: NonNullable<ReturnType<FlowPick["words"]>>) { this.typing?.remove(); this.typing = typeArrow(this.view, w.d, w.a); }
  private down = (e: MouseEvent) => {
    const h = this.hit(e);
    if (!h && this.words(e)) { e.preventDefault(); e.stopPropagation(); this.drop(); return; } // (its words: a double click)
    if (!h) { this.blank(e); return; }
    e.preventDefault(); e.stopPropagation();
    if (e.detail > 1) return; // the second press of a double click
    this.hold(e, h, true);
  };
  private key = (e: KeyboardEvent) => {
    const go = e.key === "Delete" || e.key === "Backspace", back = e.key === "Escape" && !(e.target as Element).closest(".tl-selbar"); // (in the bar Esc goes back to the note first)
    if ((!go && !back) || e.ctrlKey || e.metaKey || e.altKey || !this.at || !this.picked.length || !barOpen(this.view.state) || this.typing?.isConnected) return;
    e.preventDefault(); e.stopPropagation();
    if (back) this.drop(); else if (!e.repeat) this.act("remove", this.at, [...this.picked]);
  };
  private hold(e: MouseEvent | TouchEvent, h: { d: Drawn; box: Hit }, can: boolean) {
    const svg = h.box.el.closest("svg") as SVGSVGElement;
    pressBox(e, {
      svg, id: h.box.id, code: h.d.code, flow: h.d.flow, can: can && canMove(svg) && !!boxOf(svg, h.box.id),
      click: () => this.pick(h, "touches" in e || e.ctrlKey || e.metaKey || e.shiftKey), start: () => this.drop(),
      drop: p => {
        const code = writePlaces(h.d.code, p);
        writeCode(this.view, h.d.codeAt, h.d.code, code);
        if (platform.touch) this.again(h.d.from, code, h.box.id);
      },
    });
  }
  private finger = (e: TouchEvent) => {
    const t = e.touches[0], el = e.target as Element, d = this.host.on() && e.touches.length === 1 ? drawnAt(this.view, el) : null, box = d && boxNear(d, el, t.clientX, t.clientY);
    if (!d) return;
    const live = !!this.at && this.at.from === d.from && this.at.code === d.code && barOpen(this.view.state);
    if (box) {
      const mine = live && this.picked.some(p => p.id === box.id);
      if (mine) { e.preventDefault(); e.stopPropagation(); } // this finger is the box's: no page to turn, no side bar to pull out
      this.hold(e, { d, box }, mine);
    } else if (live) { // beside the boxes: the first tap lets go of them, the next one is Obsidian's
      el.addEventListener("touchend", ((u: TouchEvent) => { if (Math.hypot(u.changedTouches[0].clientX - t.clientX, u.changedTouches[0].clientY - t.clientY) < 8) { u.preventDefault(); this.drop(); } }) as EventListener, { once: true });
    }
  };
  /** A box dragged by a finger stays picked: once the new drawing is there, to be dragged on or put back. */
  private again(from: number, code: string, id: string, tries = 12) {
    window.setTimeout(() => {
      if (!this.view.dom.isConnected || this.at || blockAt(this.view, Math.min(from, this.view.state.doc.length))?.code !== code) return;
      for (const svg of Array.from(this.view.contentDOM.querySelectorAll("svg.pele-flowchart"))) {
        const d = drawnAt(this.view, svg), g = d?.from === from ? boxOf(svg, id) : null, box = d && g && boxUnder(d, g);
        if (box) { this.pick({ d, box }, true); return; }
      }
      if (tries) this.again(from, code, id, tries - 1);
    }, 50);
  }
  /** Beside the boxes: Obsidian's own click; a double one there puts moved boxes back where they stand by themselves. */
  private blank(e: MouseEvent) {
    this.drop();
    const d = this.host.on() && e.button === 0 && e.detail === 2 ? drawnAt(this.view, e.target as Element) : null;
    if (!d || !Object.keys(readPlaces(d.code)).length) return;
    e.preventDefault(); e.stopPropagation();
    writeCode(this.view, d.codeAt, d.code, writePlaces(d.code, {}));
  }
  /** more = besides the ones picked (a finger has no Ctrl: each tap adds or takes off); else this one alone. */
  private pick(h: { d: Drawn; box: Hit }, more: boolean) {
    // another chart, the chart as it was before a change, or the bar is gone (✦ used, Esc): these picks are over
    if (this.at && (this.at.from !== h.d.from || this.at.code !== h.d.code || !barOpen(this.view.state))) this.drop();
    if (!more && !(this.picked.length === 1 && this.picked[0].id === h.box.id)) this.drop();
    const was = this.picked.findIndex(p => p.id === h.box.id);
    if (was >= 0) this.picked.splice(was, 1)[0].el.classList.remove("tl-flow-picked");
    else { this.picked.push(h.box); h.box.el.classList.add("tl-flow-picked"); }
    this.at = h.d;
    this.bar();
  }
  private twice = (e: MouseEvent) => {
    const h = this.hit(e), w = h ? null : this.words(e);
    if (!h && !w) return;
    e.preventDefault(); e.stopPropagation();
    this.drop();
    if (h) this.write(h.d, h.box); else if (w) this.overArrow(w);
  };
  private drop() {
    if (!this.at) return;
    this.picked.forEach(p => p.el.classList.remove("tl-flow-picked"));
    this.picked = []; this.at = null;
    showPart(this.view, null);
  }
  private write(d: Drawn, box: Hit) { this.typing?.remove(); this.typing = typeWords(this.view, d, box); }
  private bar() {
    const d = this.at;
    if (!d || !this.picked.length) { this.drop(); return; }
    const one = this.picked.length === 1, ids = this.picked.map(p => p.id);
    showPart(this.view, {
      at: this.picked[this.picked.length - 1].el, sel: { from: d.from, to: d.to, nodes: ids }, btns: flowButtons(one, Object.keys(readPlaces(d.code)).length > 0),
      words: one ? T("可以拖动", "Drag it") : T(`已选 ${ids.length} 个`, `${ids.length} picked`),
      run: id => this.act(id, d, [...this.picked]),
    });
    if (platform.touch) this.reveal(this.picked[this.picked.length - 1].el);
  }
  private act(id: string, d: Drawn, picked: Hit[]) {
    this.drop();
    if (id === "words") this.write(d, picked[0]);
    else writeCode(this.view, d.codeAt, d.code, writePlaces(...(id === "tidy-boxes" ? [d.code, {}] as const : [picked.reduce((code, p) => removeNode(code, p.id), d.code), readPlaces(d.code)] as const)));
  }
  /** The box you picked stays in sight over the bar. */
  private reveal(el: Element) {
    this.view.requestMeasure({ key: this, read: () => { const top = keysTop(this.view.dom.ownerDocument); return top === null ? 0 : el.getBoundingClientRect().bottom - top + 16; },
      write: by => { if (by > 0) this.view.scrollDOM.scrollTop += by; } });
  }
}
export const flowPick = (host: FlowPickHost): Extension => ViewPlugin.define(view => new FlowPick(view, host));

function flowButtons(one: boolean, moved: boolean): BarButton[] {
  return [
    ...(one ? [{ id: "words", label: platform.touch ? T("改字", "Edit") : T("改字", "Edit text"), tag: T("改这个框里的字", "Change the words of this box"), how: T("双击框也可以，线上的字也是双击", "A double click on the box does too, and on the words of a line") }] : []),
    { id: "remove", label: T("删除", "Remove"), tag: T("删掉选中的框和它的线", "Remove the box and its lines"), how: T("前后各一条线时自动接上", "With one line in and one out, the two are joined") },
    ...(moved ? [{ id: "tidy-boxes", label: platform.touch ? T("排回去", "Tidy") : T("排回去", "Auto layout"), tag: T("拖过的框都排回自动的位置", "Moved boxes go back to where they stand by themselves"), how: T("双击图上空白处也可以", "A double click beside the boxes does too") }] : []),
    { id: "ask", label: T("灯笼", "Lantern"), tag: T("让 AI 只改选中的框和它们中间", "AI changes only these boxes and what is between them"), how: one ? platform.touch ? T("再点一个框，可以一起选", "Tap another box to pick it too") : platform.id === "mac" ? T("按住 ⌘ 再点一个框，可以一起选", "Hold ⌘ and click another box to pick it too") : T("按住 Ctrl 再点一个框，可以一起选", "Hold Ctrl and click another box to pick it too") : "", ai: true },
  ];
}
