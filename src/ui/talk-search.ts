// 讨论搜索 (spec v0.9 T6 「浮层：找东西」): Alt+/ with nothing selected. Obsidian's own quick-switcher popup
// (SuggestModal): its look, ↑↓, Enter, Esc. Groups, in this order: near the cursor → new answers (green) and failed
// ones (orange) → at work (purple) → earlier ones (folded until you open them or type). Typing searches what was asked
// and what came back; each result is three lines: note · section, the question, 「…the words found…」.
//   Enter       open it in place            Ctrl+Enter  并排查看 (into the panel)     Shift+Enter  open it in a tab
//   Tab         本篇 ↔ 全部
// The list is ordered once when it opens (and when you type): a discussion finishing meanwhile never makes it jump.
// All local: nothing is sent.
import { type App, Platform, SuggestModal } from "obsidian";
import { EditorView } from "@codemirror/view";
import type { KeptTalk } from "../discuss/history";
import { lampDot, type LampKind } from "../editor/lamps";
import { pinTalk } from "../editor/panel-pin";
import { openInTab } from "../editor/talk-tab-reg";
import { foldTalk, openTalk } from "../editor/talk-ui";
import { T } from "../i18n";
import { placeWords } from "../editor/panel-dom";
import { FREE_NOTE, noPlaceWords } from "../discuss/free-note";
import type { lampsIn } from "../services/task-hosts";
import type { TaskService } from "../services/task-service";
import { backButton } from "./back-button";
import { ago, jumpTo, openKeptTalk } from "./recent-talks";

type Group = "near" | "new" | "work" | "past" | "found" | "more";
interface Hit { group: Group; first?: boolean; key?: string; talk?: number; note: string; where: string; request: string; snippet?: [string, string, string]; kind: LampKind | "lost"; when: number; more?: number }

const NEAR_LINES = 6;
const GROUP = (): Record<Group, string> => ({ near: T("光标附近", "Near the cursor"), new: T("新回答和没写成的", "New answers and failed ones"), work: T("正在想", "At work"), past: T("以前的", "Earlier"), found: T("找到的", "Found"), more: "" });
const nameOf = (note: string) => (note.startsWith(FREE_NOTE) ? T("没有关联笔记", "no note") : (note.split("/").pop() ?? note).replace(/\.md$/i, ""));

/** Where the words are found in a discussion, cut to about 60 characters around the first one ("" = not all found). */
export function snippetOf(text: string, words: readonly string[]): [string, string, string] | null {
  const low = text.toLowerCase();
  if (!words.every(w => low.includes(w))) return null;
  const at = low.indexOf(words[0]), w = words[0].length, from = Math.max(0, at - 24), to = Math.min(text.length, at + w + 36);
  const one = (s: string) => s.replace(/\s+/g, " ");
  return [(from > 0 ? "…" : "") + one(text.slice(from, at)), text.slice(at, at + w), one(text.slice(at + w, to)) + (to < text.length ? "…" : "")];
}

