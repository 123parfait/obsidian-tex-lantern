// The discussion box under a request (or under an answer you took). It is drawn over the note, never written into
// it, and is gone when Obsidian closes. A thin frame on all four sides sets it apart from your own text:
//   head     (lantern) how far it is · Stop while AI works · fold                      (stays in place)
//   rounds   the conversation: earlier rounds folded to one line each, the chosen one open  (only this part scrolls)
//   line     where you go on asking (editor/talk-ask.ts)                      (stays in place)
// Folded it is one line: "↳ Discussion · 3 rounds · ✓ ready ▸". Which boxes show, and when one is open, is decided
// in editor/talk-ui.ts; everything drawn here comes from the one state of the discussion (TalkView).
import { followGrowth, reveal } from "./box-place";
import { focusIn, openBoxOf } from "./talk-focus";
import { press } from "./press";
import type { EditorState, Extension } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate, WidgetType } from "@codemirror/view";
import { KEYS, T } from "../i18n";
import { platform } from "../platform";
import type { TalkView } from "../services/task-talks";
import { askLine, askState } from "./talk-ask";
import { talkAnchors } from "./talk-anchors";
import { anchorField } from "./anchor-field";
import { lanternMark, petFade, petIn, petSync } from "./talk-pet";
import { drawRounds } from "./talk-rounds";
import { roundCount } from "../discuss/round-count";
import { needKey } from "./talk-need";
import { writeBelow } from "./write-below";
import { roundsWord, statusClass, talkStatus } from "./talk-status";
export { talkStatus } from "./talk-status";
import { openOptions } from "./talk-options";
import { BlockSpec, focusTalk, foldTalk, openTalk, talkBlocks, talkPlaces, talkUi, talkUiExt, waitTalk } from "./talk-ui";
import { stepsIn } from "./thing-box";
import type { TalkBlockHost } from "./talk-host";
export type { TalkBlockHost } from "./talk-host";
import { taskMarks, taskRev } from "./task-marks";
import { pinTalk } from "./panel-pin";
import { askRemove, removeButton } from "./talk-remove";
import { inTab, keepCaret, openInTab, revealTab, tabsOn } from "./talk-tab-reg";

/** What makes a box look different (anything else changes nothing on screen). */
const keyOf = (v: TalkView, s: BlockSpec) => [s.open, s.aside ?? false, v.rounds.map(r => (r.shown ? "S" : "") + (r.taken ? "t" : "") + (r.pin ? "p" : "") + r.answer.length + "/" + (r.sources?.length ?? "") + (r.review ? "r" + r.review.at + r.review.items.map(i => i.did?.[0] ?? "-").join("") : "")).join(","), v.live?.state ?? "", v.live?.partial.length ?? 0, v.live?.error ?? "",
  v.live?.asked ?? "", v.live?.asking ?? "", v.unread, v.seen.length, v.queued ?? "", v.held.map(h => h.id + h.why).join(","), v.draft].join("|");

export const tap = (el: HTMLElement, run: () => void) => press(el, run);

/** Opens the box of a discussion with the cursor in its line to ask in (the AI key at a discussion). */
export function enterTalk(view: EditorView, talk: number, where: "ask" | "rounds" = "ask") {
  view.dispatch({ effects: [openTalk.of(talk), focusTalk.of({ talk, where })] });
}

class TalkBlock extends WidgetType {
  /** The passage AI may read or not, as it was when this was made: found a moment after AI asked for it, it is a new look too. */
  private readonly need: string;
  /** What it says about where its answers went, the same way: gone with an undo, back with a redo. */
  private readonly went: string;
  constructor(readonly spec: BlockSpec, readonly v: TalkView, readonly host: TalkBlockHost, state: EditorState, readonly pet = false, readonly place: "note" | "panel" | "tab" = "note") {
    super();
    this.need = needKey(host, spec.talk);
    this.went = spec.open ? v.rounds.map((r, i) => (r.shown && host.used?.(state, spec.talk, i) || []).map(u => u.where).join()).join("|") : "";
  }
  eq(o: TalkBlock) { return o.spec.talk === this.spec.talk && o.pet === this.pet && o.need === this.need && o.went === this.went && keyOf(o.v, o.spec) === keyOf(this.v, this.spec); }
  /** The same box with new rounds: drawn again in place, so the line you are typing in keeps your text and the cursor. */
  updateDOM(dom: HTMLElement, view: EditorView) {
    if (dom.dataset.talk !== String(this.spec.talk) || dom.hasClass("is-open") !== this.spec.open || dom.hasClass("has-pet") !== (this.pet && this.spec.open)) return false;
    this.fill(dom, view);
    return true;
  }
  get estimatedHeight() { return this.spec.open ? 140 : 24; }
  ignoreEvent() { return true; }
  destroy(dom: HTMLElement) { petFade(dom); }

