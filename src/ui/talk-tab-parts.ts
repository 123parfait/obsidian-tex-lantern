// The row under a discussion tab's title and the line under its follow-up box (stage 3 S7, ui/talk-tab.ts).
// Each thing is said once (user 12-20): the row says where the discussion is from and which notes it reads; the line
// under the box says what goes with the next question (how much of the note, how hard AI thinks, what is sent).
import { type App, Menu } from "obsidian";
import { T } from "../i18n";
import { platform } from "../platform";
import { type RangePick, rangeWord, readWords, scopeChoices } from "../context/read-range";
import type { RefScope } from "../context/scope";
import { isFree, nameOf } from "../discuss/free-note";
import { refMenu, thinkItems, thinkWord } from "../editor/ask-ctl";
import { askRemove, canRemove, removeWord } from "../editor/talk-remove";
import type { ThinkPick } from "../tasks/types";
import { SentModal } from "./sent-modal";
import type { TabHost } from "./talk-tab";

/** What the row and the menus can do (the plugin side, ui/talk-tab-open.ts). */
export interface RowActs {
  /** ↗: to its place in the note (opened when it is not), the text there lit for a moment. */
  jump(talk: number): void;
  /** 关联: a discussion with no place goes where the cursor is in the note you were in last. */
  link(talk: number): void;
  /** Words for its place ("公式下方"), "" when its note is not open. */
  placeOf(talk: number): string;
  /** The note you were in last ("" = none), for the words of 关联. */
  lastNote(): string;
  openNote(path: string): void;
  saveNote(talk: number): void;
  keep(talk: number): void;
  /** 在原处展开: the tab closes and its box opens at its place. */
  inline(talk: number): void;
  recent(): void;
  newTalk(temp: boolean): void;
  rename(): void;
  aiName(): string;
}

export interface RowInfo {
  talk: number | undefined;
  key: string | undefined;
  where: { note: string; where: string; kind: "here" | "closed" | "lost" | "free" };
  paths: readonly string[];
  temp: boolean;
  fresh: boolean;
  title: string;
}

const button = (el: HTMLElement, cls: string, text: string, run: (e: MouseEvent) => void, label?: string) => {
  const b = el.createEl("button", { cls, text, attr: label ? { "aria-label": label } : {} });
  b.addEventListener("click", run);
  return b;
};

export function tabRow(row: HTMLElement, i: RowInfo, a: RowActs, view: { contentEl: HTMLElement }) {
  row.empty();
  const talk = i.talk;
  if (talk !== undefined) {
    if (i.where.kind === "free") button(row, "tl-tab-source is-link", T("关联笔记…", "Link to a note…"), () => a.link(talk), linkWords(a));
    else if (i.where.kind === "lost") button(row, "tl-tab-source is-lost", i.where.where.replace(/^[a-z]/, c => c.toUpperCase()) + T(" · 重新关联", " · link again"), () => a.link(talk), linkWords(a));
    else {
      const b = button(row, "tl-tab-source", "↗ " + nameOf(i.where.note), () => a.jump(talk), T("回到原文", "Back to its place"));
      const place = a.placeOf(talk);
      if (place) b.createSpan({ cls: "tl-tab-place", text: " · " + place });
    }
  }
  row.createSpan({ cls: "tl-tab-push" });
  const refs = i.paths.filter(p => !isFree(p));
  button(row, "tl-tab-refs", T(`参考 ${refs.length} ▾`, `Sources ${refs.length} ▾`), e => {
    const m = new Menu();
    if (!refs.length) m.addItem(x => x.setTitle(T("还没有参考材料", "No sources yet")).setDisabled(true));
    for (const p of refs) m.addItem(x => x.setTitle(nameOf(p) + (p === i.where.note ? T(" · 原文", " · its note") : "")).setIcon("file-text").onClick(() => a.openNote(p)));
    m.addSeparator();
    m.addItem(x => x.setTitle(T("＋ 相关笔记（本机查找）…", "+ Related notes (found here)…")).onClick(() => view.contentEl.querySelector<HTMLElement>(".tl-talk-clip")?.dispatchEvent(new Event("tl-related"))));
    m.addItem(x => x.setTitle(T("＋ 添加参考材料", "+ Add a source")).onClick(() => view.contentEl.querySelector<HTMLElement>(".tl-talk-clip")?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))));
    m.showAtMouseEvent(e);
  }, T("这段讨论读过的笔记", "The notes this discussion reads"));
  // Always there (also on a phone, where nothing shows on hover)
  button(row, "tl-tab-more", "⋯", e => moreMenu(i, a).showAtMouseEvent(e), T("更多操作", "More"));
}