export class TalkSearchModal extends SuggestModal<Hit> {
  private all = false;
  private openPast = false;
  /** The list as it was put in order (per scope and words): a discussion finishing meanwhile does not move it. */
  private cache = new Map<string, Hit[]>();
  /** lamps = services/task-hosts.ts lampsIn (handed in: this window layer does not reach into the services). */
  constructor(app: App, private tasks: TaskService, private view: EditorView | null, private note: string, private lamps: typeof lampsIn, private back?: () => void) {
    super(app);
    this.setPlaceholder(T("搜索讨论：问了什么、回答里的字 · Tab 切换 本篇 / 全部", "Search discussions: what was asked, words in answers · Tab: this note / all"));
    this.emptyStateText = T("没有找到。Tab 换成「全部」再找找。", "Nothing found. Tab to search all notes.");
    this.setInstructions([
      { command: "↵", purpose: T("在原处打开", "open in place") },
      { command: Platform.isMacOS ? "⌘↵" : "Ctrl+↵", purpose: T("并排查看", "side by side") },
      { command: "⇧↵", purpose: T("在标签页打开", "open in a tab") },
      { command: "Tab", purpose: T("本篇 / 全部", "this note / all") },
    ]);
    this.scope.register([], "Tab", e => { e.preventDefault(); this.all = !this.all; this.cache.clear(); this.refresh(); return false; });
    this.scope.register(["Mod"], "Enter", e => { e.preventDefault(); this.act("side"); return false; });
    this.scope.register(["Shift"], "Enter", e => { e.preventDefault(); this.act("tab"); return false; });
  }
  /** Each row drawn, for the status dots: they follow the discussion while the list is open (the order never moves). */
  private rows = new Map<HTMLElement, Hit>();
  private ticker = 0;
  onOpen() {
    const back = this.back, box = this.inputEl.parentElement;
    if (back && box) { box.addClass("tl-search-from"); backButton(box, () => { this.close(); back(); }); }
    void super.onOpen(); this.tasks.host.historyIo?.opened?.(); this.refresh();
    this.ticker = window.setInterval(() => this.redot(), 1000);
  }
  onClose() { window.clearInterval(this.ticker); this.rows.clear(); super.onClose(); }
  private redot() {
    const state = this.view?.state;
    if (!state) return;
    const now = new Map(this.lamps(this.tasks, state).map(l => [l.talk, l.kind] as const));
    for (const [el, x] of this.rows) {
      if (!el.isConnected) { this.rows.delete(el); continue; }
      const k = x.talk !== undefined ? now.get(x.talk) : undefined;
      if (!k || k === x.kind) continue;
      x.kind = k;
      el.querySelector(".tl-search-top")?.firstElementChild?.replaceWith(lampDot(k));
    }
  }
  private refresh() {
    this.titleScope();
    this.inputEl.dispatchEvent(new Event("input"));
  }
  private titleScope() {
    this.inputEl.setAttribute("aria-label", this.all ? T("全部笔记", "All notes") : T("本篇", "This note"));
    this.modalEl.toggleClass("tl-search-all", this.all);
    let tag = this.modalEl.querySelector<HTMLElement>(".tl-search-scope");
    if (!tag) { tag = createDiv({ cls: "tl-search-scope" }); this.modalEl.appendChild(tag); this.modalEl.addClass("tl-search-modal"); }
    tag.setText(this.all ? T("全部", "All") : T("本篇", "This note"));
  }

  /** What there is to find: this note's discussions (with where they stand now), or every kept one. */
  private base(): Hit[] {
    const out: Hit[] = [], seen = new Set<string>(), h = this.tasks.history, state = this.view?.state;
    if (state && this.note) for (const l of this.lamps(this.tasks, state)) {
      const key = h.keyOf(l.talk), rec = key ? h.store.get(key) : undefined;
      if (key) seen.add(key);
      out.push({ group: "past", ...(key ? { key } : {}), talk: l.talk, note: this.note, where: placeWords(state, l.to), request: l.request || rec?.rounds[0]?.request || "", kind: l.kind, when: rec?.usedAt ?? Date.now() });
    }
    for (const k of this.all ? h.store.list() : this.note ? h.store.inNote(this.note) : []) {
      if (seen.has(k.key)) continue;
      out.push({ group: "past", key: k.key, note: k.note, where: k.lost ? noPlaceWords(k) : ago(k.usedAt), request: k.title || k.rounds[0]?.request || k.source, kind: k.lost ? "lost" : "read", when: k.usedAt });
    }
    return out;
  }

