// The line to go on asking in, at the bottom of an open discussion box. It stays in place while the conversation
// above it scrolls. Made once per box: drawing the rounds again keeps what you typed, the pictures you added and
// the part you quoted. Above the line: the quoted part and the pictures as small chips. Under it: one muted line
// when something was not sent, and the main keys the first time you use it (desktop; all of them behind ?).
//   Enter sends · Shift+Enter new line · Esc back to the note · Alt+[ / Alt+] another round · ? all of them (in the empty line)
//   on an empty line: ↑ into the answers (or onto what AI asks for, talk-need.ts) · Tab puts the chosen answer into the
//   note · Delete deletes the discussion (asked first)
// Keys are left alone while an input method is choosing.
import type { EditorView } from "@codemirror/view";
import { joinQuotes } from "../context/quotes";
import { rangeWord } from "../context/read-range";
import { T } from "../i18n";
import { platform } from "../platform";
import type { TalkView } from "../services/task-talks";
import { menuTool, refMenu } from "./ask-ctl";
import { imeKey, isHelp } from "./ime";
import { press, pressMenu } from "./press";
import { type AskPlace, askKeys, keyTable } from "./key-table";
import { intoNeed } from "./talk-need";
import { intoOptions } from "./talk-options";
import { canRemove, removeByKey } from "./talk-remove";
import type { TalkBlockHost } from "./talk-block";
import { attachUi } from "./talk-attach";
import { PET_FRAMES, petRun } from "./talk-pet";

/** Follow-ups sent from boxes since Obsidian started: the key line shows until the first one, then only ⌨ stays. */
let used = 0;

const KEYS_SHORT = () => T("Enter 发送 · ? 全部按键", "Enter sends · ? all keys");

/** The ? table under the ask line: opened and closed by its button, or a ? typed into the empty line, closed by Esc in the line. */
function keysButton(line: HTMLElement, ask: HTMLElement, input: HTMLTextAreaElement, place: () => AskPlace) {
  const btn = line.createEl("button", { cls: "tl-talk-keyall", text: "?", attr: { "aria-label": T("按键（空行里打 ? 也行）", "Keys (or type ? into the empty line)"), "aria-expanded": "false" } });
  const close = () => { ask.querySelector(".tl-keytable")?.remove(); btn.setAttribute("aria-expanded", "false"); ask.removeClass("is-keys"); };
  const turn = () => {
    // in a column of the panel: the panel has one table for all of it
    if (ask.closest(".in-panel")) { ask.dispatchEvent(new CustomEvent("tl-keys", { bubbles: true })); return; }
    if (ask.querySelector(".tl-keytable")) { close(); return; }
    const table = keyTable(ask, askKeys(place()));
    line.after(table); btn.setAttribute("aria-expanded", "true"); ask.addClass("is-keys");
    table.scrollIntoView({ block: "nearest" });
  };
  btn.addEventListener("mousedown", e => e.preventDefault()); // the line keeps the focus
  btn.addEventListener("click", turn);
  // Esc in the line closes the table first (heard before the panel's or the note's own Esc, which come earlier)
  const esc = (e: KeyboardEvent) => {
    if (!input.isConnected) { input.ownerDocument.removeEventListener("keydown", esc, true); return; }
    if (e.key === "Escape" && e.target === input && ask.querySelector(".tl-keytable")) { close(); e.preventDefault(); e.stopImmediatePropagation(); }
  };
  input.addEventListener("focus", () => { input.ownerDocument.removeEventListener("keydown", esc, true); input.ownerDocument.addEventListener("keydown", esc, true); });
  return turn;
}

/** 「笔记范围：自动 ⌄」 in the ask line (user 12-26: seen and changed for a follow-up too): the menu of the request box. A tab has it below its line. */
function rangeWordIn(line: HTMLElement, talk: number, host: TalkBlockHost) {
  const el = line.createSpan({ cls: "tl-talk-range", attr: { role: "button", "aria-label": T("下一次追问读哪些笔记（Alt+↓）", "Which notes the next question reads (Alt+↓)") } }), menus = menuTool();
  const draw = () => {
    const r = host.range?.(talk);
    el.toggleClass("is-none", !r);
    if (r) el.setText((platform.touch ? "" : T("笔记范围：", "Notes: ")) + rangeWord(r.current(), r.ask?.on()) + " ⌄");
  };
  const open = () => { const r = host.range?.(talk); if (r) menus.at(el, m => refMenu(m, r, draw)); };
  el.addEventListener("mousedown", e => e.preventDefault()); // the line keeps the focus
  pressMenu(el, open);
  return { draw, open, has: menus.has };
}

/** A short muted line under the ask line (why something was not sent). It goes with the next thing you type. */
export function say(dom: HTMLElement, text: string) { dom.querySelector<HTMLElement>(".tl-talk-say")?.setText(text); }


