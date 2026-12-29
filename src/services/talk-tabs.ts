// What a discussion open in a tab of its own needs of the task service (stage 3 S7; the tab itself is ui/talk-tab.ts).
// The tab shows the very same discussion as its box in the note and its column in the panel: one record, one draft,
// one read state. What differs is where the note is:
//   at its place in an open note   follow-ups go with the note around that place, 插入正文 puts the answer there
//   its note is not open           the tab opens it in the background first (the place is found as on any opening)
//   no place in an open note       "floating": a new discussion with no note (新的讨论), or one whose place is gone
//                                  (原文位置已失效). It goes on with its rounds only; 插入 puts the answer at the
//                                  cursor of the note you were last in; 关联 links it there.
// Nothing here sends anything by itself.
import { hasSvg } from "../core/drawing";
import { isolateHistory } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import type { KeptTalk } from "../discuss/history";
import type { TalkBlockHost } from "../editor/talk-block";
import { type AiWrite, aiWrote } from "../editor/trace-mark";
import { draftOf } from "../editor/talk-draft";
import { reviewOver, thingFor } from "../editor/thing-over";
import { showChange } from "../editor/change-review";
import { sketchChange } from "../editor/drawing-review";
import { T } from "../i18n";
import { FREE_NOTE } from "../discuss/free-note";
import { forNote } from "../discuss/to-note";
import { moveKept, renameKept } from "./history-edit";
import { sentText } from "./follow-sent";
import type { Attached } from "../context/attached";
import { nextLooseId, picksBack, relinkAt } from "./task-revive";
import type { TaskService } from "./task-service";
import { mayPut } from "./gate-ways";
import type { MayPut } from "./task-talks";

export interface TabDeps {
  noteOf(view: EditorView): string;
  /** The editor you were in last (for 插入 and 关联 of a discussion with no place), or null. */
  lastEditor(): EditorView | null;
  say(text: string): void;
  copy(text: string): void;
  now?(): number;
  /** An open editor of this note, or null; and opening it, for 插入 of a discussion whose place was lost. */
  viewOf?(note: string): EditorView | null;
  showNote?(note: string): void;
  /** A small menu where you clicked: one of these, or none. */
  choose?(items: string[], pick: (i: number) => void): void;
}

/** A discussion that belongs to no note (新的讨论). */
export { isFree, nameOf } from "../discuss/free-note";
import { isFree, nameOf, noPlaceWords } from "../discuss/free-note";

export class TalkTabs {
  private may: MayPut;
  constructor(readonly t: TaskService, private d: TabDeps) { this.may = mayPut(t, (_v, talk) => (this.floating(talk) ? null : this.viewFor(talk))); }

  /** The editor that holds a discussion at its place now (null = none open, or it has no place). */
  viewFor(talk: number): EditorView | null { return this.t.places.viewOf(talk); }
  floating(talk: number): boolean { return this.t.follow.floats.has(talk); }
  /** The exact text the next question would send (发送预览). */
  promptFor(talk: number, draft: string, quote?: string, files?: Attached[]): string { return sentText(this.t.follow, this.viewFor(talk), talk, draft, quote, files); }
  /** A discussion's own title ("" = its first question again). */
  rename(key: string, title: string) { renameKept(this.t.history, key, title); }
  record(key: string | undefined): KeptTalk | undefined { return key ? this.t.history.store.get(key) : undefined; }

  /**
   * A kept discussion as a talk of this session: the one open now, or (no place to go to) brought back floating.
   * undefined = it has a place in a note that is not open: open that note, and it comes back there.
   */
  live(key: string): number | undefined {
    const h = this.t.history, open = h.talkOf(key);
    if (open !== undefined) return open;
    const k = h.store.get(key);
    if (!k || (!isFree(k.note) && !k.lost && k.place)) return undefined;
    return this.float(k);
  }

  /** Brings a kept discussion back with no place (it stays lost, or free, until you link it). */
  float(k: KeptTalk): number {
    const t = this.t, id = t.history.wasTalk(k.key) ?? nextLooseId();
    t.talks.revive(id, k.note, id, { rounds: k.rounds, seen: k.seen, pick: k.pick, deep: k.mode === "deep" });
    if (k.unread) t.talks.unread(id, true);
    t.follow.floats.add(id);
    t.history.float(id, k.key);
    picksBack(id, k);
    return id;
  }

  /** 新的讨论: a talk with no note and nothing yet (kept once its first answer is back; temp = never kept). */
  fresh(temp: boolean): number {
    const id = nextLooseId(), t = this.t, now = this.d.now?.() ?? Date.now();
    t.talks.revive(id, `${FREE_NOTE}${now.toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`, id, { rounds: [], seen: "", deep: true });
    t.follow.floats.add(id);
    if (temp) t.history.temp.add(id);
    return id;
  }
  isTemp(talk: number): boolean { return this.t.history.temp.has(talk); }
  /** 保留这个讨论: a temporary discussion is kept from now on. */
  keep(talk: number) { if (this.t.history.temp.delete(talk)) this.t.history.changed(talk); }

