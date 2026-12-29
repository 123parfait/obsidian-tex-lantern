// The request on screen (see ask-box.ts), spec v0.9 T1.4 「融进句子」: no card, no frame. The question is written in
// the note's own font and line height after a purple ";;" (";;;" when asking), a dotted line under it says "this is
// a request, not your text", and under that one light row of words (ask-ctl.ts). Drafts are kept per note.
import { platform } from "../platform";
import { type EditorView, WidgetType } from "@codemirror/view";
import { KEYS, T } from "../i18n";
import { type AskBoxHost, type AskRequest, type Box, askBoxField, askingHere, backEffect, closeBox, modeEffect } from "./ask-box";
import type { ThinkPick } from "../tasks/types";
import { type CtlOpts, type CtlRow, ctlRow } from "./ask-ctl";
import { touchRow } from "./ask-composer";
import type { RefScope } from "../context/scope";
import { asksFirst } from "../context/read-range";
import { isCard } from "../context/find-parts";
import { type FoundRows, foundRows } from "./ask-found";
import { draftOf, lastDraft, onlySigns, setDraft } from "./ask-drafts";
import { boxKeys } from "./ask-box-keys";
import { askDrop } from "./ask-drop";
import { stillAsking } from "./ask-stray";
import { press } from "./press";
import { wantsPapers, wantsSource } from "../papers/cite";
import { followGrowth } from "./box-place";
import { Notice } from "obsidian";

// ── The request on screen.
export interface Ctl { id: number; dom: HTMLElement; input: HTMLTextAreaElement; sign: HTMLElement; say: HTMLElement; note: string; /** What goes along (chosen under the question). */ scope: RefScope; /** How hard AI thinks, if you chose (none = by the kind). */ think?: ThinkPick; row: CtlRow | null; /** Passages of other notes found for the question (none = not looked for). */ found?: FoundRows }
export const ctls = new WeakMap<EditorView, Ctl>();

export class BoxWidget extends WidgetType {
  constructor(readonly box: Box, readonly host: AskBoxHost) { super(); }
  eq(o: BoxWidget) { return o.box.id === this.box.id && o.box.deep === this.box.deep; }
  updateDOM(dom: HTMLElement, view: EditorView) {
    const c = ctls.get(view);
    if (!c || c.dom !== dom || c.id !== this.box.id) return false;
    fill(c, this.box, this.host, view);
    return true;
  }
  get estimatedHeight() { return 56; }
  ignoreEvent() { return true; }
  toDOM(view: EditorView) {
    const old = ctls.get(view);
    if (old && old.id === this.box.id) { fill(old, this.box, this.host, view); return old.dom; }
    const c = build(view, this.box, this.host);
    fill(c, this.box, this.host, view);
    return c.dom;
  }
  destroy() { /* the element is kept by its controller while the box is open */ }
}

/** The signs shown before the question: the trigger, once more its last sign when asking. */
function signWord(host: AskBoxHost, deep: boolean) { const t = host.trigger() || ";;"; return deep ? t + t.charAt(t.length - 1) : t; }

function fill(c: Ctl, box: Box, host: AskBoxHost, view: EditorView) {
  c.dom.toggleClass("is-deep", box.deep);
  c.sign.setText(signWord(host, box.deep));
  const ask = box.sel ? (box.deep ? T("这段想弄明白什么，或要怎么改？", "What about this part, or how to change it?") : box.sel.nodes ? T("这几个框要怎么改？", "How should these boxes change?") : box.sel.cells ? T("这几格要怎么改？", "How should these cells change?")
    : T("要怎么改选中的文字？", "How should the selected text change?"))
    : box.deep ? T("想弄明白什么？", "What do you want to understand?") : T("要插入什么？", "What should go in here?");
  const d = draftOf(c.note, c.id);
  // Said by the placeholder alone: an aria-label shows as a black tip of Obsidian over the answer, wherever the mouse rests
  c.input.placeholder = ask + (d && !platform.touch ? T("　↑ 找回上次没发的", "   ↑ brings back what you did not send") : "");
  c.row?.redraw();
  void view;
}

/** What the parts of one open request share. */
export interface Live {
  view: EditorView; host: AskBoxHost; c: Ctl;
  /** The open request, or null when it is not this one any more. */
  cur: () => Box | null;
  fit: () => void;
  /** 发送预览 is open over the box, and when it closed last. */
  peek: { open: boolean; closedAt: number };
}