  toDOM(view: EditorView) {
    const { talk, open } = this.spec;
    const dom = createDiv({ cls: "tl-talk" + (open ? " is-open" : " is-line") + (this.place === "tab" ? " in-tab" : this.place === "panel" ? " in-panel" : "") });
    dom.dataset.talk = String(talk);
    const box = dom.createDiv({ cls: "tl-talk-box" });
    // Standing aside while you write elsewhere, it opens at a click anywhere in it (its own buttons do what they say)
    box.addEventListener("pointerdown", e => { if (dom.hasClass("is-aside") && !(e.target as HTMLElement).closest(".tl-talk-right")) { e.preventDefault(); e.stopPropagation(); this.openHere(view); } }, true);
    box.createDiv({ cls: "tl-talk-head" });
    if (open) {
      box.createDiv({ cls: "tl-talk-body", attr: { tabindex: "-1" } });
      box.createDiv({ cls: "tl-talk-roundkeys" });
      askLine(box, view, talk, this.host);
      if (this.pet) petIn(dom, box);
    }
    this.fill(dom, view);
    // The space under it goes on writing: the next line, or a new one when the request is the note's last line
    tap(dom.createDiv({ cls: "tl-talk-after" }), () => writeBelow(view, view.posAtDOM(dom)));
    if (open && this.place === "note") followGrowth(view, dom);
    return dom;
  }

  /** The cursor goes to its discussion, and its box opens. */
  private openHere(view: EditorView) {
    const p = talkPlaces(view.state, id => this.host.talkOf(id)).find(x => x.talk === this.spec.talk);
    if (p) view.dispatch({ selection: { anchor: p.to }, effects: openTalk.of(this.spec.talk) });
    view.focus();
  }

  /** The folded line: "↳ Discussion · 2 rounds · ✓ ready · draft ▸". */
  private lineHead(head: HTMLElement) {
    const v = this.v;
    const n = roundCount(v.rounds); head.createSpan({ text: "↳ " + T(`讨论 · ${n} 轮`, `Discussion · ${n} round${n === 1 ? "" : "s"}`) });
    const status = talkStatus(v);
    if (status) {
      const word = head.createSpan({ cls: "tl-talk-status is-" + statusClass(v), text: " · " + status });
      // The seconds go on while nothing else changes (stops once this line is drawn again or gone)
      if (v.live?.state === "running") { const tick = window.setInterval(() => { if (word.isConnected) word.setText(" · " + talkStatus(v)); else window.clearInterval(tick); }, 1000); }
    }
    const more = [v.queued === undefined ? "" : T("1 条排队", "1 waiting"), v.held.length ? T(`${v.held.length} 条没发出`, `${v.held.length} not sent`) : "", v.draft ? T("有草稿", "draft") : ""].filter(Boolean);
    if (more.length) head.createSpan({ cls: "tl-talk-more", text: " · " + more.join(" · ") });
    head.createSpan({ cls: "tl-talk-fold", text: " ▸" });
  }

