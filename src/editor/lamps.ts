// 灯痕 (design baseline 1.0, stage 3): a small lantern (12 × 15 px, the outline of the bunny's lantern) at the end of
// the line where a discussion was asked, so you can see where you thought something through and how far it is. Six
// states, told apart by shape as well as colour, by the card when you point at it (editor/lamp-tip.ts) and by what a screen reader says
// (user 12-20: lit = thinking, green = ready, out = read):
//   think  purple, lit, breathes slowly (2 s)     AI is working on it
//   fresh  green, lit, one soft glow, then still   an answer (or AI's question) you have not looked at
//   kept   green, lit, no words (on an empty line: 「已读」) you looked at it and it is not in the note: it stays lit (user 12-25)
//   read   light gray outline                      it went into the note, and nothing in it is new
//   fail   orange outline with !                   it got no answer
//   stop   gray, out (dim)                         you stopped its last round
// The first two and fail say beside them which question it is and how far (editor/lamp-words.ts, user 12-28).
// Which of them show is chosen in the menu of the light at the bottom right ("灯痕", ui/light-menu.ts): all (default, user 12-27), only what is unfinished, unread or not used, none.
// Drawn by the plugin only, never written: copying, exporting, printing or reading view show none of it. A click
// shows its answer there, or opens the discussion; a click on an answer that shows opens its discussion, and on an open one folds it again (Esc folds it too; nothing of it is lost). Three or more
// on one line (user 12-20: five or six on one formula) are one lantern with a number; a click lists them.
import { openInTab, revealTab, tabsOn } from "./talk-tab-reg";
import { askRemove, canRemove, removeWord } from "./talk-remove";
import { Menu } from "obsidian";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import type { Range } from "@codemirror/state";
import lampSvg from "../../assets/bunny/lamp-mark.svg";
import { T } from "../i18n";
import { platform } from "../platform";
import { closeLampTip, lampTip } from "./lamp-tip";
import { askedNow, groupKind, lampWord, sayGroup, sayLamp } from "./lamp-words";
import { press, pressMenu } from "./press";
import { foldTalk, openTalk, talkUi } from "./talk-ui";
import type { Thing } from "./thing";
import { closeTask, closedTask, markAt, openTask, taskChanged, taskMarks } from "./task-marks";

export type LampKind = "think" | "fresh" | "kept" | "read" | "fail" | "stop";
/** all = every discussion; open = what is at work, unread, not used or failed; off = none. */
export type LampShow = "all" | "open" | "off";
export const LAMP_SHOWS: readonly LampShow[] = ["all", "open", "off"];

/** One discussion's mark in an editor. */
export interface Lamp {
  talk: number;
  /** Its task when it has a request at work or waiting there (a click goes to that request). */
  task?: number;
  /** The mark goes at the end of this position's line: where it was asked, or the end of the answer you took. */
  at: number;
  /** Where the cursor goes on a click: its place (a request) or the end of the answer you took. */
  to: number;
  kind: LampKind;
  /** What was asked (said when you point at it). */
  request: string;
  /** The question being answered, or answered last, when it is not that one (a follow-up). */
  now?: string;
  /** It opens as a box (a deep discussion, or one with more than one round); else the cursor going there shows it. */
  box: boolean;
  /** It is about a table or a drawing: the lantern stands beside it, also when it is read (0.5.5). */
  thing?: Thing;
  /** It is open in a tab of its own (S7): pointing says so, a click brings that tab to the front. */
  tab?: true;
  /** An old request line in the note: its own line end says how far it is (no 灯痕 drawn for it). */
  line?: true;
  /** There are no words on its line: the mark is all there is to know it by. */
  alone?: true;
  /** Its box stands aside and says so itself: no words beside the mark. */
  quiet?: true;
}

/** Whether a mark of this kind shows with this setting. */
export function lampShows(kind: LampKind, show: LampShow): boolean {
  if (show === "off") return false;
  return show === "all" || (kind !== "read" && kind !== "stop");
}

