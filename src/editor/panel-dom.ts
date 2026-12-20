// Drawing the side-by-side panel (editor/ready-panel.ts holds it; final design mockups/panel-final.png): the row at
// the top with a chip per discussion, the columns (each one a whole discussion box under one title line: number,
// request, what it is doing only when that says something, the way there, window buttons), a short keys line (? opens
// all of them), the top edge you drag to change its most height and the line between two columns. Window buttons follow the system: — ▢ ✕ on Windows and Linux, the
// three lights on a Mac. Nothing here changes any state by itself: every click goes back through `act`.
import type { EditorState } from "@codemirror/state";
import { T } from "../i18n";
import { platform } from "../platform";
import { PanelState, numOf } from "./panel-state";

/** One ready discussion of this note: its request, and where its place ends. */
export interface ReadyItem { talk: number; request: string; to: number; asks: boolean }

/** What a click asks for. */
export type PanelAct =
  | { do: "bring" | "min" | "close" | "zoom" | "jump" | "focus"; talk: number }
  | { do: "hide" };

/** Where a place is, said the way you think of it: the heading above it and which paragraph under that heading. */
export function placeWords(state: EditorState, to: number): string {
  const doc = state.doc, at = doc.lineAt(Math.min(to, doc.length)).number;
  let heading = "", para = 0, inPara = false;
  for (let n = at; n >= 1; n--) {
    const text = doc.line(n).text;
    const h = /^#{1,6}\s+(.*)$/.exec(text);
    if (h) { heading = h[1].trim(); break; }
    const blank = !text.trim();
    if (!blank && !inPara) para++;
    inPara = !blank;
  }
  const short = heading.length > 14 ? heading.slice(0, 14) + "…" : heading;
  return heading ? T(`「${short}」第 ${Math.max(1, para)} 段`, `"${short}", paragraph ${Math.max(1, para)}`) : T(`第 ${Math.max(1, para)} 段`, `paragraph ${Math.max(1, para)}`);
}

const short = (s: string, n = 6) => (s.length > n ? s.slice(0, n) + "…" : s);
const button = (parent: HTMLElement, cls: string, text: string, label: string, run: () => void) => {
  const b = parent.createEl("button", { cls, text, attr: { "aria-label": label, tabindex: "-1" } });
  b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); run(); });
  return b;
};

/** The row at the top: how many are ready, a chip for each (① 总结要点 ✓), and how to put it away. */
export function drawBar(bar: HTMLElement, p: PanelState, items: readonly ReadyItem[], cols: readonly number[], inline: readonly number[], act: (a: PanelAct) => void) {
  bar.empty();
  bar.createSpan({ cls: "tl-panel-count", text: T(`✓ ${items.length} 个讨论好了`, `✓ ${items.length} ready`) });
  for (const it of items) {
    const here = inline.includes(it.talk), shown = cols.includes(it.talk);
    const chip = bar.createSpan({ cls: "tl-panel-chip" + (shown ? " is-shown" : "") + (here ? " is-inline" : "") + (p.min.includes(it.talk) ? " is-min" : "") + (it.asks ? " is-asks" : "") });
    chip.createSpan({ cls: "tl-panel-label", text: numOf(p, it.talk) });
    chip.createSpan({ cls: "tl-panel-chip-text", text: here ? T("在原处打开", "open in place") : short(it.request) + (shown ? "" : it.asks ? " 💬" : " ✓") });
    chip.setAttr("aria-label", it.request);
    chip.addEventListener("pointerdown", e => { e.preventDefault(); act({ do: here ? "jump" : "bring", talk: it.talk }); });
  }
  const hide = bar.createSpan({ cls: "tl-panel-hide", text: T("Esc 收起", "Esc hide") });
  hide.addEventListener("pointerdown", e => { e.preventDefault(); act({ do: "hide" }); });
}

/**
 * What a column's title says besides its request: nothing while it simply waits to be read; "2 rounds" once you
 * asked more; "writing · 12s" while a follow-up is being answered (user 12-18: every panel discussion is ready
 * anyway, so "1 round ✓ ready" said nothing).
 */
