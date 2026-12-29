// The request on a phone or tablet (user 12-23): not in the middle of the note but attached to the keyboard, in the
// place of Obsidian's toolbar. The question at the top; under it 插入 | 提问, what it reads, 📎, ··· and send. It is the
// same request as on a computer (ask-box.ts, ask-box-dom.ts): only its place and its row of controls are here. In the
// note a small lantern marks where the answer will go.
import type { Extension } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";
import { Menu, setIcon } from "obsidian";
import { T } from "../i18n";
import { type AskBoxHost, type Box, askBoxField } from "./ask-box";
import { type CtlOpts, type CtlRow, type RowMenus, menuTool, refMenu, thinkItems } from "./ask-ctl";
import { BoxWidget } from "./ask-box-dom";
import { lampDot } from "./lamps";
import { keysTop, overKeys } from "./over-keys";
import { press, pressMenu } from "./press";

/** The row under the question, for fingers: a switch, words, round buttons. */
export function touchRow(parent: HTMLElement, o: CtlOpts): CtlRow {
  const row = parent.createDiv({ cls: "tl-comp-row", attr: { role: "toolbar" } });
  const seg = row.createDiv({ cls: "tl-comp-seg", attr: { role: "radiogroup" } });
  const mode = (text: string) => seg.createSpan({ cls: "tl-comp-mode", text, attr: { role: "radio" } });
  const quick = mode(T("插入", "Insert")), deep = mode(T("提问", "Ask"));
  const ref = row.createSpan({ cls: "tl-comp-ref", attr: { role: "button", "aria-label": T("读哪些笔记", "Which notes it reads") } });
  const round = (cls: string, icon: string, label: string) => { const b = row.createSpan({ cls: "tl-comp-b " + cls, attr: { role: "button", "aria-label": label } }); setIcon(b, icon); return b; };
  const clip = o.clip ? round("tl-comp-clip", "paperclip", T("带上一篇笔记", "Add a note")) : null;
  const more = round("tl-comp-more", "ellipsis", T("更多", "More"));
  const go = round("tl-comp-go", "arrow-up", T("发送", "Send"));
  const menus: RowMenus = menuTool();
  const draw = () => {
    const d = o.deep();
    quick.toggleClass("is-on", !d); deep.toggleClass("is-on", d);
    quick.setAttribute("aria-checked", String(!d)); deep.setAttribute("aria-checked", String(d));
    ref.setText(o.refText().split("\n")[0] ?? "");
    go.toggleClass("is-empty", o.empty?.() ?? false);
  };
  const openRef = () => { if (o.choices().length) menus.at(ref, m => refMenu(m, o, draw)); };
  const openMore = () => menus.at(more, m => moreMenu(m, o, draw));
  const on = (el: HTMLElement | null, run: () => void, how = press) => { if (el) how(el, () => { run(); draw(); }); };
  on(quick, () => o.setDeep(false)); on(deep, () => o.setDeep(true));
  on(ref, openRef, pressMenu); on(clip, () => o.clip?.()); on(more, openMore, pressMenu); on(go, () => o.send());
  draw();
  return { el: row, enter: () => o.toInput(), redraw: draw, openRef, menuHas: menus.has };
}

function moreMenu(m: Menu, o: CtlOpts, draw: () => void) {
  if (o.deep()) { thinkItems(m, o.think(), t => { o.setThink(t); draw(); }, T("思考 · ", "Thinking · ")); m.addSeparator(); }
  if (o.sent) m.addItem(i => i.setTitle(T("发送预览", "Preview")).setIcon("eye").onClick(() => o.sent?.()));
  const d = o.draft();
  if (d) m.addItem(i => i.setTitle(T("找回上次没发的：", "Bring back: ") + (d.length > 16 ? d.slice(0, 16) + "…" : d)).setIcon("undo-2").onClick(() => o.useDraft()));
  m.addItem(i => i.setTitle(T("不问了（留作草稿）", "Close (kept as a draft)")).setIcon("x").onClick(() => o.close()));
}

/** Where the answer will go: a small lantern in the note while the request is being written. */
class HereWidget extends WidgetType {
  eq() { return true; }
  toDOM() { const el = createSpan({ cls: "tl-comp-here" }); el.appendChild(lampDot("read")); return el; }
}
const here = Decoration.widget({ widget: new HereWidget(), side: 1 });

/** The request box of an editor, held over the keyboard while it is open. */
class Composer {
  private strip: ReturnType<typeof overKeys> | null = null;
  private id = -1;
  constructor(readonly view: EditorView, private host: AskBoxHost) { this.show(view.state.field(askBoxField, false) ?? null); }
  update(u: ViewUpdate) {
    const box = u.state.field(askBoxField, false) ?? null, was = u.startState.field(askBoxField, false) ?? null;
    if (box !== was) this.show(box);
  }
  private show(box: Box | null) {
    if (!box) { this.close(); return; }
    const fresh = box.id !== this.id;
    if (fresh) this.close();
    this.strip ??= overKeys(this.view.dom.ownerDocument, "tl-comp");
    this.id = box.id;
    // The very element the box in the note would be: made once, filled again when the request changes
    const dom = new BoxWidget(box, this.host).toDOM(this.view);
    if (dom.parentElement !== this.strip.el) this.strip.el.replaceChildren(dom);
    if (fresh) this.reveal(box);
  }
  /** The place asked about stays in sight above it. */
  private reveal(box: Box) {
    const { view } = this;
    window.setTimeout(() => view.requestMeasure({ key: this, read: () => ({ top: keysTop(view.dom.ownerDocument), at: view.coordsAtPos(Math.min(box.pos, view.state.doc.length))?.bottom }),
      write: ({ top, at }) => { if (top !== null && at !== undefined && at > top - 12) view.scrollDOM.scrollTop += at - top + 12; } }), 60);
  }
  private close() { this.strip?.close(); this.strip = null; this.id = -1; }
  destroy() { this.close(); }
}

/** Only for phones and tablets (ask-box.ts askBox). */
export function composer(host: AskBoxHost, mark: Decoration): Extension {
  return [ViewPlugin.define(view => new Composer(view, host)),
    EditorView.decorations.compute([askBoxField], state => {
      const b = state.field(askBoxField, false);
      if (!b) return Decoration.none;
      return Decoration.set(b.sel ? [mark.range(b.sel.from, b.sel.to)] : [here.range(Math.min(b.pos, state.doc.length))]);
    })];
}