/** The lantern drawn once, then copied for every mark (none where there is no DOMParser: tests). Only the drawing: what a
 *  picture file says about itself (where it comes from) stays in the file, or it would be text inside every mark. */
let lampPic: Element | null | undefined;
function lampPicture(): Element | null {
  if (lampPic === undefined) {
    const svg = typeof DOMParser === "undefined" ? null : new DOMParser().parseFromString(lampSvg, "image/svg+xml").documentElement;
    svg?.querySelectorAll("metadata").forEach(m => m.remove());
    lampPic = svg && svg.nodeName.toLowerCase() === "svg" ? svg : null;
  }
  return lampPic;
}

/** The mark itself (also in the panel's columns and list). `kind` "lost" = its place is gone (dashed orange). */
export function lampDot(kind: LampKind | "lost"): HTMLElement {
  const el = createSpan({ cls: `tl-lamp is-${kind}` }), pic = lampPicture();
  if (pic) el.appendChild(el.ownerDocument.importNode(pic, true));
  return el;
}

/** Read in a box of its own (a discussion), not as gray text at its request. */
const inBox = (l: Lamp) => l.box || l.task === undefined;

const short = (s: string, n = 40) => (s.length > n ? s.slice(0, n) + "…" : s);

class LampWidget extends WidgetType {
  constructor(readonly lamp: Lamp) { super(); }
  eq(o: LampWidget) { const a = this.lamp, b = o.lamp; return a.talk === b.talk && a.kind === b.kind && a.to === b.to && a.at === b.at && a.task === b.task && a.request === b.request && a.now === b.now && a.box === b.box && a.tab === b.tab && a.quiet === b.quiet && a.alone === b.alone && a.thing?.from === b.thing?.from; }
  toDOM(view: EditorView) {
    const l = this.lamp, el = createSpan({ cls: "tl-lamp-at" });
    const dot = el.appendChild(lampDot(l.kind));
    sayLamp(el, l);
    // Pointing at it: what was asked, how far it is, and that it is in a tab (a click goes there)
    lampTip(view, el, dot, { ask: askedNow(l), state: lampWord(l.kind) + (l.tab ? T(" · 在标签页里，点一下切过去", " · open in a tab, click to go there") : ""), kind: l.kind });
    el.setAttribute("role", "button");
    press(el, () => toggleLamp(view, l), platform.touch && inBox(l) ? undefined : view);
    rightClick(el, menu => {
      menu.addItem(i => i.setTitle(l.tab ? T("切到它的标签页", "Go to its tab") : showing(view, l) ? T("收起讨论", "Fold the discussion") : T("打开讨论", "Open the discussion")).setIcon("message-square").onClick(() => toggleLamp(view, l)));
      if (tabsOn() && !l.tab) menu.addItem(i => i.setTitle(T("在标签页打开", "Open in a tab")).setIcon("panel-right").onClick(() => openInTab(l.talk)));
      if (!canRemove()) return;
      menu.addSeparator();
      menu.addItem(i => i.setTitle(removeWord()).setIcon("trash-2").setWarning(true).onClick(() => askRemove({ talk: l.talk })));
    });
    return el;
  }
  destroy() { closeLampTip(); }
  ignoreEvent() { return true; }
}

/** Our own menu on a lantern (user 12-26: how do I delete one?), instead of the note's. */
function rightClick(el: HTMLElement, fill: (menu: Menu) => void) {
  el.addEventListener("contextmenu", e => {
    e.preventDefault(); e.stopPropagation();
    const menu = new Menu();
    fill(menu);
    menu.showAtMouseEvent(e);
  });
}

/** It stands aside with an answer you did not see: a click shows it. */
const asideReady = (view: EditorView, l: Lamp) => l.kind !== "think" && view.state.field(talkUi, false)?.aside === l.talk;