/** ? alone, typed into the empty line (also through an input method): the table of keys, no question. */
function helpTyped(input: HTMLTextAreaElement, show: () => void) {
  let was = "";
  const look = () => { if (was || !isHelp(input.value)) return; input.value = ""; show(); };
  input.addEventListener("beforeinput", e => { if (!e.isComposing) was = input.value; });
  input.addEventListener("compositionstart", () => { was = input.value; });
  input.addEventListener("input", e => { if (!("isComposing" in e && e.isComposing)) look(); });
  input.addEventListener("compositionend", () => window.setTimeout(look, 0));
}

/** What there is around the line now: the ? table lists only its keys. */
function placeOf(box: HTMLElement, talk: number, host: TalkBlockHost): AskPlace {
  const v = host.view(talk);
  return { answers: v.rounds.some(r => !r.asked), rounds: v.rounds.length, need: !!box.querySelector(".tl-talk-need"), options: !!box.querySelector(".tl-option:not(:disabled)"), reads: !!host.range?.(talk), notes: !!host.notes, tab: !!box.closest(".in-tab"), remove: canRemove() };
}

/** Builds the ask line into `box` (once). */
export function askLine(box: HTMLElement, view: EditorView, talk: number, host: TalkBlockHost) {
  const ask = box.createDiv({ cls: "tl-talk-ask" });
  ask.createDiv({ cls: "tl-talk-quote" });
  const chips = ask.createDiv({ cls: "tl-talk-pics" });
  const line = ask.createDiv({ cls: "tl-talk-line" });
  line.createSpan({ cls: "tl-talk-prompt", text: "↳" });
  const input = line.createEl("textarea", { cls: "tl-talk-input", attr: { rows: "1" } });
  const range = rangeWordIn(line, talk, host);
  const keys = platform.touch ? null : keysButton(line, ask, input, () => placeOf(box, talk, host));
  const sendBtn = line.createEl("button", { cls: "tl-talk-send", text: platform.touch ? "↑" : "↵", attr: { "aria-label": T("发送", "Send") } });
  // The corner of the lantern bunny (editor/talk-pet.ts); with its animation off a still picture stays there
  line.createSpan({ cls: "tl-talk-pet", attr: { "aria-hidden": "true" } }).createEl("img", { cls: "tl-pet-still", attr: { src: PET_FRAMES["step-a"], alt: "", draggable: "false" } });
  ask.createDiv({ cls: "tl-talk-say" });
  if (!platform.touch && !used) ask.createDiv({ cls: "tl-talk-keys", text: KEYS_SHORT() });
  input.value = host.drafts.get(talk) ?? "";
  const added = host.pics, dom = box;
  const files = () => host.files.get(talk);

  const fit = () => {
    input.rows = Math.min(6, Math.max(1, input.value.split("\n").length));
    sendBtn.toggleClass("has-text", !!input.value.trim() || !!added.get(talk)?.length || !!files()?.length);
  };
  const cards = attachUi(dom, chips, line, input, view, talk, host, text => say(dom, text), () => fit());
  const send = () => {
    const pics = added.get(talk), more = files(), empty = !input.value.trim() && !pics?.length && !more?.length, held = host.view(talk).held;
    // Enter on an empty line: the newest question that was not sent is asked again
    const went = empty && held.length ? host.retry(view, talk, held[held.length - 1].id) : host.followUp(view, talk, input.value, pics?.length ? [...pics] : undefined, host.quotes.get(talk)?.length ? joinQuotes(host.quotes.get(talk)!) : undefined, more?.length ? [...more] : undefined);
    // Not sent: said under the line in a few words, and what you typed stays in it
    say(dom, went === "full" ? T("已有一条追问在排队", "One follow-up is waiting already") : went === "off" ? T("这里已关闭 AI", "AI is off here") : went === "fileOff" ? T("带的笔记在关了 AI 的文件夹里，没发", "A note put on it is in a folder where AI is off: not sent") : "");
    if ((went !== "sent" && went !== "queued") || empty) return;
    used++;
    dom.querySelector(".tl-talk-keys")?.remove();
    input.value = ""; host.drafts.delete(talk); added.delete(talk); host.quotes.delete(talk); host.files.delete(talk);
    askState(dom, talk, host.view(talk), host);
  };

  input.addEventListener("input", () => { host.drafts.set(talk, input.value); say(dom, ""); cards.typed(); fit(); });
  if (keys) helpTyped(input, () => { host.drafts.delete(talk); fit(); keys(); });
  input.addEventListener("paste", e => {
    const files = Array.from(e.clipboardData?.items ?? []).filter(i => i.kind === "file" && i.type.startsWith("image/")).map(i => i.getAsFile()).filter((f): f is File => !!f);
    if (!files.length) return;
    e.preventDefault(); void cards.addFiles(files);
  });
  input.addEventListener("keydown", e => {
    if (imeKey(e) || range.has(e)) return; // an input method is still choosing, or 「笔记范围」 is open: its keys are not ours
    if (e.key === "ArrowDown" && e.altKey && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); range.open(); return; }
    const v = host.view(talk), empty = !input.value;
    // Delete with nothing typed and nothing put on the question: this discussion goes (a window asks first)
    if (empty && !added.get(talk)?.length && !files()?.length && !host.quotes.get(talk)?.length && removeByKey(e, talk, view)) { e.preventDefault(); e.stopPropagation(); return; }
    const enter = e.key === "Enter" && !e.shiftKey && !platform.touch, esc = e.key === "Escape";
    const tab = e.key === "Tab" && !e.shiftKey && !input.value.trim() && !v.asks;
    const step = e.altKey && (e.key === "[" || e.key === "]" || e.code === "BracketLeft" || e.code === "BracketRight");
    const up = e.key === "ArrowUp" && (empty || e.altKey) && !e.shiftKey;
    // Backspace in an empty line takes back the last quoted part
    const qs = host.quotes.get(talk);
    if (e.key === "Backspace" && empty && qs?.length) {
      e.preventDefault(); e.stopPropagation();
      if (qs.length > 1) host.quotes.set(talk, qs.slice(0, -1)); else host.quotes.delete(talk);
      const row = ask.querySelector<HTMLElement>(".tl-talk-quote");
      if (row) drawQuotes(row, talk, host);
      return;
    }
    if (!enter && !esc && !tab && !step && !up) return;
    e.preventDefault(); e.stopPropagation();
    if (step) host.pick(talk, e.key === "[" || e.code === "BracketLeft" ? "prev" : "next");
    else if (up && empty && (intoNeed(dom) || intoOptions(dom))) return;
    else if (up) dom.querySelector<HTMLElement>(".tl-talk-body")?.focus({ preventScroll: true });
    else if (tab) petRun(view, dom.closest<HTMLElement>(".tl-talk") ?? dom, () => host.insert(view, talk));
    else if (esc) view.focus();
    else send();
  });
  // Pressed while you type: the keyboard stays for the next question (iPhone test 12-23)
  press(sendBtn, () => { const typing = input.ownerDocument.activeElement === input; send(); if (typing) input.focus({ preventScroll: true }); });
  // Asked for again from outside (the rounds were drawn again, a quote was set, a question came back to be edited)
  ask.addEventListener("tl-sync", () => { cards.draw(); range.draw(); fit(); });
  cards.draw(); range.draw(); fit();
}

