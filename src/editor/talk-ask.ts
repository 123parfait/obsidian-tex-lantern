// The line to go on asking in, at the bottom of an open discussion: no box around it, an arrow to send, the three
// main keys said while you type in it (desktop; the rest behind ⌨, and none once you have used it a while),
// pictures pasted or dropped into it shown as chips above it with a line saying which pictures AI will get. Made
// once per discussion box: drawing the rounds again keeps what you typed and the pictures you added. "Copy" /
// "Put into note" belong to the answer, so they are drawn under it (actions()).
import type { EditorView } from "@codemirror/view";
import type { AskImage } from "../ai/provider";
import { T } from "../i18n";
import { platform } from "../platform";
import type { TalkView } from "../services/task-talks";
import type { TalkBlockHost } from "./talk-block";

/** Pictures added to a box and not sent yet (discussion → pictures). Gone with the note's discussions. */
const added = new Map<number, AskImage[]>();
const MAX_PICS = 3;
/** Follow-ups sent from boxes since Obsidian started: the key line shows until the first one, then only ⌨ stays. */
let used = 0;

/** The answer a discussion shows now (the round marked shown, else the newest). */
export const shownAnswer = (v: TalkView) => (v.rounds.find(r => r.shown) ?? v.rounds[v.rounds.length - 1])?.answer ?? "";

const KEYS_SHORT = () => T("Enter 发送 · Shift+Enter 换行 · Esc 返回", "Enter sends · Shift+Enter new line · Esc back");
const keysAll = () => [T("Enter 发送", "Enter: send"), T("Shift+Enter 换行", "Shift+Enter: new line"), T("Esc 回到笔记（打的字留着）", "Esc: back to the note (what you typed stays)"),
  T(`${platform.keyLabels.prev} / ${platform.keyLabels.next} 看别的轮次`, `${platform.keyLabels.prev} / ${platform.keyLabels.next}: other rounds`),
  T("Tab（这一行空着时）收下答案", "Tab (with this line empty): take the answer"), T("截图可以粘贴或拖进来，最多 3 张", "Paste or drop up to 3 pictures here")].join("\n");

/**
 * A follow-up typed while a round works waits for it (the same order as every request of one discussion):
 * "↳ question   queued ×" (× = do not ask it).
 */
export function queuedRow(body: HTMLElement, next: string, cancel: () => void) {
  body.querySelector(":scope > .tl-talk-queued")?.remove();
  const row = body.createDiv({ cls: "tl-talk-queued" });
  row.createSpan({ cls: "tl-talk-queued-q", text: "↳ " + (next.length > 80 ? next.slice(0, 80) + "…" : next) });
  row.createSpan({ cls: "tl-talk-queued-s", text: T("排队中", "queued") });
  const x = row.createSpan({ cls: "tl-talk-x", text: "×", attr: { "aria-label": T("不问了", "Do not ask it") } });
  x.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); cancel(); row.remove(); });
}

/** Which pictures AI gets with this question (said in full when you point at the count). */
const picsWord = (n: number) => T(`手动添加 ${n} 张`, `${n} added by you`);
const picsMore = (v: TalkView) => T("只发你加的这几张。", "Only the pictures you added go.") + (v.seen ? T("上文的图不再重发，用已读到的内容。", " The note's pictures are not sent again: what was read in them goes.") : "");

