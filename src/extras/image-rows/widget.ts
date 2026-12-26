// A row of pictures in the editor (Live Preview): drawn in place of its line while the cursor is not on that line.
// A click marks a picture, a double click enlarges it, the seams set the widths, </> goes to the text.
import { StateEffect, StateField, type EditorState, type Extension, Prec, type Transaction } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType, keymap } from "@codemirror/view";
import { editorLivePreviewField } from "obsidian";
import { T } from "../../i18n";
import { AREA, type Pic, findRows } from "./rows";
import { share, sizeOf } from "./row-dom";
import type { RowHost } from "./host";
import { startSeam, evenOut } from "./seam";
import { writeLine } from "./write";

/** Draw every row again (a picture that was missing is there now). */
export const redraw = StateEffect.define<null>();

interface Row { from: number; to: number; pics: Pic[] }
interface Value { rows: Row[]; live: boolean; set: DecorationSet }

/** The widget a drawn row stands for (it changes when only the widths do). */
const drawn = new WeakMap<HTMLElement, RowWidget>();
export const picsAt = (root: HTMLElement): Pic[] => drawn.get(root)?.pics ?? [];
/** The line of a drawn row, or 0 when it is gone from the note. */
export function lineOf(view: EditorView, el: HTMLElement): number {
  try { return el.isConnected ? view.state.doc.lineAt(view.posAtDOM(el)).number : 0; } catch { return 0; }
}
const mark = (root: HTMLElement, item: HTMLElement | null) => root.querySelectorAll(".tl-ir-item").forEach(i => i.classList.toggle("is-picked", i === item));

export class RowWidget extends WidgetType {
  constructor(readonly pics: Pic[], readonly source: string, readonly host: RowHost, readonly gen: number) { super(); }
  eq(o: RowWidget) { return this.sameLinks(o) && this.pics.every((p, i) => p.raw === o.pics[i].raw); }
  private sameLinks(o: RowWidget) { return o.source === this.source && o.gen === this.gen && o.pics.length === this.pics.length && this.pics.every((p, i) => p.link === o.pics[i].link); }
  ignoreEvent() { return true; }
  updateDOM(root: HTMLElement) {
    const was = drawn.get(root);
    if (!was || !this.sameLinks(was)) return false;
    drawn.set(root, this);
    this.draw(root);
    return true;
  }
  private draw(root: HTMLElement) {
    const row = root.querySelector<HTMLElement>(".tl-ir-row")!;
    share(row, Array.from(row.querySelectorAll<HTMLElement>(".tl-ir-item")), this.pics.map(p => p.width));
  }
  toDOM(view: EditorView) {
    const doc = view.dom.ownerDocument, root = doc.createElement("div");
    const make = (parent: HTMLElement, tag: string, cls: string) => { const e = doc.createElement(tag); e.className = cls; parent.appendChild(e); return e; };
    root.className = "tl-ir";
    root.contentEditable = "false";
    drawn.set(root, this);
    const row = make(root, "div", "tl-ir-row");
    this.pics.forEach((pic, i) => {
      const item = make(row, "div", "tl-ir-item");
      item.dataset.index = String(i);
      item.draggable = this.host.drags;
      const src = this.host.address(pic.link, this.source);
      if (src === null) { item.classList.add("is-missing"); make(item, "span", "tl-ir-missing").textContent = T(`找不到图片：${pic.link}`, `Picture not found: ${pic.link}`); }
      else {
        const img = make(item, "img", "") as HTMLImageElement;
        img.draggable = false; // the item is dragged, not the file behind the picture
        img.alt = pic.link;
        img.addEventListener("load", () => { const now = drawn.get(root); if (now) now.draw(root); view.requestMeasure(); });
        img.src = src;
        if (sizeOf(img)) img.decoding = "sync"; // seen before: there at once, not one blink later
      }
      if (this.host.drags && i < this.pics.length - 1) {
        const seam = make(item, "div", "tl-ir-seam");
        seam.title = T("拖动调宽度，双击恢复等高", "Drag to set the widths, double click for equal heights");
        seam.addEventListener("pointerdown", e => startSeam(e, view, root, i));
        seam.addEventListener("dblclick", e => { e.stopPropagation(); evenOut(view, root); });
      }
      item.addEventListener("click", e => { e.stopPropagation(); mark(root, item); });
      item.addEventListener("dblclick", () => { if (src !== null) this.host.enlarge(src); });
      item.addEventListener("contextmenu", e => {
        e.preventDefault(); e.stopPropagation(); mark(root, item);
        this.host.menu(e, { view, root, index: i, pic, src, source: this.source });
      });
    });
    const edit = make(root, "div", "tl-ir-edit");
    edit.textContent = "</>";
    edit.title = T("编辑这一行的文字", "Edit the text of this line");
    const toText = () => { const n = lineOf(view, root); if (n) { view.dispatch({ selection: { anchor: view.state.doc.line(n).to } }); view.focus(); } };
    edit.addEventListener("click", e => { e.stopPropagation(); toText(); });
    // The empty space beside the pictures: like a click at the end of that line
    root.addEventListener("click", toText);
    this.draw(root);
    return root;
  }
}