/**
 * The parts quoted for the next question, as small cards (user, 12-18): numbered, about seven characters each (the
 * whole part shows when you point at it), wrapping onto a second row, each with its ×. They go with that one
 * question and are cleared after it; they never go into the note.
 */
export function drawQuotes(row: HTMLElement, talk: number, host: TalkBlockHost) {
  row.empty();
  const list = host.quotes.get(talk) ?? [];
  list.forEach((q, i) => {
    const flat = q.replace(/\s+/g, " "), card = row.createSpan({ cls: "tl-talk-qcard", attr: { title: flat } });
    card.createEl("i", { text: "❝" + (list.length > 1 ? String(i + 1) : "") });
    card.createSpan({ cls: "tl-talk-quote-text", text: flat.length > 7 ? flat.slice(0, 7) + "…" : flat });
    const x = card.createSpan({ cls: "tl-talk-x", text: "×", attr: { "aria-label": T("不引用这段了", "Do not quote this") } });
    x.addEventListener("pointerdown", e => {
      e.preventDefault(); e.stopPropagation();
      const rest = (host.quotes.get(talk) ?? []).filter((_, k) => k !== i);
      if (rest.length) host.quotes.set(talk, rest); else host.quotes.delete(talk);
      drawQuotes(row, talk, host);
    });
  });
}

/** What follows the state of the discussion: the words in the empty line, your draft, the quoted part, the pictures. */
export function askState(dom: HTMLElement, talk: number, v: TalkView, host: TalkBlockHost) {
  const input = dom.querySelector<HTMLTextAreaElement>(".tl-talk-input"), ask = dom.querySelector<HTMLElement>(".tl-talk-ask");
  if (!input || !ask) return;
  const busy = v.live?.state === "running" || v.live?.state === "queued";
  // Short (user 12-18): pasting pictures, dropping notes and [[ are said on 📎 and in the list of keys
  input.placeholder = v.asks ? !platform.touch && dom.querySelector(".tl-talk-need") ? T("补充信息…（↑ 选上面的）", "Tell AI more… (↑ to choose above)") : T("补充信息…", "Tell AI more…") : busy ? platform.touch ? T("可以先打，排队发", "Ask next, it waits") : T("追问…（可以先打，排队发）", "Ask more… (sent when this answer is back)") : platform.touch ? T("继续问…", "Ask more…") : T("追问…", "Ask more…");
  // A question brought back to be edited is in the line now (only ever into an empty one)
  const draft = host.drafts.get(talk) ?? "";
  if (draft !== input.value && draft.trim() !== input.value.trim()) input.value = draft;
  const row = ask.querySelector<HTMLElement>(".tl-talk-quote");
  if (row) drawQuotes(row, talk, host);
  ask.dispatchEvent(new CustomEvent("tl-sync"));
}