export function colStatus(rounds: number, doing: string): string {
  return [rounds >= 2 ? T(`${rounds} 轮`, `${rounds} rounds`) : "", doing].filter(Boolean).join(" · ");
}

/** The title line of a column: its label, ;;; and its request, what it does, the way there, the window buttons. */
export function drawColHead(head: HTMLElement, p: PanelState, it: ReadyItem, status: string, act: (a: PanelAct) => void, stop?: () => void) {
  head.empty();
  const mac = platform.id === "mac";
  const win = createSpan({ cls: "tl-win" + (mac ? " is-mac" : "") });
  const zoomed = p.zoom === it.talk;
  const zoomLabel = zoomed ? T("还原并排（F）", "Side by side again (F)") : T("放大，只看这一个（F）", "Only this one (F)");
  if (mac) {
    // The three lights, in the Mac's order: close, fold, zoom
    button(win, "tl-win-close", "", T("不在面板里显示（X）", "Not in the panel (X)"), () => act({ do: "close", talk: it.talk }));
    button(win, "tl-win-min", "", T("收起成小框（-）", "Fold to a chip (-)"), () => act({ do: "min", talk: it.talk }));
    button(win, "tl-win-zoom", "", zoomLabel, () => act({ do: "zoom", talk: it.talk }));
    head.appendChild(win);
  }
  head.createSpan({ cls: "tl-panel-label", text: numOf(p, it.talk) });
  const req = head.createSpan({ cls: "tl-panel-req", text: it.request.replace(/^\s*;{2,3}/, "").trim() });
  req.setAttribute("aria-label", it.request);
  if (status) head.createSpan({ cls: "tl-panel-status", text: status });
  if (stop) button(head, "tl-panel-stop", T("停止", "Stop"), T("停止", "Stop"), stop);
  const go = head.createSpan({ cls: "tl-panel-go", text: T("↗ 跳到原处", "↗ Go there") });
  go.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); act({ do: "jump", talk: it.talk }); });
  if (!mac) {
    button(win, "tl-win-min", "—", T("收起成小框（-）", "Fold to a chip (-)"), () => act({ do: "min", talk: it.talk }));
    button(win, "tl-win-zoom", zoomed ? "❐" : "▢", zoomLabel, () => act({ do: "zoom", talk: it.talk }));
    button(win, "tl-win-close", "✕", T("不在面板里显示（X）", "Not in the panel (X)"), () => act({ do: "close", talk: it.talk }));
    head.appendChild(win);
  }
}

/** Every key of the panel, shown when you press ? (and gone with ? or Esc). */
export function panelKeys(): [string, string][] {
  const alt = platform.id === "mac" ? "⌥" : "Alt+";
  return [["↑↓", T("上一句 / 下一句", "previous / next sentence")], ["←→", T("上一段 / 下一段", "previous / next paragraph")],
    [alt + "←→", T("换栏", "other column")], ["1–9", T("调出第几个", "bring one in")], ["Space", T("留下这句", "keep this sentence")],
    ["Enter", T("插回原处（光标不动）", "insert at its place (cursor stays)")], ["Tab", T("预览留下的", "look at what is kept")], ["Q", T("引用来追问", "quote to ask about it")],
    ["/", T("查找", "find")], ["A", T("这一轮全留下 / 全不留", "keep all of this round / none")], ["F", T("放大 / 还原并排", "only this one / side by side")],
    ["-", T("收起成小框", "fold to a chip")], ["X", T("关掉（回答不删）", "close (the answer stays)")], ["Esc", T("一层层退出", "step back out")], ["?", T("收起这张表", "hide this list")]];
}

