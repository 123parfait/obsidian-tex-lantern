// The discussion box under a request (or under an answer you took): its rounds, how far the request is, and a box to
// go on asking in. It is drawn over the note, never written into it, and is gone when Obsidian closes.
//   ";;;" (deep): open while AI thinks and while the answer waits, unless you folded it
//   ";;"  (quick): stays small; a folded line once it has more than one round
//   an answer you took: a folded line "↳ discussion · N rounds ▸" while the cursor is in it or right below it
// Folded by you, it never opens by itself and never takes the cursor; only its line says how far it is.
// No box around it: a thin line on the left, ✦ and how far it is, ‹ 2/3 › to see another round, one fold mark. The
// line to ask in is editor/talk-ask.ts (Enter asks, Shift+Enter new line, Esc back to the note, Alt+[ / Alt+] another
// round, Tab on an empty line puts the answer shown into the note; pictures can be pasted or dropped there).
import { StateEffect, StateField } from "@codemirror/state";
import type { EditorState, Extension } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { T } from "../i18n";
import type { TalkView } from "../services/task-talks";
import type { AskImage } from "../ai/provider";
import { actions, askLine, askState, queuedRow } from "./talk-ask";
import { talkAnchors } from "./talk-anchors";
import { taskMarks, taskRev } from "./task-marks";
import { canRenderPreview, renderPreviewInto } from "./widget";

/** You opened a discussion box (click), or folded it (it never opens by itself again). */
export const openTalk = StateEffect.define<number>();
export const foldTalk = StateEffect.define<number>();
/** Its answer was taken: the box folds (and may open by itself again for a later request of it). */
export const settleTalk = StateEffect.define<number>();

export interface TalkUi { open: readonly number[]; folded: readonly number[] }
export const talkUi = StateField.define<TalkUi>({
  create: () => ({ open: [], folded: [] }),
  update(v, tr) {
    for (const e of tr.effects) {
      const id = e.value as number;
      if (e.is(openTalk)) v = { open: [...v.open.filter(x => x !== id), id], folded: v.folded.filter(x => x !== id) };
      else if (e.is(foldTalk)) v = { open: v.open.filter(x => x !== id), folded: [...v.folded.filter(x => x !== id), id] };
      else if (e.is(settleTalk)) v = { open: v.open.filter(x => x !== id), folded: v.folded.filter(x => x !== id) };
    }
    return v;
  },
});

/** What the boxes need of the task service. */
export interface TalkBlockHost {
  /** The discussion of a task on the board. */
  talkOf(task: number): number | undefined;
  view(talk: number): TalkView;
  /** Enter in the box: go on asking (with pictures pasted or dropped into it). */
  followUp(view: EditorView, talk: number, text: string, pics?: AskImage[]): boolean;
  /** A picture pasted or dropped into the box, ready to send (null = not one that can go). */
  readPicture(file: Blob, name: string): Promise<AskImage | null>;
  /** A follow-up typed while a round was at work: it waits for that answer (undefined = none). */
  queued(talk: number): string | undefined;
  /** The follow-up typed ahead is not asked after all. */
  unqueue(talk: number): void;
  /** Stop: the round at work stops (the answer before it stays). */
  stop(talk: number): void;
  /** Tab in an empty box, or the button: the answer shown goes into the note. */
  insert(view: EditorView, talk: number): boolean;
  /** Alt+[ / Alt+]: another round. */
  step(talk: number, dir: number): boolean;
  /** What you typed in a box and did not send yet (kept when you leave it). */
  drafts: Map<number, string>;
}

/** One box: where it goes, open or a folded line. */
export interface BlockSpec { talk: number; at: number; open: boolean }

/** Which boxes this editor shows now. */
export function talkBlocks(state: EditorState, host: Pick<TalkBlockHost, "talkOf" | "view">): BlockSpec[] {
  const marks = state.field(taskMarks, false) ?? [], anchors = state.field(talkAnchors, false) ?? [];
  if (!marks.length && !anchors.length) return [];
  const ui = state.field(talkUi, false) ?? { open: [], folded: [] }, out: BlockSpec[] = [], done = new Set<number>();
  for (const m of marks) {
    const talk = host.talkOf(m.id);
    if (talk === undefined || done.has(talk)) continue;
    const v = host.view(talk), folded = ui.folded.includes(talk);
    const open = ui.open.includes(talk) || (v.live?.mode === "deep" && !folded);
    if (!open && !folded && v.rounds.length < 2) continue;
    done.add(talk);
    out.push({ talk, at: state.doc.lineAt(m.to).to, open });
  }
  const head = state.selection.main.head;
  for (const a of anchors) {
    if (done.has(a.talk)) continue;
    const end = state.doc.lineAt(a.to), below = end.number < state.doc.lines ? state.doc.line(end.number + 1).to : end.to;
    const open = ui.open.includes(a.talk);
    if (!open && (head < state.doc.lineAt(a.from).from || head > below)) continue; // only near the answer
    if (!host.view(a.talk).rounds.length) continue;
    done.add(a.talk);
    out.push({ talk: a.talk, at: end.to, open });
  }
  return out;
}