  getSuggestions(query: string): Hit[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean), id = `${this.all}|${this.openPast}|${words.join(" ")}`;
    const had = this.cache.get(id);
    if (had) return had;
    let list = this.base();
    if (words.length) {
      const found: Hit[] = [];
      for (const x of list) {
        const rec: KeptTalk | undefined = x.key ? this.tasks.history.store.get(x.key) : undefined;
        const rounds = rec?.rounds.flatMap(r => [r.request, r.answer]) ?? this.answers(x.talk);
        const text = [...(rounds.includes(x.request) ? [] : [x.request]), ...rounds].join("\n");
        const s = snippetOf(text, words);
        if (s) found.push({ ...x, group: "found", snippet: s });
      }
      list = found.sort((a, b) => b.when - a.when);
    } else {
      const head = this.view ? this.view.state.doc.lineAt(this.view.state.selection.main.head).number : -1;
      const lineOf = (x: Hit) => (x.talk !== undefined && this.view && !this.all ? this.lineOfTalk(x.talk) : -1);
      for (const x of list) {
        const line = lineOf(x);
        x.group = line >= 0 && Math.abs(line - head) <= NEAR_LINES ? "near" : x.kind === "fresh" || x.kind === "fail" ? "new" : x.kind === "think" ? "work" : "past";
      }
      const order: Group[] = ["near", "new", "work", "past"];
      list.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || b.when - a.when);
      const past = list.filter(x => x.group === "past");
      // earlier ones are folded: one line says how many, choosing it opens them
      if (!this.openPast && past.length && past.length < list.length) list = [...list.filter(x => x.group !== "past"), { group: "more", note: "", where: "", request: "", kind: "read", when: 0, more: past.length }];
    }
    list.forEach((x, i) => { x.first = i === 0 || list[i - 1].group !== x.group; });
    this.cache.set(id, list);
    return list;
  }
  private answers(talk?: number): string[] { return talk === undefined ? [] : this.tasks.talks.get(talk)?.rounds.flatMap(r => [r.request, r.answer]) ?? []; }
  private lineOfTalk(talk: number): number {
    const l = this.view ? this.lamps(this.tasks, this.view.state).find(x => x.talk === talk) : undefined;
    return l && this.view ? this.view.state.doc.lineAt(Math.min(l.to, this.view.state.doc.length)).number : -1;
  }

  renderSuggestion(x: Hit, el: HTMLElement) {
    el.addClass("tl-search-hit");
    if (x.first && x.group !== "more" && x.group !== "found") el.createDiv({ cls: "tl-search-group", text: GROUP()[x.group] });
    if (x.group === "more") { el.createDiv({ cls: "tl-search-more", text: T(`以前的讨论（${x.more}）▸`, `Earlier discussions (${x.more}) ▸`) }); return; }
    const top = el.createDiv({ cls: "tl-search-top" });
    top.appendChild(lampDot(x.kind));
    if (x.talk !== undefined) this.rows.set(el, x);
    top.createSpan({ cls: "tl-search-where", text: `${nameOf(x.note)} · ${x.where}` });
    el.createDiv({ cls: "tl-search-q", text: x.request || T("（没写问题）", "(no question)") });
    if (x.snippet) {
      const s = el.createDiv({ cls: "tl-search-snip" });
      s.appendText("「" + x.snippet[0]); s.createEl("mark", { text: x.snippet[1] }); s.appendText(x.snippet[2] + "」");
    }
  }

  onChooseSuggestion(x: Hit) {
    if (x.group === "more") { this.openPast = true; window.setTimeout(() => { this.open(); this.refresh(); }, 0); return; }
    this.go(x, "place");
  }
  private act(how: "side" | "tab") {
    const chosen = this.modalEl.querySelector(".suggestion-item.is-selected"), items = Array.from(this.modalEl.querySelectorAll(".suggestion-item"));
    const list = this.cache.get(`${this.all}|${this.openPast}|${this.inputEl.value.toLowerCase().split(/\s+/).filter(Boolean).join(" ")}`) ?? [];
    const x = list[chosen ? items.indexOf(chosen) : 0];
    if (!x || x.group === "more") return;
    this.close();
    this.go(x, how);
  }
  /** Open it: in place (its box opens), into the panel (并排查看), or in a tab. */
  private go(x: Hit, how: "place" | "side" | "tab") {
    const v = this.view, live = x.talk !== undefined && v && x.note === this.note ? x.talk : undefined;
    if (how === "tab") { if (live !== undefined) openInTab(live); else if (x.key) openKeptTalk(x.key); return; }
    if (live !== undefined && v) {
      const l = this.lamps(this.tasks, v.state).find(y => y.talk === live);
      v.dispatch({ ...(l && how === "place" ? { selection: { anchor: l.to } } : {}), effects: how === "side" ? [pinTalk.of(live), foldTalk.of(live)] : [openTalk.of(live), ...(l ? [EditorView.scrollIntoView(l.to, { y: "center" })] : [])] });
      v.focus();
      return;
    }
    const rec = x.key ? this.tasks.history.store.get(x.key) : undefined;
    if (!rec) return;
    if (rec.note.startsWith(FREE_NOTE) || rec.lost || !rec.place) { openKeptTalk(rec.key); return; }
    void jumpTo(this.app, this.tasks, rec).then(at => { if (at && how === "side") at.view.dispatch({ effects: [pinTalk.of(at.talk), foldTalk.of(at.talk)] }); });
  }
}