/** Is this discussion showing now (its box open, or the answer of its request under the cursor)? */
function showing(view: EditorView, l: Lamp): boolean {
  const s = view.state;
  if (asideReady(view, l)) return false;
  if (s.field(talkUi, false)?.open.includes(l.talk)) return true;
  // A discussion read in its box (a deep one): only its open box counts, never the cursor being at its place
  if (l.task === undefined || l.box) return false;
  const m = s.field(taskMarks, false)?.find(x => x.id === l.task);
  return !!m && !!markAt([m], s.selection.main.head, s.doc) && s.field(closedTask, false) !== l.task;
}

/** A click on a mark: the discussion opens there, or folds when it is open already (nothing is lost either way). */
export function toggleLamp(view: EditorView, l: Lamp) {
  if (l.tab) { revealTab(l.talk); return; }
  // Phones and tablets: a discussion is read in its sheet or side panel; the cursor stays where it is
  if (platform.touch && inBox(l)) { view.dispatch({ effects: view.state.field(talkUi, false)?.open.includes(l.talk) ? foldTalk.of(l.talk) : openTalk.of(l.talk) }); return; }
  // Its answer shows in the text (gray words, or its changes): the click goes on to the discussion
  if (showing(view, l) && !view.state.field(talkUi, false)?.open.includes(l.talk) && l.kind !== "think") view.dispatch({ effects: openTalk.of(l.talk) });
  else if (showing(view, l)) {
    view.dispatch({ effects: [foldTalk.of(l.talk), ...(l.task === undefined ? [] : [closeTask.of(l.task)])] });
  } else {
    const to = Math.min(l.to, view.state.doc.length);
    view.dispatch({ selection: { anchor: to }, effects: [openTask.of(null), ...(inBox(l) ? [openTalk.of(l.talk)] : [])], scrollIntoView: true });
  }
  view.focus();
}

/** The marks to draw (at the end of the line of each place), as the setting says. */
/** `keep`: discussions showing now (open box, gray text at the cursor): their mark stays, so a second click folds them. */
export function lampRanges(lamps: readonly Lamp[], show: LampShow, lineEnd: (pos: number) => number, keep?: Set<number>): Range<Decoration>[] {
  if (show === "off" || !lamps.length) return [];
  const lines = new Map<number, Lamp[]>(), beside = new Map<number, Lamp[]>();
  for (const l of lamps) {
    if (!lampShows(l.kind, show) && !keep?.has(l.talk) && !l.tab && !l.thing) continue;
    if (l.thing) { beside.set(l.thing.from, [...(beside.get(l.thing.from) ?? []), l]); continue; }
    const end = lineEnd(l.at);
    lines.set(end, [...(lines.get(end) ?? []), l]);
  }
  const out: Range<Decoration>[] = [];
  for (const [from, here] of beside) out.push(Decoration.widget({ widget: new BesideWidget(here), side: -1, block: true }).range(from));
  for (const [end, here] of [...lines].sort((a, b) => a[0] - b[0])) {
    if (here.length >= LAMP_GROUP) out.push(Decoration.widget({ widget: new LampGroupWidget(here), side: 2 }).range(end));
    else for (const l of here) out.push(Decoration.widget({ widget: new LampWidget(l), side: 2 }).range(end));
  }
  return out;
}