  /**
   * The tab closed. Nothing ends: a question at work goes on and lands in the record. Only a temporary discussion
   * goes (its question at work stops), and a new one that never got an answer.
   */
  closed(talk: number) {
    const t = this.t, d = t.talks.get(talk);
    if (!this.isTemp(talk) && d?.rounds.length) return;
    if (!this.isTemp(talk) && t.desk.liveOf(talk)) return; // its first answer is on its way: it is kept when it comes
    const live = t.desk.liveOf(talk);
    if (live) t.board.remove(live.id);
    t.history.temp.delete(talk);
    t.follow.floats.delete(talk);
    t.talks.remove(talk);
  }

  /** The host of a box in a tab: the same as in the note, with the editor found at the moment it is needed. */
  host(base: TalkBlockHost): TalkBlockHost {
    return { ...base,
      followUp: (_v, talk, text, pics, quote, files) => this.t.follow.followUp(this.viewFor(talk), talk, text, pics, quote, files),
      retry: (_v, talk, id) => this.t.follow.retry(this.viewFor(talk), talk, id),
      insert: (_v, talk, index, text) => this.insert(base, talk, index, text) };
  }

  /**
   * 插入正文: at its place when it has one. One whose place was lost goes only into its own note, at your cursor there
   * (never into another note); a new discussion with no note goes into the note you were in last (else it is copied).
   * Text selected there is never replaced unasked: you choose 替换选中文字 or 在选区后插入 (user, 12-20).
   */
  insert(base: TalkBlockHost, talk: number, index?: number, text?: string): boolean {
    const at = this.viewFor(talk);
    if (at && !this.floating(talk)) return base.insert(at, talk, index, text);
    const rounds = this.t.talks.get(talk)?.rounds ?? [], r = rounds[index ?? this.t.talks.picked(talk)] ?? rounds[rounds.length - 1];
    const put = (r ? forNote(text || draftOf(talk, r.answer) || r.answer, r) : text ?? "").trim();
    if (!put) return false;
    const own = this.ownNote(talk);
    const view = own ? this.d.viewOf?.(own) ?? null : this.d.lastEditor();
    if (!view && own) {
      this.d.showNote?.(own);
      this.d.say(T(`原文位置已失效：已打开「${nameOf(own)}」。把光标放到要插入的地方，再点一次。`, `Its place was lost: “${nameOf(own)}” is open now. Put the cursor where it should go and click again.`));
      return false;
    }
    if (!view) { this.d.copy(put); this.d.say(T("没有打开的笔记：回答已复制", "No note is open: the answer was copied")); return true; }
    const w: AiWrite = { talk, kind: "insert", ...(r ? { round: rounds.indexOf(r) } : {}) };
    if (view.state.selection.main.empty) return this.putAt(view, put, "cursor", w, text);
    if (!this.d.choose) return this.putAt(view, put, "after", w, text);
    this.d.choose([T("替换选中文字", "Replace the selected text"), T("在选区后插入", "Put after the selection")], i => this.putAt(view, put, i === 0 ? "over" : "after", w, text));
    return false;
  }

  /** The note a lost discussion belongs to ("" for one with no note, or one that has its place). */
  private ownNote(talk: number): string {
    const note = this.t.talks.get(talk)?.note ?? "";
    return this.floating(talk) && note && !isFree(note) ? note : "";
  }

  /** Writes it (one undo) and says so; what went in is kept as AI 痕迹 like every other way in (T5). */
  private putAt(view: EditorView, put: string, how: "cursor" | "after" | "over", w: AiWrite, part?: string): boolean {
    const { talk, round } = w;
    if (talk !== undefined && round !== undefined && !this.may(view, talk, round, part, () => this.putAt(view, put, how, w, part))) return false; // a note it rests on was changed: you are asked
    const d = this.t.host.drawings, save = d && (() => d.save(put, this.d.noteOf(view), this.t.talks.get(w.talk ?? -1)?.rounds[w.round ?? 0]?.request ?? ""));
    if (how === "over" && talk !== undefined && round !== undefined && this.lookFirst(view, put, { talk, round }, save)) return true;
    if (save && hasSvg(put)) { void save().then(t => { if (t !== null) this.putAt(view, t, how, w, part); }); return true; }
    const sel = view.state.selection.main, name = nameOf(this.d.noteOf(view));
    if (how === "over") {
      const typed = talk === undefined ? "" : (this.t.talks.get(talk)?.rounds ?? []).map(r => r.request).join("\n");
      if (!this.t.numbers.pass({ old: view.state.sliceDoc(sel.from, sel.to), neu: put, asked: typed, r: talk === undefined || round === undefined ? undefined : this.t.talks.get(talk)?.rounds[round], text: part }, () => this.putAt(view, put, how, w, part), () => view.focus())) return false;
      view.dispatch({ changes: { from: sel.from, to: sel.to, insert: put }, selection: { anchor: sel.from + put.length }, userEvent: "input.lantern", scrollIntoView: true,
        annotations: [isolateHistory.of("full"), aiWrote.of({ ...w, kind: "rewrite", before: view.state.sliceDoc(sel.from, sel.to), parts: [[sel.from, sel.from + put.length]] })] });
      this.d.say(T(`已替换「${name}」里选中的文字`, `Replaced the selected text in “${name}”`));
      return true;
    }
    const line = view.state.doc.lineAt(how === "after" ? sel.to : sel.head), lead = line.text.trim() ? "\n" : "";
    const from = line.text.trim() ? line.to : sel.head;
    const at = from + lead.length;
    view.dispatch({ changes: { from, insert: lead + put }, selection: { anchor: at + put.length }, userEvent: "input.lantern", scrollIntoView: true,
      annotations: [isolateHistory.of("full"), aiWrote.of({ ...w, parts: [[at, at + put.length]] })] });
    this.d.say(T(`已插入到「${name}」`, `Put into “${name}”`));
    return true;
  }