/** Builds the ask line into `dom` (once). */
export function askLine(dom: HTMLElement, view: EditorView, talk: number, host: TalkBlockHost) {
  const ask = dom.createDiv({ cls: "tl-talk-ask" });
  const chips = ask.createDiv({ cls: "tl-talk-pics" });
  const line = ask.createDiv({ cls: "tl-talk-line" });
  line.createSpan({ cls: "tl-talk-prompt", text: "↳" });
  const input = line.createEl("textarea", { cls: "tl-talk-input", attr: { rows: "1" } });
  if (!platform.touch) line.createSpan({ cls: "tl-talk-keyall", text: "⌨", attr: { "aria-label": keysAll() } });
  const sendBtn = line.createEl("button", { cls: "tl-talk-send", text: "↵", attr: { "aria-label": T("发送", "Send") } });
  if (!platform.touch && !used) ask.createDiv({ cls: "tl-talk-keys", text: KEYS_SHORT() });
  input.value = host.drafts.get(talk) ?? "";

  const fit = () => {
    input.rows = Math.min(6, Math.max(1, input.value.split("\n").length));
    sendBtn.toggleClass("has-text", !!input.value.trim() || !!added.get(talk)?.length);
  };
  const drawPics = () => {
    chips.empty();
    const list = added.get(talk) ?? [];
    if (!list.length) return;
    // One small line: the thumbnails (tap one to see it big), how many, × takes them all off
    for (const p of list) {
      const img = chips.createEl("img", { cls: "tl-talk-pic", attr: { src: `data:${p.mime};base64,${p.data}`, alt: p.name } });
      img.draggable = false;
      img.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); img.toggleClass("is-big", !img.hasClass("is-big")); });
    }
    chips.createSpan({ text: picsWord(list.length), attr: { "aria-label": picsMore(host.view(talk)) } });
    const x = chips.createSpan({ cls: "tl-talk-x", text: "×", attr: { "aria-label": T("去掉这些图", "Remove these pictures") } });
    x.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); added.delete(talk); drawPics(); fit(); });
  };
  const addFiles = async (files: Iterable<File>) => {
    for (const f of files) {
      const list = added.get(talk) ?? [];
      if (list.length >= MAX_PICS || !f.type.startsWith("image/")) continue;
      const pic = await host.readPicture(f, f.name && f.name !== "image.png" ? f.name : T(`粘贴的图片 ${list.length + 1}`, `pasted picture ${list.length + 1}`));
      if (pic) { list.push(pic); added.set(talk, list); }
    }
    drawPics(); fit();
  };
  const send = () => {
    const pics = added.get(talk);
    if (!host.followUp(view, talk, input.value, pics?.length ? [...pics] : undefined)) return;
    used++;
    dom.querySelector(".tl-talk-keys")?.remove();
    const next = host.queued(talk), body = dom.querySelector<HTMLElement>(".tl-talk-body");
    if (next && body) queuedRow(body, next, () => host.unqueue(talk));
    input.value = ""; host.drafts.delete(talk); added.delete(talk); drawPics(); fit();
  };

  input.addEventListener("input", () => { host.drafts.set(talk, input.value); fit(); });
  input.addEventListener("paste", e => {
    const files = Array.from(e.clipboardData?.items ?? []).filter(i => i.kind === "file" && i.type.startsWith("image/")).map(i => i.getAsFile()).filter((f): f is File => !!f);
    if (!files.length) return;
    e.preventDefault(); void addFiles(files);
  });
  ask.addEventListener("dragover", e => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); e.stopPropagation(); ask.addClass("is-drop"); } });
  ask.addEventListener("dragleave", () => ask.removeClass("is-drop"));
  ask.addEventListener("drop", e => {
    ask.removeClass("is-drop");
    if (!e.dataTransfer?.files.length) return;
    e.preventDefault(); e.stopPropagation(); void addFiles(Array.from(e.dataTransfer.files));
  });
  input.addEventListener("keydown", e => {
    if (e.isComposing) return; // an input method is still choosing: its Enter is not ours
    const v = host.view(talk);
    const enter = e.key === "Enter" && !e.shiftKey && !platform.touch, esc = e.key === "Escape";
    const tab = e.key === "Tab" && !e.shiftKey && !input.value.trim() && !v.live?.asked;
    const step = e.altKey && (e.key === "[" || e.key === "]" || e.code === "BracketLeft" || e.code === "BracketRight");
    if (!enter && !esc && !tab && !step) return;
    e.preventDefault(); e.stopPropagation();
    if (step) host.step(talk, e.key === "[" || e.code === "BracketLeft" ? -1 : 1);
    else if (tab) host.insert(view, talk);
    else if (esc) view.focus();
    else send();
  });
  sendBtn.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); send(); });
  drawPics(); fit();
}

/** What changes with the state of the discussion: the words in the empty line. */
export function askState(dom: HTMLElement, v: TalkView) {
  const input = dom.querySelector<HTMLTextAreaElement>(".tl-talk-input");
  if (!input) return;
  input.placeholder = v.live?.asked ? T("补充信息…", "Tell AI more…") : T("继续追问…", "Ask more…");
}

/** Copy / Put into note, under the answer they act on. */
export function actions(row: HTMLElement, view: EditorView, talk: number, host: TalkBlockHost) {
  const button = (text: string, cls: string, run: (b: HTMLElement) => void) => {
    const b = row.createEl("button", { cls, text });
    b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); run(b); });
  };
  button(T("复制", "Copy"), "tl-talk-copy", b => {
    void navigator.clipboard?.writeText(shownAnswer(host.view(talk)));
    b.setText(T("已复制", "Copied"));
    window.setTimeout(() => b.setText(T("复制", "Copy")), 1200);
  });
  button(T("插入正文", "Put into note"), "tl-talk-insert", () => { host.insert(view, talk); });
}