/** The short word for how far a discussion is: ⟳ working, ✓ answer waiting, ✕ failed ("" = nothing going on). */
export function talkStatus(v: TalkView, now = Date.now()): string {
  const l = v.live;
  if (!l) return "";
  if (l.state === "queued") return T("⟳ 排队中", "⟳ waiting");
  if (l.state === "running") return l.mode === "deep" ? T("⟳ 分析中", "⟳ thinking") + ` ${Math.max(0, Math.round((now - l.startedAt) / 1000))}s` : T("⟳ 生成中", "⟳ writing");
  if (l.state === "failed") return T("✕ 没写成", "✕ failed");
  return l.asked ? T("💬 AI 在问你", "💬 AI asks you") : T("✓ 好了", "✓ ready");
}

const roundsWord = (n: number) => T(`讨论 · ${n} 轮`, `Discussion · ${n} round${n === 1 ? "" : "s"}`);
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "…" : s);
/** What makes a box look different (anything else changes nothing on screen). */
const keyOf = (v: TalkView, open: boolean) => [open, v.rounds.length, v.rounds.findIndex(r => r.shown), v.live?.state ?? "", v.live?.partial.length ?? 0, v.live?.error ?? "", v.live?.asked ?? "", v.seen.length].join("|");
/** The head of a discussion at work: waiting, thinking (nothing written yet) or writing, and for how long. */
function workWord(l: NonNullable<TalkView["live"]>, now = Date.now()): string {
  if (l.state === "queued") return T("排队中，等前面的问完", "Waiting for the one before");
  const s = ` · ${Math.max(0, Math.round((now - l.startedAt) / 1000))}s`;
  if (l.partial) return T("正在写", "Writing") + s;
  return (l.mode === "deep" ? T("正在想…", "Thinking…") : T("正在写…", "Writing…")) + s;
}
const tap = (el: HTMLElement, run: () => void) => el.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); run(); });

class TalkBlock extends WidgetType {
  constructor(readonly spec: BlockSpec, readonly v: TalkView, readonly host: TalkBlockHost) { super(); }
  eq(o: TalkBlock) { return o.spec.talk === this.spec.talk && keyOf(o.v, o.spec.open) === keyOf(this.v, this.spec.open); }
  /** The same box with new rounds: drawn again in place, so the line you are typing in keeps your text and the cursor. */
  updateDOM(dom: HTMLElement, view: EditorView) {
    if (dom.dataset.talk !== String(this.spec.talk) || dom.hasClass("is-open") !== this.spec.open) return false;
    this.fill(dom, view);
    if (this.spec.open) askState(dom, this.v);
    return true;
  }
  get estimatedHeight() { return this.spec.open ? 120 : 24; }
  ignoreEvent() { return true; }

  toDOM(view: EditorView) {
    const dom = createDiv({ cls: "tl-talk" + (this.spec.open ? " is-open" : " is-line") });
    dom.dataset.talk = String(this.spec.talk);
    this.fill(dom, view);
    if (this.spec.open) { askLine(dom, view, this.spec.talk, this.host); askState(dom, this.v); }
    return dom;
  }

  /** The folded line: "↳ Discussion · 2 rounds ▸" and how far it is. */
  private lineHead(head: HTMLElement) {
    head.createSpan({ text: "↳ " + roundsWord(this.v.rounds.length) });
    const status = talkStatus(this.v);
    if (status) head.createSpan({ cls: "tl-talk-status is-" + (this.v.live?.state ?? ""), text: status });
    head.createSpan({ cls: "tl-talk-fold", text: "▸" });
  }

  /** The head of an open box: ✦ what it is doing, then ‹ 2/3 › or Stop, then one fold mark. */
  private openHead(head: HTMLElement) {
    const { talk } = this.spec, v = this.v, l = v.live, busy = l?.state === "running" || l?.state === "queued";
    head.createSpan({ cls: "tl-talk-mark" + (busy ? " is-busy" : ""), text: "✦" });
    // At work: one line says it all (the answer shows under it as soon as AI starts writing)
    if (busy && l) {
      const word = head.createSpan({ text: workWord(l) });
      // The seconds go on while nothing else changes (stops once this line is drawn again or gone)
      const tick = window.setInterval(() => { if (word.isConnected) word.setText(workWord(l)); else window.clearInterval(tick); }, 1000);
    }
    else if (l?.asked) head.createSpan({ cls: "tl-talk-status is-asked", text: T("AI 想先问你", "AI asks you first") });
    else {
      head.createSpan({ text: roundsWord(v.rounds.length) });
      const status = talkStatus(v);
      if (status) head.createSpan({ cls: "tl-talk-status is-" + (l?.state ?? ""), text: status });
    }
    const right = head.createSpan({ cls: "tl-talk-right" });
    if (busy) tap(right.createEl("button", { cls: "tl-talk-stop", text: T("停止", "Stop") }), () => this.host.stop(talk));
    else if (v.rounds.length > 1 && l) {
      const at = Math.max(0, v.rounds.findIndex(r => r.shown)), n = v.rounds.length;
      const pick = right.createSpan({ cls: "tl-talk-pick" });
      tap(pick.createSpan({ cls: "tl-talk-arrow", text: "‹", attr: { "aria-label": T("上一轮", "Round before") } }), () => this.host.step(talk, -1));
      pick.createSpan({ text: `${(at < 0 ? n - 1 : at) + 1}/${n}` });
      tap(pick.createSpan({ cls: "tl-talk-arrow", text: "›", attr: { "aria-label": T("下一轮", "Round after") } }), () => this.host.step(talk, 1));
    }
    right.createSpan({ cls: "tl-talk-fold", text: "⌃" });
  }