  /** A table or a drawing over the one you selected in the note: what changes is shown over it first, as everywhere (editor/thing-over.ts). */
  private lookFirst(view: EditorView, put: string, owner: { talk: number; round: number }, save?: () => Promise<string | null>): boolean {
    const { from, to } = view.state.selection.main, thing = thingFor(view.state, from, to, put);
    if (thing) return reviewOver(view, thing, put, { owner });
    if (!save || !hasSvg(put)) return false;
    showChange(view, sketchChange(from, view.state.sliceDoc(from, to), put, { owner }, save));
    return true;
  }

  /** The words on its 插入 button: where it goes, named. */
  putWord(talk: number): string {
    if (!this.floating(talk)) return T("插入正文", "Put into note");
    const own = this.ownNote(talk), view = own ? null : this.d.lastEditor(), note = own || (view ? this.d.noteOf(view) : "");
    if (!note) return T("复制回答", "Copy the answer");
    const n = nameOf(note), short = Array.from(n).length > 12 ? Array.from(n).slice(0, 11).join("") + "…" : n;
    return T(`插入到「${short}」`, `Put into “${short}”`);
  }

  /**
   * 关联到笔记: a discussion with no place is linked where you are in the note you were in last. A new one with no
   * note moves to that note. The talk number changes (the tab follows by its kept name): returns the new one.
   */
  link(talk: number, on?: { from: number; to: number }): number | "busy" | "nowhere" | "no" {
    // (when it cannot be linked after all it floats on under a new number too: the tab follows by the kept name)
    const t = this.t, h = t.history, key = h.keyOf(talk), view = this.d.lastEditor(), note = view ? this.d.noteOf(view) : "";
    if (!key || !this.floating(talk)) return "no";
    if (!view || !note) return "nowhere";
    if (t.desk.liveOf(talk)) return "busy";
    const rec = h.store.get(key);
    if (!rec) return "no";
    t.follow.floats.delete(talk);
    h.lose(talk);
    t.talks.remove(talk);
    const moved = rec.note === note || moveKept(h, key, note, t.host.settings().aiOffPaths);
    const r = moved ? relinkAt(view, { history: h, board: () => t.board, talks: t.talks, noteOf: v => this.d.noteOf(v), placed: (id, from) => t.places.placed(id, from) }, key, on) : "no";
    // Not linked after all (nothing to put it on, or it may not go into that note): it floats on as it was
    const now = r === "ok" ? h.talkOf(key) : undefined, next = now ?? this.float(h.store.get(key) ?? rec);
    this.carry(talk, next);
    return now === undefined ? (r === "empty" ? "nowhere" : "no") : next;
  }

  /** What you were typing goes along when a discussion becomes another talk number. */
  carry(from: number, to: number) { this.t.follow.carry(from, to); }

  /** Where a discussion is, in a few words (for the row under the tab's title). */
  whereOf(talk: number | undefined, key: string | undefined): { note: string; where: string; kind: "here" | "closed" | "lost" | "free" } {
    const rec = this.record(key), note = talk !== undefined ? this.t.talks.get(talk)?.note ?? rec?.note ?? "" : rec?.note ?? "";
    if (isFree(note)) return { note: "", where: "", kind: "free" };
    if (talk !== undefined && this.floating(talk)) return { note, where: noPlaceWords(rec ?? { place: {} }), kind: "lost" };
    if (talk !== undefined && this.viewFor(talk)) return { note, where: "", kind: "here" };
    return rec?.lost ? { note, where: noPlaceWords(rec), kind: "lost" } : { note, where: "", kind: "closed" };
  }
}