const reqNow = ({ c }: Live, b: Box): AskRequest => ({ pos: b.pos, deep: b.deep, text: c.input.value.trim(), note: c.note, ...(b.sel ? { sel: b.sel } : {}), ...(c.scope !== "auto" ? { ref: c.scope } : {}),
  ...(b.deep && c.think ? { think: c.think } : {}), ...(c.found?.list(c.scope).length ? { found: c.found.list(c.scope) } : {}), ...(c.found?.chosen().out.length ? { without: c.found.chosen().out } : {}) });

export function build(view: EditorView, box: Box, host: AskBoxHost): Ctl {
  const dom = createDiv({ cls: "tl-askbox" + (platform.touch ? " is-touch" : "") });
  dom.setAttr("contenteditable", "false");
  const line = dom.createDiv({ cls: "tl-askbox-line" });
  const sign = line.createSpan({ cls: "tl-askbox-sign" });
  const input = line.createEl("textarea", { cls: "tl-askbox-input", attr: { rows: "1", spellcheck: "false" } });
  const say = dom.createDiv({ cls: "tl-askbox-say" });
  const c: Ctl = { id: box.id, dom, input, sign, say, note: host.noteOf(view.state), scope: "auto", row: null };
  ctls.set(view, c);
  const live: Live = {
    view, host, c, peek: { open: false, closedAt: 0 },
    cur: () => { const b = view.state.field(askBoxField, false); return b && b.id === c.id ? b : null; },
    fit: () => { input.rows = Math.min(8, Math.max(1, input.value.split("\n").length)); },
  };
  const send = sender(live);
  c.row = (platform.touch ? touchRow : ctlRow)(dom, rowOpts(live, send));
  if (platform.touch) input.setAttribute("enterkeyhint", "send");
  if (host.find) {
    const find = host.find.bind(host);
    const ask = host.readAsk;
    c.found = foundRows(dom, { find: (text, scope) => find(view.state, text, scope), where: p => host.whereFound?.(view.state, p) ?? "", asks: scope => asksFirst(scope, ask?.on() ?? true),
      papers: (text, scope, goes) => host.papers?.(view.state, text, scope, goes) ?? { most: 0, list: [] },
      names: (text, scope) => host.names?.(view.state, text, scope) ?? false, ...(ask ? { never: () => ask.set(false) } : {}), changed: () => { keepDraft(c, live.cur()?.deep); c.row?.redraw(); } });
    dom.insertBefore(c.found.el, c.row.el); // right under the question: in sight also in a narrow note or at the bottom of the window
    c.found.el.addEventListener("keydown", e => c.row?.keys?.(e));
  }
  boxKeys(live, { send, useDraft: () => useDraft(live) });
  if (host.linkOf) askDrop({ dom, input, link: a => host.linkOf?.(view.state, a) ?? null, say: t => say.setText(t) });
  foldAway(live);
  followGrowth(view, dom);
  return c;
}

/** What is in the box now is this note's draft (nothing in it: none any more). */
export function keepDraft(c: Ctl, deep: boolean | undefined) {
  setDraft(c.note, { box: c.id, text: c.input.value, deep, scope: c.scope, think: c.think, ...c.found?.chosen() });
}

/** The question kept from last time, back in the box as it was: its kind, where it reads, the passages you put on it. */
function useDraft({ view, host, c, cur, fit }: Live) {
  const d = lastDraft(c.note, c.id), b = cur();
  if (!d || !b) return;
  c.input.value = d.text; fit();
  if (d.scope) c.scope = d.scope;
  c.think = d.think ?? c.think;
  if (d.deep !== undefined && d.deep !== b.deep && !b.sel) view.dispatch({ effects: modeEffect.of({ id: b.id, deep: d.deep, typed: signWord(host, d.deep) }) });
  c.found?.restore(d, d.text, c.scope);
  keepDraft(c, cur()?.deep);
  c.row?.redraw();
  c.input.focus();
  c.input.setSelectionRange(d.text.length, d.text.length);
}