  /** The head line and the answer (the line to ask in is kept). */
  private fill(dom: HTMLElement, view: EditorView) {
    const { talk, open } = this.spec, v = this.v;
    dom.querySelector(":scope > .tl-talk-head")?.remove();
    dom.querySelector(":scope > .tl-talk-body")?.remove();
    const head = createDiv({ cls: "tl-talk-head" });
    dom.prepend(head);
    if (open) this.openHead(head); else this.lineHead(head);
    const fold = head.querySelector<HTMLElement>(".tl-talk-fold");
    fold?.setAttribute("aria-label", open ? T("收起这个讨论", "Fold this discussion") : T("展开这个讨论", "Open this discussion"));
    // The folded line opens anywhere you tap it; an open box folds only by its mark (its head has buttons)
    tap(open && fold ? fold : head, () => view.dispatch({ effects: (open ? foldTalk : openTalk).of(talk) }));
    if (!open) return;
    const body = createDiv({ cls: "tl-talk-body" });
    head.after(body);
    const last = v.rounds.length - 1, at = v.rounds.findIndex(r => r.shown), cur = at < 0 ? last : at;
    // The other rounds: folded, faint
    if (v.rounds.length > 1) {
      const older = body.createEl("details", { cls: "tl-talk-older" });
      older.createEl("summary", { text: T("↳ 查看之前的讨论", "↳ Earlier in this discussion") });
      v.rounds.forEach((r, i) => {
        if (i === cur) return;
        const row = older.createDiv({ cls: "tl-talk-round" });
        row.createDiv({ cls: "tl-talk-q", text: (r.request || T("（接着写）", "(go on writing)")) });
        row.createDiv({ cls: "tl-talk-a", text: clip(r.answer, 300) });
      });
    }
    const r = v.rounds[cur];
    if (r) {
      if (cur > 0) body.createDiv({ cls: "tl-talk-q", text: r.request });
      const a = body.createDiv({ cls: "tl-talk-a" + (r.asked ? " tl-talk-asked" : "") });
      if (!r.asked && canRenderPreview()) { const pv = a.createDiv(); renderPreviewInto(pv, { md: r.answer }); if (pv.parentElement !== a) a.setText(clip(r.answer, 1200)); }
      else a.setText(clip(r.answer, 1200));
      // What you can do with this answer sits under it (the line to ask in is for the next question)
      if (v.live?.state === "ready" && !v.live.asked) actions(body.createDiv({ cls: "tl-talk-actions" }), view, talk, this.host);
    }
    // What AI read in the pictures: folded, to check its readings; never put into the note
    if (v.seen) {
      const box = body.createEl("details", { cls: "tl-talk-seen" });
      const sum = box.createEl("summary", { text: T("图里读到的", "Read in the pictures") });
      tap(sum.createSpan({ cls: "tl-talk-link", text: T("复制", "Copy") }), () => void navigator.clipboard?.writeText(v.seen));
      box.createEl("pre", { text: v.seen });
    }
    const l = v.live;
    if (l?.state === "running" && l.partial) body.createDiv({ cls: "tl-talk-run", text: clip(l.partial, 1200) });
    const next = this.host.queued(talk);
    if (next) queuedRow(body, next, () => this.host.unqueue(talk));
    if (l?.state === "failed") body.createDiv({ cls: "tl-talk-err", text: T("这次没写成，在请求那一行按 Tab 再试", "This one failed: press Tab on its request to try again") });
  }
}

export function makeTalkBlocks(host: TalkBlockHost): Extension {
  return [talkUi, EditorView.decorations.compute([taskMarks, talkAnchors, taskRev, talkUi, "selection"], (state): DecorationSet => {
    const specs = talkBlocks(state, host);
    if (!specs.length) return Decoration.none;
    return Decoration.set(specs.map(s => Decoration.widget({ widget: new TalkBlock(s, host.view(s.talk), host), block: true, side: 1 }).range(s.at)), true);
  })];
}