  /** The head of an open box: the lantern, what it is doing, Stop while it works, one fold mark. */
  private openHead(head: HTMLElement, view: EditorView) {
    const { talk } = this.spec, v = this.v, l = v.live, busy = l?.state === "running" || l?.state === "queued";
    lanternMark(head.createSpan({ cls: "tl-talk-mark" + (busy ? " is-busy" : "") }));
    // What was asked, then only what is worth saying: more rounds, still at work, asks back (never "✓ ready": its
    // 灯痕 says that, user 12-20)
    const asked = v.rounds[0]?.request ?? v.live?.asking ?? "";
    if (asked) head.createSpan({ cls: "tl-talk-asked-q", text: asked.length > 60 ? asked.slice(0, 60) + "…" : asked });
    const n = roundsWord(v); if (n) head.createSpan({ cls: "tl-talk-more", text: n });
    const status = statusClass(v) === "ready" ? (this.spec.aside ? T("好了，点开看", "ready, click to read") : "") : talkStatus(v);
    if (status) {
      const word = head.createSpan({ cls: "tl-talk-status is-" + statusClass(v), text: status });
      if (l?.state === "running") { const tick = window.setInterval(() => { if (word.isConnected) word.setText(talkStatus(v)); else window.clearInterval(tick); }, 1000); }
    }
    if (busy && l?.partly) head.createSpan({ cls: "tl-talk-note", text: T("笔记较长，只读了这里前后的一部分", "long note: only the part around here was read") });
    const right = head.createSpan({ cls: "tl-talk-right" });
    // From the line above, the keys into the box (hidden once the cursor is in it); none on a touch screen
    if (!platform.touch && v.rounds.some(r => !r.asked)) right.createSpan({ cls: "tl-talk-keyhint", text: T(`↓ 挑句子 · ${KEYS.ai} 追问`, `↓ pick sentences · ${KEYS.ai} ask more`) });
    if (busy) tap(right.createEl("button", { cls: "tl-talk-stop", text: T("停止", "Stop") }), () => this.host.stop(talk));
    // Into the panel under the note (not on a phone: no side-by-side there): it folds here, you write on (design board 7)
    if (!platform.touch) tap(right.createEl("button", { cls: "tl-talk-pin", text: T("并排查看", "Side by side"), attr: { "aria-label": T("放进下面的面板并排看，接着写也看得到", "Into the panel below, side by side: you can see it while you write on") } }), () => { view.dispatch({ effects: [pinTalk.of(talk), foldTalk.of(talk)] }); view.focus(); });
    // Into a tab of its own (S7): the line you were typing and the caret go along
    if (tabsOn() && this.place !== "tab") tap(right.createEl("button", { cls: "tl-talk-totab", text: "⧉", attr: { "aria-label": T("在标签页打开", "Open in a tab") } }), () => { keepCaret(head.closest(".tl-talk") ?? head, talk); openInTab(talk); });
    if (this.place !== "tab") removeButton(right, b => tap(b, () => askRemove({ talk }))); // (a tab has it under ⋯)
    right.createSpan({ cls: "tl-talk-fold", text: T("⌃ 收起", "⌃ Fold") });
  }

  private fill(dom: HTMLElement, view: EditorView) {
    const { talk, open } = this.spec, v = this.v;
    const head = dom.querySelector<HTMLElement>(".tl-talk-head");
    if (!head) return;
    // The first answer failed: only the reason and Retry, no keys or ask line for a talk that has nothing yet (user 12-19)
    dom.toggleClass("is-first-failed", !v.rounds.length && v.live?.state === "failed");
    head.empty();
    if (open) this.openHead(head, view); else this.lineHead(head);
    const fold = head.querySelector<HTMLElement>(".tl-talk-fold");
    fold?.setAttribute("aria-label", open ? T("收起这个讨论（Esc）", "Fold this discussion (Esc)") : T("展开这个讨论", "Open this discussion"));
    // The folded line opens anywhere you tap it (the cursor goes to its discussion); an open box folds by its mark
    if (open && fold) tap(fold, () => { view.dispatch({ effects: foldTalk.of(talk) }); view.focus(); });
    else head.onpointerdown = e => {
      e.preventDefault(); e.stopPropagation();
      this.openHere(view);
    };
    if (!open) return;
    // Aside: only its head says how far it is, in a box as high as it was (what you write under it must not jump)
    const aside = !!this.spec.aside, box = dom.querySelector<HTMLElement>(".tl-talk-box");
    if (aside && !dom.hasClass("is-aside") && box?.offsetHeight) box.setCssProps({ height: `${box.offsetHeight}px` });
    if (!aside) box?.setCssProps({ height: "" });
    dom.toggleClass("is-aside", aside);
    if (aside) return;
    this.host.read(talk); // nothing in it is new any more (a ready answer not looked at yet, too)
    const body = dom.querySelector<HTMLElement>(".tl-talk-body");
    if (!body) return;
    // Only the conversation scrolls, and never taller than about half of what you see of the note
    const room = view.scrollDOM?.clientHeight ?? 0;
    if (room) body.setCssProps({ "--tl-talk-max": `${Math.max(140, Math.round(room * 0.45))}px` });
    drawRounds(dom, body, view, talk, v, this.host);
    if (this.place === "note") stepsIn(dom, view, talk, v, this.host);
    askState(dom, talk, v, this.host);
    petSync(dom, v.live?.state === "running" || v.live?.state === "queued", v.rounds.length + (v.live?.state === "ready" ? 1 : 0), v.live?.state === "running" && v.live.partial.length > 0);
  }
}

