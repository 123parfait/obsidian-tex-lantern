// Drawing the side-by-side panel (editor/ready-panel.ts holds it; final design mockups/panel-final.png): the row at
// the top with a chip per discussion, the columns (each one a whole discussion box under one title line: number,
// request, what it is doing only when that says something, the way there, window buttons), a short keys line (? opens
// all of them), the top edge you drag to change its most height and the line between two columns. Window buttons follow the system: — ▢ ✕ on Windows and Linux, the
// three lights on a Mac. Nothing here changes any state by itself: every click goes back through `act`.
import type { EditorState } from "@codemirror/state";
import { T } from "../i18n";
import { platform } from "../platform";
import { keepCaret, openInTab, tabsOn } from "./talk-tab-reg";
import { type Lamp, lampDot } from "./lamps";
import { PanelState, numOf } from "./panel-state";
import { PAST_TABS, type PastTab, tabName } from "./past-panel";

/** One discussion of this note in the panel: its request, and where its place ends. live = AI still at it (pinned). */
export interface ReadyItem {
  talk: number; request: string; to: number; asks: boolean; live?: boolean;
  /** Its newest answer is to a follow-up (real-device test 12-23: a folded chip says 追问已答). */
  followed?: boolean;
}

/** What a click asks for. */
export type PanelAct =
  | { do: "bring" | "min" | "close" | "zoom" | "jump" | "focus"; talk: number }
  | { do: "hide" } | { do: "pin" } | { do: "export" }
  | { do: "tab"; tab: PastTab };

/**
 * Where a place is, said the way you think of it (user 12-20: 「公式下方」「“夹逼定理…”那句」, not "paragraph 3"): what
 * stands right before it — a formula, a table, code, a heading, or the sentence it follows, by its first words.
 */
export function placeWords(state: EditorState, to: number): string {
  const doc = state.doc;
  let line = doc.lineAt(Math.min(to, doc.length)), end = Math.min(to, doc.length);
  while (!doc.sliceString(line.from, end).trim() && line.number > 1) { line = doc.line(line.number - 1); end = line.to; }
  const text = doc.sliceString(line.from, end).trim();
  if (!text) return T("笔记开头", "start of the note");
  if (/\$\$\s*$/.test(text) || /^\\(end|\])/.test(text)) return T("公式下方", "below the formula");
  if (/^\|.*\|$/.test(text)) return T("表格下方", "below the table");
  if (/^(```|~~~)/.test(text)) return T("代码下方", "below the code");
  const h = /^#{1,6}\s+(.*)$/.exec(text);
  if (h) return T(`「${cut(h[1].trim(), 20)}」标题下`, `under "${cut(h[1].trim(), 24)}"`);
  // The sentence it follows: the last one before the place, by its first few words
  const plain = text.replace(/^(?:[-*+>]|\d+[.)])\s+|^[;；]{2,3}/, "").replace(/\$[^$]*\$/g, "…").replace(/[*_`~[\]]/g, "");
  const parts = (plain.match(/[^。！？!?；;]+?(?:[。！？!?；;]+|\.(?=\s|$|[A-Z\u2e80-\uffef])|$)/g) ?? []).map(x => x.trim()).filter(Boolean);
  const last = (parts[parts.length - 1] ?? plain).replace(/[。！？!?；;.]+$/, "");
  return T(`「${cut(last, 16)}」那句`, `the sentence "${cut(last, 24)}"`);
}

/** The first words of `s`, at most `n` wide (a Chinese character counts as two). */
const cut = (s: string, n: number) => {
  let w = 0, out = "";
  for (const ch of s) { w += /[\u2e80-\uffef]/.test(ch) ? 2 : 1; if (w > n) return out.trimEnd() + "…"; out += ch; }
  return out;
};
const short = (s: string, n = 6) => (s.length > n ? s.slice(0, n) + "…" : s);
const button = (parent: HTMLElement, cls: string, text: string, label: string, run: () => void) => {
  const b = parent.createEl("button", { cls, text, attr: { "aria-label": label, tabindex: "-1" } });
  b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); run(); });
  return b;
};

/** What the top row shows: which tab, how many in each, the chips (only with the columns), whether it is pinned. */
export interface PanelHead { tab: PastTab; counts: Record<PastTab, number>; cols: boolean; pinned: boolean; exp?: boolean }

/**
 * The top row of the one panel (design boards 8–9): 「本篇的讨论」, the three tabs with how many are in each, a chip
 * for each ready discussion not in the columns (③ 总结要点 ✓), 钉住 and how to put it away.
 */
