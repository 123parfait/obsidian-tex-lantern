// The menu of the empty-line lantern: writing and asking on this line (user 12-27; finding and settings are in the menu
// of the light at the bottom right, ui/light-menu.ts). "Ask the lantern" first (the request box), then two columns of
// things to insert, then this note's discussions. The item under the mouse or the keys shows, in a small card beside the menu, how to
// get the same by typing (the menu's aim is that you stop needing it). The keys stay in the menu while it is open
// (it has the real focus): arrows move, Enter or Tab inserts, Esc closes; typing a letter closes it and the letter
// goes into the note. Each insert is one step of undo.
import type { Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { DEFS } from "../features/intents/defs";
import { T } from "../i18n";
import { openBoxFor } from "./ask-box";
import { imeKey } from "./ime";
import { pastHostOf } from "./past-panel";
import { togglePast } from "./ready-panel";
import { lanternMark } from "./talk-pet";

export interface MenuHost {
  /** Something was inserted or opened (the first-time line goes). */
  done(): void;
  command(id: string): boolean;
  /** What you type to ask (";;"), shown at the right of its item. */
  trigger?(): string;
}

interface Item { id: string; name: () => string; how: () => string; tag: () => string }

/** Things to insert, in two columns; the items before and after them have a row of their own. */
const GRID = [1, 6] as const;
export const LANTERN_ITEMS: Item[] = [
  { id: "ask", name: () => T("问灯笼", "Ask the lantern"), tag: () => T("问灯笼", "Ask the lantern"), how: () => T("也可以在正文输入 ;; 插入内容，;;; 讨论问题", "Or type ;; (insert) or ;;; (ask) in the note") },
  { id: "heading", name: () => T("标题", "Heading"), tag: () => T("插入标题", "Insert a heading"), how: () => T("也可以直接输入 # 加空格", "Or type # and a space") },
  { id: "todo", name: () => T("待办清单", "To-do list"), tag: () => T("插入待办清单", "Insert a to-do list"), how: () => T("也可以直接输入 3个待办 → Tab", "Or type 3 todos → Tab") },
  { id: "table", name: () => T("表格", "Table"), tag: () => T("插入表格", "Insert a table"), how: () => T("也可以直接输入 表格三行五列 → Tab", "Or type table 3x5 → Tab") },
  { id: "math", name: () => T("数学公式", "Formula"), tag: () => T("插入公式", "Insert a formula"), how: () => T("也可以直接输入 $$，或写 x平方 → Tab", "Or type $$, or x squared → Tab") },
  { id: "quote", name: () => T("引用", "Quote"), tag: () => T("插入引用", "Insert a quote"), how: () => T("也可以直接输入 > 加空格", "Or type > and a space") },
  { id: "link", name: () => T("笔记链接", "Note link"), tag: () => T("链接到另一篇笔记", "Link to another note"), how: () => T("也可以直接输入 [[", "Or type [[") },
  { id: "talks", name: () => T("本篇的讨论", "This note's discussions"), tag: () => T("看这篇笔记里问过的", "What was asked in this note"), how: () => T("右下角的 TeX 图标里也有，那里还能搜索讨论", "Also in the TeX icon at the bottom right, which can search them too") },
];

/** What an item puts on the empty line at `at` ("§" = where the cursor lands), or null for one that inserts nothing. */
export function lanternInsert(id: string, textAbove: string): string | null {
  const build = (d: string, p = {}) => DEFS.find(x => x.id === d)?.build(p).tpl ?? null;
  if (id === "heading") {
    // the level of the nearest heading above (one deeper under a level-1 title); none above = a level-1 title
    const m = [...textAbove.matchAll(/^(#{1,6})[ \t]/gm)].pop();
    const l = !m ? 1 : m[1].length === 1 ? 2 : m[1].length;
    return "#".repeat(l) + " §";
  }
  if (id === "todo") return build("todo", { n: 3 });
  if (id === "table") return build("table", { rows: 2, cols: 3 });
  if (id === "math") return "$$\n§\n$$";
  if (id === "quote") return "> §";
  if (id === "link") return "[[§]]";
  return null;
}

/**
 * Where an item goes: on an empty line, there; on a line with text (the lantern key), a link at the cursor and the
 * rest on a new line under it, so your line is never split or changed. `at` = where the cursor goes after.
 */
export function lanternPut(doc: Text, at: number, id: string): { from: number; to: number; insert: string; at: number } | null {
  const line = doc.lineAt(at), blank = !line.text.trim();
  const tpl = lanternInsert(id, doc.sliceString(0, blank ? at : line.to));
  if (tpl === null) return null;
  const caret = tpl.indexOf("§"), text = tpl.replace("§", ""), c = caret < 0 ? text.length : caret;
  if (blank) return { from: line.from, to: line.to, insert: text, at: line.from + c };
  if (id === "link") return { from: at, to: at, insert: text, at: at + c };
  return { from: line.to, to: line.to, insert: "\n" + text, at: line.to + 1 + c };
}

let openOne: { close(back: boolean): void } | null = null;

/** Kept on the screen (a phone, the end of a long line, the bottom of the window): above the line if no room below. */
function placeMenu(menu: HTMLElement, c: { left: number; top: number; bottom: number }, win: Window) {
  const w = win.innerWidth, h = win.innerHeight, mw = menu.offsetWidth, mh = menu.offsetHeight;
  menu.style.left = `${Math.round(Math.max(4, Math.min(c.left - 8, w - mw - 4)))}px`;
  const top = c.bottom + 6 + mh > h - 4 && c.top - 6 - mh >= 4 ? c.top - 6 - mh : c.bottom + 6;
  menu.style.top = `${Math.round(Math.max(4, Math.min(top, h - mh - 4)))}px`; // the line itself may be partly off the screen
}

/** The small card on the lit item: beside the menu where there is room, else under it (a narrow window or a phone). */
function showCard(card: HTMLElement, it: (typeof LANTERN_ITEMS)[number], el: HTMLElement, menu: HTMLElement, win: Window) {
  const r = el.getBoundingClientRect(), m = menu.getBoundingClientRect();
  card.empty();
  card.createDiv({ cls: "tl-lmenu-tag", text: it.tag() });
  card.createDiv({ cls: "tl-lmenu-how", text: it.how() });
  card.style.removeProperty("left"); // measured at the left edge, where nothing squeezes it
  const side = m.right + 8 + card.offsetWidth <= win.innerWidth - 4;
  card.style.left = `${Math.round(side ? m.right + 8 : m.left)}px`;
  card.style.top = `${Math.round(side ? r.top - 4 : m.bottom + 6)}px`;
}

/** The arrows: up and down through the rows, left and right in the two columns (null: not an arrow). */
export function nextItem(cur: number, key: string): number | null {
  const [a, b] = GRID, last = LANTERN_ITEMS.length - 1, inGrid = cur >= a && cur <= b, left = (cur - a) % 2 === 0;
  if (key === "ArrowDown") return !inGrid ? Math.min(cur + 1, last) : cur + 2 <= b ? cur + 2 : Math.min(b + 1, last);
  if (key === "ArrowUp") return !inGrid ? (cur === b + 1 ? b - 1 : Math.max(cur - 1, 0)) : cur - 2 >= a ? cur - 2 : a - 1;
  if (key === "ArrowRight") return inGrid && left ? cur + 1 : cur;
  if (key === "ArrowLeft") return inGrid && !left ? cur - 1 : cur;
  return null;
}

/** One item: its name, the lantern before 「问灯笼」, and in gray what you type for it or how many there are. */
function itemEl(into: HTMLElement, it: Item, extra: string): HTMLElement {
  const el = into.createDiv({ cls: "tl-lmenu-item" + (it.id === "ask" ? " is-ask" : ""), attr: { role: "menuitem", "data-id": it.id } });
  if (it.id === "ask") lanternMark(el.createSpan({ cls: "tl-lmenu-mark" }));
  el.createSpan({ text: it.name() });
  if (extra) el.createSpan({ cls: "tl-lmenu-extra", text: extra });
  return el;
}

export function openMenu(view: EditorView, at: number, host: MenuHost) {
  openOne?.close(false);
  const doc = view.dom.ownerDocument, win = doc.defaultView ?? window;
  const menu = doc.body.createDiv({ cls: "tl-lmenu", attr: { tabindex: "-1", role: "menu" } });
  let grid: HTMLElement | null = null;
  const talks = view.state.facet(pastHostOf)?.rows(view).length ?? 0;
  const card = doc.body.createDiv({ cls: "tl-lmenu-card" });
  const els: HTMLElement[] = [];
  let cur = 0;
  for (const [i, it] of LANTERN_ITEMS.entries()) {
    if (i === GRID[0] || i === GRID[1] + 1) menu.createDiv({ cls: "tl-lmenu-sep" });
    if (i === GRID[0]) grid = menu.createDiv({ cls: "tl-lmenu-grid" });
    const el = itemEl(i >= GRID[0] && i <= GRID[1] && grid ? grid : menu, it, it.id === "ask" ? host.trigger?.() ?? "" : it.id === "talks" && talks ? String(talks) : "");
    el.addEventListener("mousemove", () => { if (cur !== i) pick(i); }); // moved onto it (a mouse resting where the menu opens picks nothing)
    el.addEventListener("mousedown", e => { e.preventDefault(); choose(i); });
    els.push(el);
  }
  const place = () => {
    const c = view.coordsAtPos(at);
    if (!c) return close(true);
    placeMenu(menu, c, win);
    pick(cur);
  };
  function pick(i: number) {
    cur = i;
    els.forEach((e, k) => e.toggleClass("is-active", k === i));
    showCard(card, LANTERN_ITEMS[i], els[i], menu, win);
  }
  function choose(i: number) {
    const it = LANTERN_ITEMS[i];
    close(true);
    if (it.id === "ask") { if (openBoxFor(view, at, false, "")) host.done(); return; }
    if (it.id === "talks") { togglePast(view, true); return; }
    if (it.id === "link" && host.command("editor:insert-wikilink")) { host.done(); return; }
    const put = lanternPut(view.state.doc, at, it.id);
    if (!put) return;
    view.dispatch({ changes: { from: put.from, to: put.to, insert: put.insert }, selection: { anchor: put.at }, userEvent: "input.lantern", scrollIntoView: true });
    host.done();
  }
  function close(back: boolean) {
    if (openOne !== api) return;
    openOne = null;
    menu.remove(); card.remove();
    doc.removeEventListener("mousedown", outside, true);
    win.removeEventListener("resize", gone);
    view.scrollDOM.removeEventListener("scroll", gone);
    if (back) view.focus();
  }
  const api = { close };
  const outside = (e: MouseEvent) => { if (!menu.contains(e.target as Node)) close(false); };
  const gone = () => close(false);
  menu.addEventListener("keydown", e => {
    if (imeKey(e)) return; // an input method is choosing: its keys are not ours
    const k = e.key;
    if (k === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (k === "Enter" || k === "Tab" || k === " ") { e.preventDefault(); e.stopPropagation(); choose(cur); return; }
    const next = nextItem(cur, k);
    if (next !== null) { e.preventDefault(); e.stopPropagation(); pick(next); return; }
    if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // typing: the menu goes and the letter goes into the note, where you were
      e.preventDefault(); close(true);
      const h = view.state.selection.main.head;
      view.dispatch({ changes: { from: h, insert: k }, selection: { anchor: h + k.length }, userEvent: "input.type" });
    }
  });
  menu.addEventListener("compositionstart", () => close(true));
  openOne = api;
  doc.addEventListener("mousedown", outside, true);
  win.addEventListener("resize", gone);
  view.scrollDOM.addEventListener("scroll", gone);
  place();
  menu.focus({ preventScroll: true });
}

/** The open menu, closed (a test, or the note switched). */
export function closeLanternMenu() { openOne?.close(false); }