/**
 * A discussion box drawn outside the note (a column of the ready panel, editor/ready-panel.ts): the very same box,
 * drawn from the same state, so going on asking, picking, quoting and inserting all work the same there.
 */
export function boxFor(view: EditorView, talk: number, host: TalkBlockHost, pet: boolean, place: "panel" | "tab" = "panel"): { dom: HTMLElement; update(pet: boolean): void } {
  const spec = { talk, at: 0, open: true }, cls = place === "tab" ? "in-tab" : "in-panel";
  let last = new TalkBlock(spec, host.view(talk), host, view.state, pet, place);
  const dom = last.toDOM(view);
  dom.querySelector(".tl-talk-after")?.remove(); // under a column there is no note to go on writing in
  dom.addClass(cls);
  return { dom, update(on: boolean) {
    const next = new TalkBlock(spec, host.view(talk), host, view.state, on, place);
    if (next.eq(last)) return;
    last = next;
    if (next.updateDOM(dom, view)) return;
    // Built again (the bunny came to the column you went into): the keys stay where they were, the caret too
    // Whatever had the keys in this column keeps them (an answer coming back used to leave them nowhere; user 12-19)
    const act = dom.ownerDocument.activeElement, was = act && dom.contains(act) ? act : null, input = was?.tagName === "TEXTAREA" && dom.contains(was) ? was as HTMLTextAreaElement : null;
    const inBody = !input && !!was && !!dom.querySelector(".tl-talk-body")?.contains(was), at = input ? [input.selectionStart, input.selectionEnd] : null;
    const fresh = next.toDOM(view); fresh.querySelector(".tl-talk-after")?.remove(); fresh.addClass(cls); dom.replaceChildren(...Array.from(fresh.childNodes)); dom.className = fresh.className;
    const line = dom.querySelector<HTMLTextAreaElement>(".tl-talk-input");
    if (input && line) { if (!line.value && input.value) line.value = input.value; line.focus({ preventScroll: true }); if (at) line.setSelectionRange(at[0], at[1]); }
    else if (inBody) dom.querySelector<HTMLElement>(".tl-talk-body")?.focus({ preventScroll: true });
  } };
}

export function makeTalkBlocks(host: TalkBlockHost): Extension {
  return [talkUiExt(id => host.talkOf(id)), EditorView.decorations.compute([taskMarks, talkAnchors, taskRev, talkUi, anchorField, "selection", "doc"], (state): DecorationSet => {
    // A discussion open in its tab has no box here (one place at a time)
    const specs = talkBlocks(state, host).filter(s => !inTab(s.talk));
    if (!specs.length) return Decoration.none;
    return Decoration.set(specs.map(s => Decoration.widget({ widget: new TalkBlock(s, host.view(s.talk), host, state, host.pet()), block: true, side: 1 }).range(s.at)), true);
  }),
  // The AI key, or ↑ from the line: the cursor goes into the box once it is drawn
  ViewPlugin.define(view => ({ update(u: ViewUpdate) {
    for (const tr of u.transactions) for (const e of tr.effects) {
      if (e.is(focusTalk)) { const f = e.value; window.setTimeout(() => focusIn(platform.touch ? view.dom.ownerDocument.body : view.dom, f.talk, f.where), 0); }
      // AI waits with answers to choose from: the keys are the box's, or a "2" would be typed into the note
      if (e.is(openTalk) && !platform.touch && !tr.effects.some(x => x.is(focusTalk)) && openOptions(host.view(e.value)).length) { const talk = e.value; window.setTimeout(() => focusIn(view.dom, talk, "rounds"), 0); }
      // Opened here while its tab is open: its tab comes to the front instead
      if (e.is(openTalk) || e.is(waitTalk)) { const talk = e.value, tab = inTab(talk); window.setTimeout(() => { if (!tab) { reveal(view, openBoxOf(view.dom, talk)); return; } view.dispatch({ effects: foldTalk.of(talk) }); revealTab(talk); }, 0); }
    }
  } }))];
}