/** Write one row again with these widths (null = none). */
export const writeWidths = (view: EditorView, root: HTMLElement, widths: number[] | null) => { const n = lineOf(view, root); if (n) writeLine(view, n, picsAt(root), widths); };

/** Did this edit touch a picture, or something that starts or ends code, a formula, a comment…? */
function matters(tr: Transaction): boolean {
  let yes = false;
  const has = (t: string) => t.includes("![") || AREA.test(t) || t.startsWith("...");
  tr.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    if (yes) return;
    const a = tr.startState.doc, b = tr.state.doc;
    yes = has(a.sliceString(a.lineAt(fromA).from, a.lineAt(toA).to)) || has(b.sliceString(b.lineAt(fromB).from, b.lineAt(toB).to));
  });
  return yes;
}

export function rowField(host: RowHost): Extension {
  let gen = 0;
  const scan = (s: EditorState): Row[] => findRows(s.doc.iterLines()).map(r => { const l = s.doc.line(r.line); return { from: l.from, to: l.to, pics: r.pics }; });
  const live = (s: EditorState) => s.field(editorLivePreviewField, false) === true;
  const paint = (s: EditorState, rows: Row[], on: boolean): DecorationSet => {
    if (!on || !rows.length) return Decoration.none;
    const source = host.pathOf(s), ends = s.selection.ranges.flatMap(r => [r.anchor, r.head]);
    // The text shows while an end of the selection is on that line (a selection that goes over it leaves it drawn)
    return Decoration.set(rows.filter(r => !ends.some(p => p >= r.from && p <= r.to))
      .map(r => Decoration.replace({ widget: new RowWidget(r.pics, source, host, gen), block: true }).range(r.from, r.to)));
  };
  const field = StateField.define<Value>({
    create: s => { const on = live(s), rows = on ? scan(s) : []; return { rows, live: on, set: paint(s, rows, on) }; },
    update(v, tr) {
      const on = live(tr.state), again = tr.effects.some(e => e.is(redraw));
      if (again) gen++;
      let rows = v.rows;
      if (on && (!v.live || (tr.docChanged && matters(tr)))) rows = scan(tr.state);
      else if (tr.docChanged) rows = rows.map(r => ({ ...r, from: tr.changes.mapPos(r.from, 1), to: tr.changes.mapPos(r.to, -1) }));
      if (rows === v.rows && on === v.live && !tr.selection && !again) return v;
      return { rows, live: on, set: paint(tr.state, rows, on) };
    },
    provide: f => EditorView.decorations.from(f, v => v.set),
  });
  // ↑ ↓ would jump over a drawn row: stop on it, so its text can be reached with the keys
  const step = (forward: boolean) => (view: EditorView): boolean => {
    const { main, ranges } = view.state.selection, rows = view.state.field(field).rows;
    if (!main.empty || ranges.length > 1 || !view.state.field(field).live || !rows.length) return false;
    const to = view.moveVertically(main, forward).head, doc = view.state.doc;
    // Nothing beyond the row to land on (it is the first or last line): the cursor would stay on its line of text
    const stuck = to === main.head || (doc.lineAt(to).number === doc.lineAt(main.head).number && view.coordsAtPos(to)?.top === view.coordsAtPos(main.head)?.top);
    const edge = forward ? doc.lineAt(main.head).to + 1 : doc.lineAt(main.head).from - 1;
    const hit = stuck ? rows.find(r => (forward ? r.from : r.to) === edge) : forward ? rows.find(r => r.from > main.head && r.to < to) : rows.slice().reverse().find(r => r.to < main.head && r.from > to);
    if (!hit) return false;
    view.dispatch({ selection: { anchor: forward ? hit.from : hit.to }, scrollIntoView: true, userEvent: "select" });
    return true;
  };
  return [field, Prec.high(keymap.of([{ key: "ArrowDown", run: step(true) }, { key: "ArrowUp", run: step(false) }]))];
}