/** The keys line under the columns: three keys, or all of them after ? (the panel's own keys work only while you pick in it, never while you type). */
export function keysLine(el: HTMLElement, zoomed: boolean, all = false) {
  el.empty();
  el.toggleClass("is-all", all);
  if (all) { for (const [k, v] of panelKeys()) { el.createSpan({ cls: "tl-panel-k", text: k }); el.createSpan({ cls: "tl-panel-v", text: v }); } return; }
  el.setText(zoomed ? T("F 回到并排 · Enter 插入 · ? 按键", "F side by side · Enter put in · ? keys") : T("Space 留下 · Enter 插入 · ? 按键", "Space keep · Enter put in · ? keys"));
}

/** The panel's most height: what you dragged it to last on this device, kept between its least and most (shorter answers make it shorter). */
export const PANEL_HEIGHT_KEY = "tex-lantern-panel-height";
/** How wide the left of two columns is (0.25–0.75 of the panel), as you dragged the line between them on this device. */
export const PANEL_SPLIT_KEY = "tex-lantern-panel-split";
export const clampSplit = (f: number) => (Number.isFinite(f) ? Math.min(0.75, Math.max(0.25, f)) : 0.5);
/** The columns' widths for CSS: one fills the panel; two share it as the line between them says. */
export const colsCss = (n: number, f: number) => (n < 2 ? "minmax(0, 1fr)" : `minmax(0, ${clampSplit(f).toFixed(3)}fr) minmax(0, ${(1 - clampSplit(f)).toFixed(3)}fr)`);
export function heightRange(editor: number, line: number): { min: number; max: number; start: number } {
  const min = Math.round(line * 4 + 90), max = Math.max(min, Math.round(editor - line * 3));
  return { min, max, start: Math.min(max, Math.max(min, Math.round(editor * 0.25))) };
}
export const clampHeight = (h: number, r: { min: number; max: number }) => Math.min(r.max, Math.max(r.min, Math.round(h)));

/** The line between two columns: drag it (each keeps a quarter at least), double-click for half and half; kept on this device. */
export function splitLine(line: HTMLElement, cols: HTMLElement, rootOf: () => HTMLElement | null) {
  line.addEventListener("pointerdown", e => {
    e.preventDefault(); e.stopPropagation();
    const box = cols.getBoundingClientRect(), root = rootOf();
    const at = (x: number) => clampSplit((x - box.left - 5) / Math.max(1, box.width - 10));
    const move = (m: PointerEvent) => { const f = at(m.clientX); cols.setCssProps({ "--tl-split": String(f), "--tl-cols": colsCss(2, f) }); root?.addClass("is-splitting"); };
    const up = (u: PointerEvent) => {
      line.ownerDocument.removeEventListener("pointermove", move); line.ownerDocument.removeEventListener("pointerup", up);
      root?.removeClass("is-splitting");
      window.localStorage?.setItem(PANEL_SPLIT_KEY, String(at(u.clientX)));
    };
    line.ownerDocument.addEventListener("pointermove", move); line.ownerDocument.addEventListener("pointerup", up);
  });
  line.addEventListener("dblclick", () => { window.localStorage?.removeItem(PANEL_SPLIT_KEY); cols.setCssProps({ "--tl-split": "0.5", "--tl-cols": colsCss(2, 0.5) }); });
}

/** After an answer went in from a column: one short line says where, and that your cursor stayed. */
export function toldLine(view: { dom: HTMLElement; scrollDOM: HTMLElement }, label: string, place: string) {
  const doc = view.dom.ownerDocument, el = doc.body.createDiv({ cls: "tl-panel-told" });
  const undo = platform.id === "mac" ? "⌘Z" : "Ctrl+Z";
  el.setText(T(`✓ 已插回 ${label}${place} · 光标还在你这里 · ${undo} 撤销`, `✓ Inserted at ${label}${place} · your cursor stayed · ${undo} to undo`));
  const r = view.scrollDOM.getBoundingClientRect();
  el.setCssProps({ "--tl-told-x": `${Math.round(r.left + r.width / 2)}px`, "--tl-told-y": `${Math.round(r.top + 10)}px` });
  window.setTimeout(() => el.remove(), 4000);
}