const linkWords = (a: RowActs) => (a.lastNote() ? T(`放到「${nameOf(a.lastNote())}」光标处`, `Put at the cursor in “${nameOf(a.lastNote())}”`) : T("先在一篇笔记里放好光标", "Put the cursor in a note first"));

function moreMenu(i: RowInfo, a: RowActs): Menu {
  const m = new Menu(), talk = i.talk;
  if (talk !== undefined) {
    if (i.temp) m.addItem(x => x.setTitle(T("保留这个讨论", "Keep this discussion")).setIcon("bookmark").onClick(() => a.keep(talk)));
    if (i.key) m.addItem(x => x.setTitle(T("重命名…", "Rename…")).setIcon("pencil").onClick(() => a.rename()));
    m.addItem(x => x.setTitle(T("保存为笔记", "Save as a note")).setIcon("file-plus").onClick(() => a.saveNote(talk)));
    if (i.where.kind === "free" || i.where.kind === "lost") m.addItem(x => x.setTitle(T("关联到笔记 · ", "Link to a note · ") + linkWords(a)).setIcon("link").setDisabled(!a.lastNote() || !i.key).onClick(() => a.link(talk)));
    if (i.where.kind === "here") m.addItem(x => x.setTitle(T("在原处展开", "Open at its place")).setIcon("corner-down-left").onClick(() => a.inline(talk)));
    m.addSeparator();
  }
  m.addItem(x => x.setTitle(T("最近的讨论", "Recent discussions")).setIcon("history").onClick(() => a.recent()));
  m.addItem(x => x.setTitle(T("新的讨论", "New discussion")).setIcon("plus").onClick(() => a.newTalk(false)));
  m.addItem(x => x.setTitle(T("新的临时讨论", "New temporary discussion")).setIcon("plus-circle").onClick(() => a.newTalk(true)));
  if (talk !== undefined && canRemove()) { m.addSeparator(); m.addItem(x => x.setTitle(removeWord()).setIcon("trash-2").setWarning(true).onClick(() => askRemove({ talk }))); }
  return m;
}

/** Under the follow-up box: 参考范围 ▾ (not for one with no place) · 思考 · 查看发送内容; the send button says so. */
export function tabFoot(dom: HTMLElement, talk: number, th: TabHost, floating: boolean, app: App) {
  const ask = dom.querySelector<HTMLElement>(".tl-talk-ask"), line = ask?.querySelector(".tl-talk-line");
  if (!ask || !line || ask.querySelector(".tl-tab-foot")) return;
  dom.querySelector(".tl-talk-send")?.setText(T("发送 ↑", "Send ↑"));
  const foot = createDiv({ cls: "tl-tab-foot" });
  line.after(foot);
  const f = th.tabs.t.follow, set = (next: { ref?: RefScope; think?: ThinkPick }) => { f.setHow(talk, next); draw(); };
  const first = th.tabs.t.needs.ask, asks = () => first?.on() ?? true;
  const range: RangePick = { choices: () => scopeChoices(th.tabs.t.needs.facts?.(th.tabs.t.talks.get(talk)?.note ?? ""), asks()), ...(first ? { ask: first } : {}), current: () => f.rangeOf(talk), pick: ref => set({ ref }) };
  const draw = () => {
    foot.empty();
    if (!floating) button(foot, "tl-tab-chip", readWords(range.current(), 0, asks()) + " ▾", e => {
      const m = new Menu();
      refMenu(m, range, draw);
      m.showAtMouseEvent(e);
    }, T("下一次追问读哪里", "Where the next question reads"));
    // T2: 思考 opens a menu to choose from (a click no longer switches it on the spot)
    button(foot, "tl-tab-chip", T("思考：", "Think: ") + thinkWord(f.thinkIn(talk)) + " ▾", e => {
      const m = new Menu();
      thinkItems(m, f.thinkIn(talk), t => set({ think: t }));
      m.showAtMouseEvent(e);
    }, T("AI 想多深", "How hard AI thinks"));
    button(foot, "tl-tab-chip", T("发送预览", "Preview"), () => {
      const q = f.quotes.get(talk), files = f.files.get(talk), draft = f.drafts.get(talk) ?? "";
      const prompt = th.tabs.promptFor(talk, draft, q?.length ? q.join("\n\n") : undefined, files);
      const ref = floating ? T("只有这条讨论", "Only this discussion") : rangeWord(range.current(), asks());
      new SentModal(app, { prompt, ai: th.acts.aiName(), question: draft.trim(), ...(ref ? { ref } : {}) }, () => dom.querySelector<HTMLElement>(".tl-talk-input")?.focus()).open();
    });
    if (platform.touch) foot.addClass("is-touch");
  };
  draw();
}
