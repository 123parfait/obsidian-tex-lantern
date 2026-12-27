// 灯痕 (design baseline 1.0, stage 3): a small lantern (12 × 15 px, the outline of the bunny's lantern) at the end of
// the line where a discussion was asked, so you can see where you thought something through and how far it is. Six
// states, told apart by shape as well as colour, by the words when you point at it and by what a screen reader says
// (user 12-20: lit = thinking, green = ready, out = read):
//   think  purple, lit, breathes slowly (2.5 s)   AI is working on it
//   fresh  green, lit, one soft glow, then still   an answer (or AI's question) you have not looked at; it says so in
//                                                  words beside it, 「好了，点开看」 (user 12-25)
//   kept   green, lit, no words                    you looked at it and it is not in the note: it stays lit (user 12-25)
//   read   light gray outline                      it went into the note, and nothing in it is new
//   fail   orange outline with !                   it got no answer
//   stop   gray, out (dim)                         you stopped its last round
// Which of them show is chosen in the menu of the light at the bottom right ("灯痕", ui/light-menu.ts): all (default, user 12-27), only what is unfinished, unread or not used, none.
// Drawn by the plugin only, never written: copying, exporting, printing or reading view show none of it. A click
// shows its answer there, or opens the discussion; a click on an answer that shows opens its discussion, and on an open one folds it again (Esc folds it too; nothing of it is lost). Three or more
// on one line (user 12-20: five or six on one formula) are one lantern with a number; a click lists them.
import { openInTab, revealTab, tabsOn } from "./talk-tab-reg";
import { askRemove, canRemove, removeWord } from "./talk-remove";
import { Menu, setTooltip } from "obsidian";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import type { Range } from "@codemirror/state";
import lampSvg from "../../assets/bunny/lamp-mark.svg";
import { T } from "../i18n";
import { platform } from "../platform";
import { press } from "./press";
import { foldTalk, openTalk, talkUi } from "./talk-ui";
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
  /** It opens as a box (a deep discussion, or one with more than one round); else the cursor going there shows it. */
  box: boolean;
  /** It is open in a tab of its own (S7): pointing says so, a click brings that tab to the front. */
  tab?: true;
  /** An old request line in the note: its own line end says how far it is (no 灯痕 drawn for it). */
  line?: true;
  /** Its box stands aside and says so itself: no words beside the mark. */
  quiet?: true;
}

/** Whether a mark of this kind shows with this setting. */
export function lampShows(kind: LampKind, show: LampShow): boolean {
  if (show === "off") return false;
  return show === "all" || (kind !== "read" && kind !== "stop");
}

/** The words for a state (pointing at the mark, a screen reader, the line of a request). */
export function lampWord(kind: LampKind): string {
  switch (kind) {
    case "think": return T("正在想", "thinking");
    case "fresh": return T("有新回答", "new answer");
    case "kept": return T("看过，还没用", "read, not used yet");
    case "read": return T("已读", "read");
    case "fail": return T("没写成", "failed");
    case "stop": return T("已停止", "stopped");
  }
}

/** The words beside a mark ("" = none): that an answer is ready, everywhere (user 12-25). The others only on a phone or
 *  tablet, where nothing can be pointed at: an iPhone user took the green lantern for a lost answer (12-23). */
const besideWord = (kind: LampKind) => !platform.touch && kind !== "fresh" ? "" : kind === "think" ? T("正在想…", "thinking…") : kind === "fresh" ? T("好了，点开看", platform.touch ? "ready, tap to read" : "ready, click to read") : kind === "fail" ? T("没问成，点开看", "failed, tap to see") : "";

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
  eq(o: LampWidget) { const a = this.lamp, b = o.lamp; return a.talk === b.talk && a.kind === b.kind && a.to === b.to && a.at === b.at && a.task === b.task && a.request === b.request && a.box === b.box && a.tab === b.tab && a.quiet === b.quiet; }
  toDOM(view: EditorView) {
    const l = this.lamp, el = createSpan({ cls: "tl-lamp-at" });
    el.appendChild(lampDot(l.kind));
    if (!l.tab && !l.quiet && besideWord(l.kind)) el.createSpan({ cls: "tl-lamp-word", text: besideWord(l.kind) });
    // Pointing at it says only what it is doing, in Obsidian's own small tooltip: 「正在想 · 改写第二段」 (T2: no
    // how-to words; the one in a tab says where it is, as a click goes there)
    setTooltip(el, `${lampWord(l.kind)} · ${short(l.request, 30)}` + (l.tab ? "\n" + T("已在标签页打开 · 点击切换", "Open in a tab · click to go there") : ""), { placement: "top" });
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
  return !!m && !!markAt([m], s.selection.main.head) && s.field(closedTask, false) !== l.task;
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
  const lines = new Map<number, Lamp[]>();
  for (const l of lamps) {
    if (!lampShows(l.kind, show) && !keep?.has(l.talk) && !l.tab) continue;
    const end = lineEnd(l.at);
    lines.set(end, [...(lines.get(end) ?? []), l]);
  }
  const out: Range<Decoration>[] = [];
  for (const [end, here] of [...lines].sort((a, b) => a[0] - b[0])) {
    if (here.length >= LAMP_GROUP) out.push(Decoration.widget({ widget: new LampGroupWidget(here), side: 2 }).range(end));
    else for (const l of here) out.push(Decoration.widget({ widget: new LampWidget(l), side: 2 }).range(end));
  }
  return out;
}

/** From this many discussions on one line, they show as one lantern with a number. */
export const LAMP_GROUP = 3;
/** The state a group's lantern shows: the one that most wants you (working, then new, failed, not used, stopped, read). */
export function groupKind(lamps: readonly Lamp[]): LampKind {
  const order: LampKind[] = ["think", "fresh", "fail", "kept", "stop", "read"];
  return order.find(k => lamps.some(l => l.kind === k)) ?? "read";
}

class LampGroupWidget extends WidgetType {
  constructor(readonly lamps: readonly Lamp[]) { super(); }
  eq(o: LampGroupWidget) { return o.lamps.length === this.lamps.length && o.lamps.every((l, i) => new LampWidget(l).eq(new LampWidget(this.lamps[i]))); }
  toDOM(view: EditorView) {
    const el = createSpan({ cls: "tl-lamp-at is-group" });
    el.appendChild(lampDot(groupKind(this.lamps)));
    el.createEl("sup", { cls: "tl-lamp-n", text: String(this.lamps.length) });
    setTooltip(el, T(`这一行有 ${this.lamps.length} 段讨论`, `${this.lamps.length} discussions on this line`), { placement: "top" });
    el.setAttribute("role", "button");
    if (canRemove()) rightClick(el, menu => { for (const l of this.lamps) menu.addItem(i => i.setTitle(T(`删除：${short(l.request, 30)}`, `Delete: ${short(l.request, 30)}`)).setIcon("trash-2").setWarning(true).onClick(() => askRemove({ talk: l.talk }))); });
    el.addEventListener("pointerdown", e => {
      e.preventDefault(); e.stopPropagation();
      if (e.button) return;
      const menu = new Menu();
      for (const l of this.lamps) menu.addItem(i => i.setTitle(`${lampWord(l.kind)} · ${short(l.request, 30)}`).onClick(() => toggleLamp(view, l)));
      const r = el.getBoundingClientRect();
      menu.showAtPosition({ x: r.left, y: r.bottom + 4 });
    });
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