/** Enter / 发送: the question goes as it is now (once: a second press while it goes does nothing). */
function sender(live: Live) {
  const { view, host, c, cur } = live, { input, say } = c;
  let sending = false, noDocs = "";
  return (fromKey: boolean) => {
    const b = cur();
    if (!b || sending) return;
    if (!input.value.trim() || onlySigns(input.value)) {
      say.setText(platform.touch || !fromKey ? T("先写下要问的，再点发送", "Write what to ask first, then Send") : T("先写下要问的，再按 Enter", "Write what to ask first, then Enter"));
      input.focus();
      return;
    }
    // "No AI set up yet" is what stands there: Enter once more opens the setup (the question stays)
    if (say.querySelector(".tl-askbox-setup")) { toSetup(live); return; }
    sending = true;
    const go = () => {
      const b2 = cur();
      if (!b2) { sending = false; return; }
      // A source is asked for and no document goes along: said before anything is spent; Enter once more sends it so
      if (b2.sel && c.found && wantsSource(input.value) && !c.found.list(c.scope).length && !c.found.searches(input.value, c.scope) && noDocs !== input.value) {
        noDocs = input.value; sending = false; c.found.openSources();
        say.setText(c.found.chips().length ? T("还没带上资料，没法找出处：点一下下面要查的那几份（再按一次 Enter 就照这样发）", "No document goes along, so there is nothing to look in: click the ones below to look in (Enter once more sends it as it is)")
          : T("没有找到相关的资料，没法找出处（再按一次 Enter 就照这样发）", "None of your documents seems to be about this, so there is nothing to look in (Enter once more sends it as it is)"));
        return;
      }
      if (c.found && wantsPapers(input.value) && c.found.lacks(input.value, c.scope) && !c.found.searches(input.value, c.scope) && noDocs !== input.value) {
        noDocs = input.value; sending = false; c.found.openSources();
        say.setText(c.found.chips().length ? T("你要的资料还没带上：点一下下面要带的（再按一次 Enter 就照这样发）", "None of the documents you ask for goes along: click the ones below to take (Enter once more sends it as it is)")
          : T("一份资料都没带上：你的卡片里没有和问题对得上的词。写上要找的内容或资料名再发（再按一次 Enter 就照这样发）", "No document goes along: none of your cards has the words of your question. Write what to look for, or their names (Enter once more sends it as it is)"));
        return;
      }
      const went = host.send(view, reqNow(live, b2));
      if (went === true) { setDraft(c.note, { box: c.id, text: "" }); closeBox(view, "sent"); }
      else { sending = false; say.setText(went); offerSetup(live); }
    };
    // what goes is what the question says now: look in the notes first when the question changed since
    // (nothing goes by itself, no note named: nothing to wait for)
    const f = c.found;
    if (f?.waits(input.value, c.scope)) { say.setText(T("正在本机查找相关内容…", "Looking in your notes…")); void f.ensure(input.value, c.scope).then(ok => { say.setText(""); if (!ok) new Notice(T("本机查找太慢，这次只发了这一篇，没有带其他笔记。", "Looking in your notes took too long: only this note was sent, no other notes.")); go(); }); }
    else go();
  };
}

/** No AI yet: the words under the box end in a way to set one up, by a click or Enter once more (user test 12-25). */
function offerSetup(live: Live) {
  const { host, c } = live;
  if (!host.setup?.()) return;
  c.say.appendText(" ");
  press(c.say.createSpan({ cls: "tl-askbox-setup", text: platform.touch ? T("去设置", "Set it up") : T("去设置（再按一次 Enter）", "Set it up (Enter once more)"), attr: { role: "button" } }), () => toSetup(live));
}

/** The setup opens over the note; the box stays with its question, and is written on once the setup closes. */
function toSetup(live: Live) {
  live.c.say.setText("");
  live.host.setup?.()?.(aside(live));
}

/** A window opens over the box: it does not fold away meanwhile. What it gives back is called when that window closes. */
function aside({ c: { dom, input }, peek }: Live): () => void {
  peek.open = true;
  return () => { peek.open = false; peek.closedAt = performance.now(); if (dom.isConnected) input.focus(); };
}