export function drawBar(bar: HTMLElement, p: PanelState, items: readonly ReadyItem[], cols: readonly number[], inline: readonly number[], act: (a: PanelAct) => void, h: PanelHead) {
  bar.empty();
  bar.createSpan({ cls: "tl-panel-title", text: T("本篇的讨论", "This note's discussions") });
  for (const t of PAST_TABS) {
    const tab = bar.createSpan({ cls: "tl-panel-tab" + (h.tab === t ? " is-on" : ""), text: `${tabName(t)} ${h.counts[t]}`, attr: { role: "tab", "aria-selected": String(h.tab === t) } });
    tab.addEventListener("pointerdown", e => { e.preventDefault(); act({ do: "tab", tab: t }); });
  }
  // A chip only for one that is not in the columns now (user 12-20: what the columns show is not said twice)
  if (h.cols) for (const it of items) {
    const here = inline.includes(it.talk), shown = cols.includes(it.talk);
    if (shown) continue;
    const chip = bar.createSpan({ cls: "tl-panel-chip" + (here ? " is-inline" : "") + (p.min.includes(it.talk) ? " is-min" : "") + (it.asks ? " is-asks" : "") });
    chip.createSpan({ cls: "tl-panel-label", text: numOf(p, it.talk) });
    chip.createSpan({ cls: "tl-panel-chip-text", text: here ? T("在原处打开", "open in place") : short(it.request) + (it.asks ? " 💬" : it.live ? " …" : it.followed ? T(" · 追问已答", " · follow-up answered") : " ✓") });
    chip.setAttr("aria-label", it.request);
    chip.addEventListener("pointerdown", e => { e.preventDefault(); dragChip(chip, e, here ? null : it.talk, () => act({ do: here ? "jump" : "bring", talk: it.talk }), col => { act({ do: "focus", talk: col }); act({ do: "bring", talk: it.talk }); }); });
  }
  const right = bar.createSpan({ cls: "tl-panel-right" });
  if (h.exp && !h.cols) button(right, "tl-panel-export", T("导出讨论记录", "Export discussions"), T("备份所有讨论，能原样恢复（要能读能改的文字，用一段讨论的「保存为笔记」）", "A backup of every discussion that restores them as they were (for text to read and edit: “Save as a note” on one)"), () => act({ do: "export" }));
  const pin = right.createSpan({ cls: "tl-panel-pin" + (h.pinned ? " is-on" : ""), text: h.pinned ? T("📌 已固定", "📌 Fixed") : T("📌 固定", "📌 Keep open"),
    attr: { role: "button", "aria-label": h.pinned ? T("不再固定：最后一个讨论离开时面板收起", "Not fixed: the panel folds away when its last discussion leaves") : T("固定：面板不自己收起（新回答作为上面的小标签进来，不挤走正在看的）", "Keep open: the panel stays (new answers come in as chips at the top, never pushing out what you read)") } });
  pin.addEventListener("pointerdown", e => { e.preventDefault(); act({ do: "pin" }); });
  const hide = right.createSpan({ cls: "tl-panel-hide", text: T("Esc 收起", "Esc hide") });
  hide.addEventListener("pointerdown", e => { e.preventDefault(); act({ do: "hide" }); });
}

/**
 * A chip pressed: let go where it was = a click; dragged onto a column = it goes into that column (spec v0.9 T6
 * 「拖到某栏」, the one there goes up to the chips). Pointer events, so the note keeps its focus.
 */
function dragChip(chip: HTMLElement, down: PointerEvent, talk: number | null, click: () => void, into: (col: number) => void) {
  const doc = chip.ownerDocument, x0 = down.clientX, y0 = down.clientY;
  let moved = false, over: HTMLElement | null = null;
  const colAt = (e: PointerEvent) => (doc.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest?.<HTMLElement>(".tl-panel-col") ?? null;
  const move = (e: PointerEvent) => {
    if (talk === null) return;
    if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) > 6) { moved = true; chip.addClass("is-dragging"); }
    if (!moved) return;
    const c = colAt(e);
    if (c !== over) { over?.removeClass("is-drop"); over = c; over?.addClass("is-drop"); }
  };
  const up = (e: PointerEvent) => {
    doc.removeEventListener("pointermove", move); doc.removeEventListener("pointerup", up);
    chip.removeClass("is-dragging"); over?.removeClass("is-drop");
    if (!moved) { click(); return; }
    const c = colAt(e), col = Number(c?.dataset.talk);
    if (c && col !== talk) into(col);
  };
  doc.addEventListener("pointermove", move); doc.addEventListener("pointerup", up);
}

/**
 * 一行模式 (spec v0.9 T6): each discussion short with its 灯痕 (at most three, then +N) and ▴ to open the panel again.
 * A click on one opens it for a look (Esc → the line again); ▴ opens the panel for good; dragged lower it closes.
 */
