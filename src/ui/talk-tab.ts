// A discussion in a tab of its own (stage 3 S7, design: one column to read, user's prototype 12-20). It is an ordinary
// Obsidian tab: drag it beside the note, below it, or out into its own window. What it shows:
//   ⟨lantern⟩ title                         (Obsidian's tab: the first question, or the name you gave it)
//   ↗ note · place          参考 N ▾  ⋯     (the way back to its place; the notes it reads; the rest)
//   question in bold / answer / thin rule … (every round, one after the other; the chosen one has the bunny)
//   ┌ 继续追问…                         ┐
//   └ 📎 参考范围 ▾  思考 ▾  查看发送内容  ↵ ┘  (what goes with the next question; it is the same box as in the note)
// The tab is only a place to show the discussion: closing it ends nothing (a question at work goes on and is kept).
import { ItemView, Menu, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { T } from "../i18n";
import { platform } from "../platform";
import { boxFor, type TalkBlockHost } from "../editor/talk-block";
import { caretBack, keepCaret } from "../editor/talk-tab-reg";
import { nameOf } from "../discuss/free-note";
import type { TalkTabs } from "../services/talk-tabs";
import { tabFoot, tabRow, type RowActs } from "./talk-tab-parts";

export const TALK_VIEW = "tex-lantern-discussion";
/** Obsidian puts this name on the drawing as a class: no style of ours may be called the same (12-26: `tl-lantern` was,
 *  and the icon lay on the first letter of the tab's title). */
export const TALK_ICON = "tex-lantern-talk-icon";

/** What is kept of a tab (also across a restart): which discussion, or that it is a new one with nothing yet. */
export interface TalkTabState { key?: string; talk?: number; fresh?: "new" | "temp" }

/** What the tab needs of the plugin. */
export interface TabHost {
  tabs: TalkTabs;
  host: TalkBlockHost;
  pet(): boolean;
  acts: Omit<RowActs, "rename">;
  /** It closed (nothing ends; a temporary one goes). */
  closed(talk: number): void;
  /** The tabs changed (opened, closed, another discussion): marks in the notes are drawn again. */
  changed(talk: number | undefined): void;
}

export class TalkTabView extends ItemView {
  talk: number | undefined;
  key: string | undefined;
  fresh: "new" | "temp" | undefined;
  private box: ReturnType<typeof boxFor> | null = null;
  private shell: EditorView | null = null;
  private title = "";
  private rowKey = "";
  /** The number the page was drawn with last (what is typed goes along when it changes), and whether it had no place then. */
  private last: number | undefined;
  private floating = false;

  constructor(leaf: WorkspaceLeaf, private th: TabHost) { super(leaf); }
  getViewType() { return TALK_VIEW; }
  getIcon() { return TALK_ICON; }
  getDisplayText() { return this.title || (this.fresh === "temp" ? T("临时讨论", "Temporary discussion") : T("新的讨论", "New discussion")); }

  getState(): Record<string, unknown> { return { ...(this.key ? { key: this.key } : {}), ...(this.talk !== undefined ? { talk: this.talk } : {}), ...(this.fresh && !this.key ? { fresh: this.fresh } : {}) }; }
  async setState(state: unknown, result: ViewStateResult) {
    const s = (state ?? {}) as TalkTabState, tabs = this.th.tabs, was = this.talk;
    this.last = undefined;
    this.key = typeof s.key === "string" ? s.key : undefined;
    this.fresh = s.fresh === "temp" || s.fresh === "new" ? s.fresh : undefined;
    // A talk number is only good in the session it was made in: the kept name decides when there is one
    const t = typeof s.talk === "number" && tabs.t.talks.get(s.talk) ? s.talk : undefined;
    this.talk = this.key ? tabs.t.history.talkOf(this.key) ?? (t !== undefined && tabs.t.history.keyOf(t) === this.key ? t : undefined) : t;
    if (this.key && this.talk === undefined) this.talk = tabs.live(this.key);
    if (this.talk !== undefined) this.key ??= tabs.t.history.keyOf(this.talk);
    await super.setState(state, result);
    this.draw();
    if (was !== this.talk) { if (was !== undefined) this.th.changed(was); this.th.changed(this.talk); }
  }

  async onOpen() {
    this.contentEl.addClass("tl-tab-view");
    if (platform.touch) this.contentEl.addClass("is-touch");
    this.registerInterval(window.setInterval(() => this.tick(), 250));
    this.draw();
  }
  async onClose() {
    const talk = this.talk;
    this.box = null; this.talk = undefined;
    this.shell?.destroy(); this.shell = null;
    if (talk !== undefined) { this.th.closed(talk); this.th.changed(talk); }
  }

  /** An editor with no note, for the parts of the box that ask one (a tab is not in any note). */
  private shellView(): EditorView { return this.shell ??= new EditorView({ state: EditorState.create({ doc: "" }) }); }

  /** Kept by its name, the discussion may come back as another talk (linked somewhere, brought back): follow it. */
  private tick() {
    const tabs = this.th.tabs;
    if (this.key) {
      // Its text went from the note: it goes on here with its rounds only, until that text is back or you link it
      const h = tabs.t.history, off = this.talk === undefined || h.waitsOff(this.talk), now = h.talkOf(this.key) ?? (off ? tabs.live(this.key) : undefined);
      if (now !== undefined && (now !== this.talk || tabs.floating(now) !== this.floating)) {
        const was = this.talk, here = this.contentEl.contains(this.contentEl.ownerDocument.activeElement);
        if (this.last !== undefined) tabs.carry(this.last, now);
        if (here && was === now) keepCaret(this.contentEl, now);
        this.talk = now; this.draw(here);
        if (was !== undefined) this.th.changed(was);
        this.th.changed(now); return;
      }
      // Its record was read only now (Obsidian just started)
      if (this.talk === undefined && tabs.record(this.key) && !this.contentEl.querySelector(".tl-tab-away")) { this.draw(); return; }
    } else if (this.talk !== undefined) {
      const key = tabs.t.history.keyOf(this.talk);
      if (key) { this.key = key; this.fresh = undefined; }
    }
    // A new one whose first question got nothing back at all (or was dropped): back to the empty page, the words kept
    if (this.talk !== undefined && !tabs.t.talks.get(this.talk)) { this.talk = undefined; this.draw(); return; }
    this.box?.update(this.th.pet());
    // Its 插入 button names the note it goes into: that follows the note you were in last
    const box = this.box, word = box && this.talk !== undefined ? tabs.putWord(this.talk) : "";
    if (box && box.dom.dataset.putWord !== word) { box.dom.dataset.putWord = word; box.dom.querySelectorAll(".tl-talk-insert").forEach(b => b.setText(word)); }
    this.drawRow();
  }

  /** The whole page again (another discussion, or none yet). */
  draw(focus = true) {
    const el = this.contentEl;
    if (!el.isConnected && !el.parentElement) return;
    el.empty();
    this.box = null; this.rowKey = "";
    el.createDiv({ cls: "tl-tab-row" });
    const page = el.createDiv({ cls: "tl-tab-page" });
    if (this.talk === undefined) { const rec = this.th.tabs.record(this.key); if (rec) this.away(page, rec.note); else this.empty(page); this.drawRow(); return; }
    const talk = this.last = this.talk;
    this.box = boxFor(this.shellView(), talk, this.th.host, this.th.pet(), "tab");
    page.appendChild(this.box.dom);
    const floating = this.floating = this.th.tabs.floating(talk);
    this.box.dom.dataset.putWord = this.th.tabs.putWord(talk);
    tabFoot(this.box.dom, talk, this.th, floating, this.app);
    if (this.th.tabs.isTemp(talk)) this.box.dom.querySelector(".tl-talk-ask")?.prepend(createDiv({ cls: "tl-tab-info", text: T("临时讨论 · 关闭后不保存", "Temporary · not kept when closed") }));
    this.drawRow();
    // The line you were typing in the box or the panel is here, with the caret where it was
    // (never taken from the note you are writing in)
    if (focus) window.setTimeout(() => { if (this.box && !caretBack(this.box.dom, talk) && !platform.touch) this.box.dom.querySelector<HTMLElement>(".tl-talk-input")?.focus({ preventScroll: true }); }, 0);
  }

  /** A kept discussion whose note is not open (Obsidian was started again): it goes on here once that is open. Never an empty page to ask in: that would be another discussion. */
  private away(page: HTMLElement, note: string) {
    const box = page.createDiv({ cls: "tl-tab-empty tl-tab-away" });
    box.createEl("p", { cls: "tl-tab-hint", text: T(`这个讨论在「${nameOf(note)}」里。打开那篇笔记，就能在这里接着看、接着问。`, `This discussion is in “${nameOf(note)}”. Open that note to read it and go on here.`) });
    box.createEl("button", { cls: "mod-cta", text: T("打开笔记", "Open the note") }).addEventListener("click", () => this.th.acts.openNote(note));
  }

  /** 新的讨论 / 临时讨论 with nothing asked yet. */
  private empty(page: HTMLElement) {
    const box = page.createDiv({ cls: "tl-tab-empty" });
    box.createEl("h2", { text: T("想聊些什么？", "What would you like to talk about?") });
    box.createEl("p", { cls: "tl-tab-hint", text: this.fresh === "temp" ? T("关闭后不保存。可以在 ⋯ 里改为保留。", "Not kept when closed. Keep it from ⋯ if you want to.")
      : T("讨论会保存在「最近的讨论」里。需要时，可以关联笔记或保存为笔记。", "It is kept in “Recent discussions”. Link it to a note or save it as a note when you want.") });
    const ask = page.createDiv({ cls: "tl-tab-compose" });
    const input = ask.createEl("textarea", { cls: "tl-talk-input", attr: { rows: "2", placeholder: T("写下你的问题…", "Write your question…") } });
    const send = ask.createEl("button", { cls: "tl-talk-send has-text", text: T("发送 ↑", "Send ↑") });
    const go = () => {
      const text = input.value.trim();
      if (!text) return;
      const tabs = this.th.tabs, talk = tabs.fresh(this.fresh === "temp");
      const went = this.th.host.followUp(this.shellView(), talk, text);
      if (went !== "sent" && went !== "queued") { tabs.closed(talk); ask.querySelector(".tl-tab-say")?.remove(); ask.createDiv({ cls: "tl-tab-say", text: went === "off" ? T("现在不能用 AI：没有发出", "AI cannot be used right now: not sent") : T("没有发出", "Not sent") }); return; }
      this.talk = talk;
      this.key = undefined; // (one that is not kept any more)
      this.title = text;
      this.updateTitle();
      this.draw();
      this.th.changed(talk);
    };
    input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !platform.touch) { e.preventDefault(); go(); } });
    send.addEventListener("click", go);
    window.setTimeout(() => input.focus(), 0);
  }

  /** The row under the title: where it is from, the notes it reads, ⋯. Drawn again only when it would look different. */
  private drawRow() {
    const row = this.contentEl.querySelector<HTMLElement>(".tl-tab-row");
    if (!row) return;
    const tabs = this.th.tabs, talk = this.talk, rec = tabs.record(this.key), title = rec?.title || rec?.rounds[0]?.request || (talk !== undefined ? tabs.t.talks.get(talk)?.rounds[0]?.request ?? tabs.t.desk.liveOf(talk)?.asking : "") || this.title;
    if (title && title !== this.title) { this.title = title; this.updateTitle(); }
    const w = tabs.whereOf(talk, this.key), paths = rec?.paths ?? (w.note ? [w.note] : []);
    const key = [talk, w.kind, w.where, w.note, paths.join("|"), tabs.isTemp(talk ?? NaN), this.fresh].join("/");
    if (key === this.rowKey) return;
    this.rowKey = key;
    tabRow(row, { talk, key: this.key, where: w, paths, temp: talk !== undefined && tabs.isTemp(talk), fresh: talk === undefined, title: this.title }, { ...this.th.acts, rename: () => this.rename() }, this);
  }

  private updateTitle() {
    const leaf = this.leaf as unknown as { updateHeader?: () => void };
    leaf.updateHeader?.();
    (this as unknown as { titleEl?: HTMLElement }).titleEl?.setText(this.getDisplayText());
  }

  /** 重命名: the name shows on the tab and in the lists (empty = the first question again). */
  rename() {
    if (!this.key) return;
    const row = this.contentEl.querySelector<HTMLElement>(".tl-tab-row");
    if (!row) return;
    const input = row.createEl("input", { cls: "tl-tab-rename", attr: { type: "text", value: this.title } });
    input.value = this.title;
    input.focus(); input.select();
    const done = (keep: boolean) => {
      if (!input.isConnected) return;
      if (keep && this.key) { this.th.tabs.rename(this.key, input.value); this.title = ""; }
      input.remove(); this.rowKey = ""; this.drawRow();
    };
    input.addEventListener("keydown", e => { if (e.isComposing) return; if (e.key === "Enter") { e.preventDefault(); done(true); } else if (e.key === "Escape") { e.preventDefault(); done(false); } });
    input.addEventListener("blur", () => done(true));
  }

  /** Obsidian's own menu of the tab (its ⋮ and a right click on the tab) gets the same items as ⋯. */
  onPaneMenu(menu: Menu, source: string) {
    super.onPaneMenu(menu, source);
    if (this.talk !== undefined && this.key) menu.addItem(i => i.setTitle(T("重命名…", "Rename…")).setIcon("pencil").onClick(() => this.rename()));
  }
}