/** What the row of words under the question shows and does. */
function rowOpts(live: Live, send: (fromKey: boolean) => void): CtlOpts {
  const { view, host, c, cur } = live, { dom, input } = c;
  return {
    deep: () => !!cur()?.deep,
    setDeep: deep => {
      const b = cur();
      if (b && b.deep !== deep) view.dispatch({ effects: modeEffect.of({ id: b.id, deep, typed: signWord(host, deep) }) });
    },
    choices: () => (host.scopes ? host.scopes(view.state) : []),
    current: () => c.scope,
    ...(host.readAsk ? { ask: { on: () => host.readAsk?.on() ?? true, set: (v: boolean) => { host.readAsk?.set(v); c.found?.redraw(); } } } : {}),
    chips: () => c.found?.chips() ?? [],
    pick: s => { c.scope = s; c.found?.update(input.value, s, true); },
    refText: () => { const b = cur(); return (b && host.refLabel?.(view.state, b.pos, c.scope, b.sel, c.found?.list(c.scope).filter(p => !isCard(p)).length ?? 0)) ?? ""; },
    think: () => c.think ?? "auto",
    setThink: t => { c.think = t; },
    ...(host.showSent ? { sent: () => {
      const b = cur();
      if (!b) return;
      // 发送预览 over the box (real-device test 12-23): the box stays, with what you wrote, and gets the cursor back
      const back = aside(live);
      const a = activeDocument.activeElement;
      if (a && dom.contains(a)) (a as HTMLElement).blur();
      host.showSent?.(view, reqNow(live, b), back);
    } } : {}),
    draft: () => (input.value.trim() ? "" : draftOf(c.note, c.id)),
    useDraft: () => useDraft(live),
    send: () => send(false),
    close: () => { if (cur()) closeBox(view, askingHere(view.state) ? "keep" : "leave"); }, // you write somewhere else: the cursor stays there
    toInput: () => input.focus(),
    empty: () => !input.value.trim(),
    ...(host.pickNote && host.find ? { clip: () => host.pickNote?.(view.state, p => { if (typeof p === "string") c.say.setText(p); else c.found?.add(p); input.focus(); }) } : {}),
  };
}

/**
 * The cursor went somewhere else (you clicked another line, another pane): a request with nothing in it folds away
 * right there, and the cursor stays where you put it. With words in it, it stays open where it is (user test 12-26: a
 * click beside it and the question seemed lost); × or Esc closes it. On a phone the keyboard goes, and the request with
 * it: its words stay as this note's draft. Not when the window only lost focus, or a menu or window of the request
 * itself has it (参考 ⌄, 发送预览).
 */
function foldAway({ view, c, cur, peek }: Live) {
  const { dom, input } = c;
  let pressed = 0;
  const press = (e: PointerEvent) => { if (cur()) pressed = e.timeStamp; else view.dom.removeEventListener("pointerdown", press, true); };
  view.dom.addEventListener("pointerdown", press, true);
  dom.addEventListener("focusin", () => { dom.querySelector(".tl-askbox-back")?.remove(); c.row?.fit?.(); if (cur() && !askingHere(view.state)) view.dispatch({ effects: backEffect.of(c.id) }); });
  dom.addEventListener("focusout", e => {
    const left = e.timeStamp - 400; // a click in the note a moment before it: you did leave
    window.setTimeout(() => {
      if (!dom.isConnected || !cur() || peek.open) return;
      const a = activeDocument.activeElement;
      if (a && dom.contains(a)) return;
      if (!activeDocument.hasFocus() || c.row?.menuHas()) return;
      if (a?.closest(".menu, .modal-container, .suggestion-container")) return;
      // Drawn anew with the table beside it, the keyboard fell back to the note: you did not go anywhere
      if ((!a || a === activeDocument.body || a === view.contentDOM) && pressed < left && stillAsking(view)) { input.focus({ preventScroll: true }); return; }
      if (!platform.touch && !onlySigns(input.value)) { // it waits; the lantern key brings the cursor back (ask-stray.ts)
        if (KEYS.ai && !dom.querySelector(".tl-askbox-back")) { // in the row, before 发送: never over the question
          dom.querySelector(".tl-askbox-go")?.before(createSpan({ cls: "tl-askbox-back", text: T(`还没发 · ${KEYS.ai} 回来写`, `Not sent · ${KEYS.ai} to go on`) }));
          c.row?.fit?.();
        }
        return;
      }
      closeBox(view, "leave");
    }, 120);
  });
}
