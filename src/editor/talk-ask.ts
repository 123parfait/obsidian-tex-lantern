// The line to go on asking in, at the bottom of an open discussion box. It stays in place while the conversation
// above it scrolls. Made once per box: drawing the rounds again keeps what you typed, the pictures you added and
// the part you quoted. Above the line: the quoted part and the pictures as small chips. Under it: one muted line
// when something was not sent, and the main keys the first time you use it (desktop; all of them behind ⌨).
//   Enter sends · Shift+Enter new line · Esc back to the note · ↑ on an empty line (or Alt+↑) into the answers
//   Alt+[ / Alt+] another round · Tab on an empty line puts the chosen answer into the note
// Keys are left alone while an input method is choosing.
import type { EditorView } from "@codemirror/view";
import { joinQuotes } from "../services/task-follow";
import { T } from "../i18n";
import { platform } from "../platform";
import type { TalkView } from "../services/task-talks";
import { imeKey } from "./ime";
import type { TalkBlockHost } from "./talk-block";
import { attachUi } from "./talk-attach";
import { petRun } from "./talk-pet";

/** Follow-ups sent from boxes since Obsidian started: the key line shows until the first one, then only ⌨ stays. */
let used = 0;

const KEYS_SHORT = () => T("Enter 发送 · Shift+Enter 换行 · ↑ 到回答里挑句子 · Esc 回笔记", "Enter sends · Shift+Enter new line · ↑ pick from the answers · Esc back to the note");
const keysAll = () => [T("Enter 发送", "Enter: send"), T("Shift+Enter 换行", "Shift+Enter: new line"), T("Esc 回到笔记（打的字留着）", "Esc: back to the note (what you typed stays)"),
  T("↑（这一行空着时，或 Alt+↑）到回答里一句一句挑", "↑ (with this line empty, or Alt+↑): into the answers, to pick sentence by sentence"),
  T(`${platform.keyLabels.prev} / ${platform.keyLabels.next} 换一轮`, `${platform.keyLabels.prev} / ${platform.keyLabels.next}: another round`),
  T("Tab（这一行空着时）把选中的那一轮整个插入正文", "Tab (with this line empty): put the whole chosen round into the note"), T("📎 或打 [[ 带上笔记；图片可以粘贴；笔记、文字文件、图片都能拖进讨论框", "📎 or [[ puts a note on it; paste pictures; drop notes, text files and pictures on the box")].join("\n");

/** A short muted line under the ask line (why something was not sent). It goes with the next thing you type. */
export function say(dom: HTMLElement, text: string) { dom.querySelector<HTMLElement>(".tl-talk-say")?.setText(text); }


/** Builds the ask line into `box` (once). */
export function askLine(box: HTMLElement, view: EditorView, talk: number, host: TalkBlockHost) {
  const ask = box.createDiv({ cls: "tl-talk-ask" });
  ask.createDiv({ cls: "tl-talk-quote" });
  const chips = ask.createDiv({ cls: "tl-talk-pics" });
  const line = ask.createDiv({ cls: "tl-talk-line" });
  line.createSpan({ cls: "tl-talk-prompt", text: "↳" });
  const input = line.createEl("textarea", { cls: "tl-talk-input", attr: { rows: "1" } });
  if (!platform.touch) line.createSpan({ cls: "tl-talk-keyall", text: "⌨", attr: { "aria-label": keysAll() } });
  const sendBtn = line.createEl("button", { cls: "tl-talk-send", text: "↵", attr: { "aria-label": T("发送", "Send") } });
  // The corner of the lantern bunny (editor/talk-pet.ts); no room is kept when it is switched off
  line.createSpan({ cls: "tl-talk-pet", attr: { "aria-hidden": "true" } });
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
  input.addEventListener("paste", e => {
    const files = Array.from(e.clipboardData?.items ?? []).filter(i => i.kind === "file" && i.type.startsWith("image/")).map(i => i.getAsFile()).filter((f): f is File => !!f);
    if (!files.length) return;
    e.preventDefault(); void cards.addFiles(files);
  });
  input.addEventListener("keydown", e => {
    if (imeKey(e)) return; // an input method is still choosing: its keys are not ours
    const v = host.view(talk), empty = !input.value;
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
    else if (up) dom.querySelector<HTMLElement>(".tl-talk-body")?.focus({ preventScroll: true });
    else if (tab) petRun(view, dom.closest<HTMLElement>(".tl-talk") ?? dom, () => host.insert(view, talk));
    else if (esc) view.focus();
    else send();
  });
  sendBtn.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); send(); });
  // Asked for again from outside (the rounds were drawn again, a quote was set, a question came back to be edited)
  ask.addEventListener("tl-sync", () => { cards.draw(); fit(); });
  cards.draw(); fit();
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
  input.placeholder = v.asks ? T("补充信息…", "Tell AI more…") : busy ? T("继续追问…（可以先打下一句，排队发）", "Ask more… (type ahead: it is sent when this answer is back)") : platform.touch ? T("继续追问…", "Ask more…") : T("继续追问…（可粘贴图片、拖入笔记，📎 或 [[ 选笔记）", "Ask more… (paste pictures, drop notes, 📎 or [[ for a note)");
  // A question brought back to be edited is in the line now (only ever into an empty one)
  const draft = host.drafts.get(talk) ?? "";
  if (draft !== input.value && draft.trim() !== input.value.trim()) input.value = draft;
  const row = ask.querySelector<HTMLElement>(".tl-talk-quote");
  if (row) drawQuotes(row, talk, host);
  ask.dispatchEvent(new CustomEvent("tl-sync"));
}