/** From this many discussions on one line, they show as one lantern with a number. */
export const LAMP_GROUP = 3;
class LampGroupWidget extends WidgetType {
  constructor(readonly lamps: readonly Lamp[]) { super(); }
  eq(o: LampGroupWidget) { return o.lamps.length === this.lamps.length && o.lamps.every((l, i) => new LampWidget(l).eq(new LampWidget(this.lamps[i]))); }
  toDOM(view: EditorView) {
    const el = createSpan({ cls: "tl-lamp-at is-group" });
    const dot = el.appendChild(lampDot(groupKind(this.lamps)));
    el.createEl("sup", { cls: "tl-lamp-n", text: String(this.lamps.length) });
    sayGroup(el, this.lamps);
    lampTip(view, el, dot, { ask: T(`这一行有 ${this.lamps.length} 段讨论`, `${this.lamps.length} discussions on this line`), state: T("点一下，选一段看", "click to pick one"), kind: "none" });
    el.setAttribute("role", "button");
    if (canRemove()) rightClick(el, menu => { for (const l of this.lamps) menu.addItem(i => i.setTitle(T(`删除：${short(l.request, 30)}`, `Delete: ${short(l.request, 30)}`)).setIcon("trash-2").setWarning(true).onClick(() => askRemove({ talk: l.talk }))); });
    pressMenu(el, () => {
      const menu = new Menu(), r = el.getBoundingClientRect();
      for (const l of this.lamps) menu.addItem(i => i.setTitle(`${lampWord(l.kind)} · ${short(askedNow(l), 30)}`).onClick(() => toggleLamp(view, l)));
      menu.showAtPosition({ x: r.left, y: r.bottom + 4 });
    });
    return el;
  }
  destroy() { closeLampTip(); }
  ignoreEvent() { return true; }
}

/** Room for the bar Obsidian shows right of a table (it adds a column). */
const ADD_COLUMN = 20;

/** Beside a table or a drawing: a line of no height above it, the lanterns hanging at its right edge. */
class BesideWidget extends WidgetType {
  constructor(readonly lamps: readonly Lamp[]) { super(); }
  eq(o: BesideWidget) { return o.lamps.length === this.lamps.length && o.lamps.every((l, i) => new LampWidget(l).eq(new LampWidget(this.lamps[i]))); }
  get estimatedHeight() { return 0; }
  toDOM(view: EditorView) {
    const el = createDiv({ cls: "tl-lamp-beside" }), hang = el.createDiv({ cls: "tl-lamp-hang" });
    for (const l of this.lamps) hang.appendChild(new LampWidget(l).toDOM(view));
    hang.querySelectorAll(".tl-lamp-word").forEach((w, i) => { if (i) w.classList.add("is-more"); });
    // Obsidian cuts off at its own edge whatever is contenteditable="false" there (contain: paint), and this line has no
    // height. Written in capitals it is as little editable, and is not cut off. (CodeMirror sets it right after this.)
    queueMicrotask(() => el.setAttribute("contenteditable", "FALSE"));
    // Right beside a narrow table, not far away at the edge of the page; follows the table as it grows
    const near = () => {
      const t = el.isConnected ? el.nextElementSibling?.querySelector("table, svg") : null, box = el.getBoundingClientRect(), r = t?.getBoundingClientRect();
      if (r?.width && r.right <= box.right) hang.setCssProps({ "--tl-hang": `${Math.round(box.right - r.right) - (t?.matches("table") ? ADD_COLUMN : 0) - 24}px` });
      // its words go on to the right of it, never over the table; with no room left there, above
      const words = Array.from(hang.querySelectorAll<HTMLElement>(".tl-lamp-word"), w => w.offsetWidth);
      if (words.length) hang.toggleClass("is-tight", hang.getBoundingClientRect().right + Math.max(...words) + 6 > view.scrollDOM.getBoundingClientRect().left + view.scrollDOM.clientWidth);
    };
    window.setTimeout(() => {
      near();
      const t = el.nextElementSibling;
      if (!el.isConnected || !t || typeof ResizeObserver === "undefined") return;
      const watch = new ResizeObserver(() => { if (el.isConnected) near(); else watch.disconnect(); });
      for (const x of [t, t.querySelector("table, svg")]) if (x) watch.observe(x);
    }, 0);
    return el;
  }
  ignoreEvent() { return true; }
}

/** The setting changed: every editor draws its marks again. */
export function redrawLamps(views: Iterable<EditorView>) {
  for (const v of [...views]) { try { v.dispatch({ effects: taskChanged.of(0) }); } catch { /* that editor is closing */ } }
}

/** What each setting is called. */
export function lampShowLabel(show: LampShow): string {
  return show === "all" ? T("全部", "All") : show === "open" ? T("没处理完的", "Still open") : T("不显示", "None");
}
