// 「本篇的讨论」, the list part (stage 3 S3; since S4+ one panel with the ready columns, design boards 8–9): the
// discussions of this note in three tabs: 正在想 (at work or failed), 好了 (an answer you have not looked at: shown as
// the side-by-side columns, editor/ready-panel.ts), 以前的 (read, stopped, or with no place in the note any more). A
// line says what was asked, where it is (or "原文位置已失效" with 重新关联) and when. A click (or Enter) goes there and
// opens it, Delete deletes it (asked first); ⋯ (or →) shows what else can be done with it. It never moves the cursor by itself and never changes the
// note unless you click one of the actions that say so.
import { Facet } from "@codemirror/state";
import type { Extension } from "@codemirror/state";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import { T } from "../i18n";
import type { PastAct, PastKind, PastRow } from "../services/note-talks";
import { lampDot } from "./lamps";
import { talkAnchors } from "./talk-anchors";
import { askRemove, removeButton, removeWord } from "./talk-remove";
import { taskMarks, taskRev } from "./task-marks";

/** What the list needs of the task service. */
export interface PastHost {
  rows(view: EditorView): PastRow[];
  act(view: EditorView, row: PastRow, act: PastAct): boolean;
  /** 导出 (none = not offered). */
  exportAll?(): void;
  /** Where they are kept, for the last line. */
  where?(): string;
  /** The list was shown (the history opened). */
  opened?(): void;
}

export type PastTab = "think" | "fresh" | "past";
export const PAST_TABS: readonly PastTab[] = ["think", "fresh", "past"];
export const tabOf = (k: PastKind): PastTab => (k === "think" || k === "fail" ? "think" : k === "fresh" ? "fresh" : "past");
export const tabName = (t: PastTab) => (t === "think" ? T("正在想", "Working") : t === "fresh" ? T("好了", "Ready") : T("以前的", "Earlier"));

/** The list's host, given once to the editors (the panel reads it from here). */
export const pastHostOf = Facet.define<PastHost, PastHost | null>({ combine: v => v[0] ?? null });
export function makePastPanel(host: PastHost): Extension { return pastHostOf.of(host); }

/** The actions on one line, in the order shown (those that do not fit it are left out). */
export function actsFor(r: PastRow): PastAct[] {
  const live = r.to !== undefined, out: PastAct[] = [];
  if (live) out.push("open"); else out.push("relink");
  if (r.request) out.push("question");
  if (r.answer) out.push("answer");
  if (r.rounds) out.push("note");
  if (live) out.push("unlink");
  out.push("delete");
  return out;
}
export function actLabel(a: PastAct): string {
  switch (a) {
    case "open": return T("打开", "Open");
    case "relink": return T("关联到光标处", "Link at the cursor");
    case "question": return T("问题放进正文", "Question into the note");
    case "answer": return T("回答放进正文", "Answer into the note");
    case "note": return T("保存为笔记", "Save as a note");
    case "unlink": return T("取消关联", "Unlink");
    case "delete": return removeWord();
  }
}