export function drawOneLine(bar: HTMLElement, items: readonly ReadyItem[], fails: readonly Lamp[], open: (l: Lamp) => void, peek: (talk: number) => void, expand: () => void) {
  bar.empty();
  bar.createSpan({ cls: "tl-panel-one-mark", text: "🏮" });
  // the ones that failed are said too (orange !): a click goes to its place, its box says what went wrong
  const all: ({ it: ReadyItem } | { fail: Lamp })[] = [...items.map(it => ({ it })), ...fails.map(fail => ({ fail }))];
  for (const x of all.slice(0, 3)) {
    const req = "it" in x ? x.it.request : x.fail.request;
    const one = bar.createSpan({ cls: "tl-panel-one" + ("fail" in x ? " is-fail" : ""), attr: { role: "button", "aria-label": req } });
    one.appendChild(lampDot("it" in x ? (x.it.live ? "think" : "fresh") : "fail"));
    one.createSpan({ text: short(req, 10) + ("fail" in x ? " !" : x.it.asks ? " 💬" : x.it.live ? " …" : " ✓") });
    one.addEventListener("pointerdown", e => { e.preventDefault(); if ("it" in x) peek(x.it.talk); else open(x.fail); });
  }
  if (all.length > 3) bar.createSpan({ cls: "tl-panel-one-more", text: `+${all.length - 3}` });
  const right = bar.createSpan({ cls: "tl-panel-right" });
  button(right, "tl-panel-unfold", "▴", T("展开面板", "Open the panel up again"), expand);
}

/**
 * What a column's title says besides its request: nothing while it simply waits to be read; "2 rounds" once you
 * asked more; "AI asks you" (user 12-18: every panel discussion is ready anyway, so "1 round ✓ ready" said nothing).
 * While a follow-up is being answered (`busy`) the purple 灯痕 before the request says it, not words (user 12-20).
 */
export function colStatus(rounds: number, doing: string, busy = false): string {
  return [rounds >= 2 ? T(`${rounds} 轮`, `${rounds} rounds`) : "", busy ? "" : doing].filter(Boolean).join(" · ");
}

/**
 * The title line of a column: its label, its request (never ";;;"), the 灯痕 while it works (`think` = its words, for
 * the pointer and screen readers), then the way there and the window buttons, which show only on hover or focus.
 */
export function drawColHead(head: HTMLElement, p: PanelState, it: ReadyItem, status: string, act: (a: PanelAct) => void, stop?: () => void, think = "") {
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
  if (think) head.appendChild(lampDot("think")).setAttribute("aria-label", think);
  const req = head.createSpan({ cls: "tl-panel-req", text: it.request.replace(/^\s*;{2,3}/, "").trim() });
  req.setAttribute("aria-label", it.request);
  if (status) head.createSpan({ cls: "tl-panel-status", text: status });
  if (stop) button(head, "tl-panel-stop", T("停止", "Stop"), T("停止", "Stop"), stop);
  if (tabsOn()) button(head, "tl-panel-totab", "⧉", T("在标签页打开", "Open in a tab"), () => { const col = head.closest(".tl-panel-col") ?? head.parentElement; if (col) keepCaret(col, it.talk); openInTab(it.talk); });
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
  return [["←→", T("上一句 / 下一句", "previous / next sentence")], ["↑↓", T("上一段 / 下一段", "previous / next paragraph")],
    [alt + "←→", T("换栏", "other column")], ["1–9", T("调出第几个", "bring one in")], ["Enter", T("收下这句，跳到下一句", "keep it, on to the next")],
    ["Shift+Enter", T("不要这句", "skip it")], ["Tab", T("把收下的插回原处（光标不动）", "put what is kept in at its place (cursor stays)")], ["Q", T("引用来追问", "quote to ask about it")],
    ["/", T("查找", "find")], ["Ctrl+A", T("这一轮全收下 / 全不要", "keep all of this round / none")], ["F", T("放大 / 还原并排", "only this one / side by side")],
    ["-", T("收起成小框", "fold to a chip")], ["L", T("看全部讨论（正在想 / 以前的）", "all discussions (working / earlier)")], ["X", T("关掉（回答不删）", "close (the answer stays)")], ["Esc", T("一层层退出", "step back out")], ["?", T("收起这张表", "hide this list")]];
}

/** The keys line under the columns: three keys, or all of them after ? (the panel's own keys work only while you pick in it, never while you type). */
export function keysLine(el: HTMLElement, zoomed: boolean, all = false) {
  el.empty();
  el.toggleClass("is-all", all);
  if (all) { for (const [k, v] of panelKeys()) { el.createSpan({ cls: "tl-panel-k", text: k }); el.createSpan({ cls: "tl-panel-v", text: v }); } return; }
  el.setText(zoomed ? T("F 回到并排 · Tab 写入 · ? 按键", "F side by side · Tab put in · ? keys") : T("Enter 收下 · Tab 写入 · ? 按键", "Enter keep · Tab put in · ? keys"));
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