const day = (ms: number) => { const d = new Date(ms); return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** What the list asks of the panel it is in. */
export interface PastOwner { close(): void; tab(t: PastTab): void; /** Other rows than before: the numbers on the tabs. */ changed(): void }

export class PastList {
  rows: PastRow[] = [];
  tab: PastTab = "past";
  /** The line the keys are on (its index in the tab), and the one whose actions show. */
  at = 0;
  more: string | null = null;
  /** The one of them the keys are on. */
  private act = 0;
  private sig = "";
  private timer: number | null = null;
  constructor(readonly view: EditorView, private host: PastHost, private list: HTMLElement, private owner: PastOwner) {
    list.addEventListener("keydown", this.key);
  }

  /** Called on every editor update while the panel is up: read again when the places changed (never on every key). */
  update(u: ViewUpdate, shown: boolean) {
    const moved = u.startState.field(taskRev, false) !== u.state.field(taskRev, false) || u.startState.field(taskMarks, false) !== u.state.field(taskMarks, false) || u.startState.field(talkAnchors, false) !== u.state.field(talkAnchors, false);
    if (moved) this.refresh(shown);
    else if (u.docChanged && this.timer === null) this.timer = window.setTimeout(() => { this.timer = null; this.refresh(shown); }, 300);
  }

  private idOf = (r: PastRow) => r.key ?? `t${r.talk}`;
  private shown(): PastRow[] { return this.rows.filter(r => tabOf(r.kind) === this.tab); }
  /** How many in a tab (`but`: discussions the columns show, not counted twice). */
  count(t: PastTab, but?: ReadonlySet<number>) { return this.rows.filter(r => tabOf(r.kind) === t && !(r.talk !== undefined && but?.has(r.talk))).length; }

  /** Read the rows again; drawn again only when they changed (and when shown). */
  refresh(draw = true) {
    this.rows = this.host.rows(this.view);
    const sig = JSON.stringify(this.rows) + this.tab + this.at + this.more;
    if (sig !== this.sig && draw) { this.sig = sig; this.draw(); this.owner.changed(); }
  }

  focusSoon() { window.setTimeout(() => this.list.focus({ preventScroll: true }), 0); }

  /** The tab it opens on: what waits for you first, then what is at work, else the earlier ones. */
  firstTab(): PastTab {
    this.rows = this.host.rows(this.view);
    return this.count("fresh") ? "fresh" : this.count("think") ? "think" : "past";
  }

  show(t: PastTab) { this.tab = t; this.at = 0; this.more = null; this.sig = ""; this.refresh(); }
  reset() { this.more = null; this.sig = ""; if (this.timer !== null) { window.clearTimeout(this.timer); this.timer = null; } }

  private set(change: () => void) { change(); this.sig = ""; this.refresh(); }

  private run(r: PastRow, a: PastAct) {
    // A window asks first; the keys are back in the list after it
    if (a === "delete") { askRemove(r, gone => { this.set(() => { if (gone) this.more = null; }); this.focusSoon(); }); return; }
    const ok = this.host.act(this.view, r, a);
    this.set(() => { if (ok && a !== "note") this.more = null; });
    if (ok && (a === "open" || a === "relink")) this.view.focus();
  }

  private key = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    const rows = this.shown(), r = rows[this.at], stop = () => { e.preventDefault(); e.stopPropagation(); };
    const acts = r && this.more === this.idOf(r) ? actsFor(r) : null;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { stop(); this.set(() => { this.more = null; this.at = Math.max(0, Math.min(rows.length - 1, this.at + (e.key === "ArrowDown" ? 1 : -1))); }); }
    else if (e.key === "Tab" && !e.altKey && !e.ctrlKey) { stop(); this.owner.tab(PAST_TABS[(PAST_TABS.indexOf(this.tab) + (e.shiftKey ? 2 : 1)) % 3]); }
    else if ((e.key === "Delete" || e.key === "Backspace") && r) { stop(); if (!e.repeat) this.run(r, "delete"); }
    else if (acts && e.key === "Enter") { stop(); this.run(r, acts[Math.min(this.act, acts.length - 1)]); }
    else if (acts && (e.key === "ArrowRight" || e.key === "ArrowLeft" && this.act > 0)) { stop(); this.set(() => { this.act = Math.max(0, Math.min(acts.length - 1, this.act + (e.key === "ArrowRight" ? 1 : -1))); }); }
    else if (e.key === "Enter" && r) { stop(); this.run(r, r.to !== undefined ? "open" : "relink"); }
    else if ((e.key === "ArrowRight" || e.key === "ContextMenu") && r) { stop(); this.set(() => { this.act = 0; this.more = acts ? null : this.idOf(r); }); }
    else if (e.key === "ArrowLeft" && this.more) { stop(); this.set(() => { this.more = null; }); }
    else if (e.key === "Escape") { stop(); if (this.more) this.set(() => { this.more = null; }); else this.owner.close(); }
  };

  draw() {
    const list = this.list;
    list.empty();
    const rows = this.shown();
    this.at = Math.max(0, Math.min(this.at, rows.length - 1));
    if (!rows.length) list.createDiv({ cls: "tl-past-empty", text: this.tab === "past" ? T("还没有以前的讨论。打 ;; 或 ;;; 提问，读过的讨论会留在这里。", "No earlier discussions yet. Ask with ;; or ;;;: discussions you have read stay here.") : T("没有。", "None.") });
    rows.forEach((r, i) => {
      const id = this.idOf(r), row = list.createDiv({ cls: "tl-past-row" + (i === this.at ? " is-at" : ""), attr: { role: "option", "aria-selected": String(i === this.at) } });
      const lost = r.kind === "lost" || r.kind === "loose";
      row.appendChild(lampDot(lost ? "lost" : r.kind as Exclude<PastKind, "lost" | "loose">));
      row.createSpan({ cls: "tl-past-req", text: r.request || T("（没写问题）", "(no question)") });
      row.createSpan({ cls: "tl-past-where" + (lost ? " is-lost" : ""), text: r.where });
      row.createSpan({ cls: "tl-past-when", text: day(r.when) });
      if (lost) this.button(row, "tl-past-relink", r.unsure ? T("指出是哪一处", "Show where") : T("重新关联", "Link again"), r.unsure ? T("有几处都像它：把光标放在对的那一处（或选中那段文字）再点", "Several places look like it: put the cursor on the right one (or select that text), then click") : T("关联到光标所在的地方（或选中的文字）", "Link it where the cursor is (or to the selected text)"), () => this.run(r, "relink"));
      this.button(row, "tl-past-more", "⋯", T("更多（→）", "More (→)"), () => this.set(() => { this.at = i; this.act = 0; this.more = this.more === id ? null : id; }));
      removeButton(row, b => b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); this.set(() => { this.at = i; }); this.run(r, "delete"); }));
      row.addEventListener("pointerdown", e => { if ((e.target as HTMLElement).closest("button")) return; e.preventDefault(); this.set(() => { this.at = i; }); this.run(r, lost ? "relink" : "open"); });
      if (this.more !== id) return;
      const acts = list.createDiv({ cls: "tl-past-acts" });
      actsFor(r).forEach((a, k) => this.button(acts, "tl-past-act" + (k === this.act ? " is-at" : "") + (a === "delete" ? " mod-warning" : ""), actLabel(a), actLabel(a), () => this.run(r, a)));
    });
    list.querySelector(".tl-past-row.is-at")?.scrollIntoView?.({ block: "nearest" });
  }

  private button(parent: HTMLElement, cls: string, text: string, label: string, run: () => void) {
    const b = parent.createEl("button", { cls, text, attr: { "aria-label": label, tabindex: "-1" } });
    b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); run(); });
  }
}
