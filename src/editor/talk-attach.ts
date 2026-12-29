// What is put on the next question in a discussion box, as one row of small cards above the line (user, 12-18):
// pictures (pasted or dropped, at most 3), notes and text files (the paperclip, typing [[, a "+ name" offered for the notes
// this note links to, or dragged in; at most 3, each cut to its first 4000 characters). Each card has its ×.
// While something is dragged over the box the whole box lights up as the place to let go; outside the box Obsidian
// does what it always does. PDF and Word cannot go yet: the box says so before you let go.
import type { EditorView } from "@codemirror/view";
import { ATTACH_MAX, Attached, attachText, fileKind, tokensTaken, tokensWord } from "../context/attached";
import { T } from "../i18n";
import { isDoc } from "../papers/link";
import { lineIcon } from "./line-icon";
import type { TalkBlockHost } from "./talk-block";

const MAX_PICS = 3;
/** Discussions whose document you took off the question: it is not put on again. */
const noDoc = new Set<number>();
const ACCEPT = ".md,.markdown,.txt,image/png,image/jpeg,image/webp";
const NOT_YET = () => T("追问只能带笔记、文字文件和图片。整理 PDF：右下角 TeX 里的「整理资料…」", "Only notes, text files and pictures can go with a question. For PDFs: “Sort your sources…” under TeX at the bottom right");

/** The document it is about goes with every question, not only with the first (user 12-28): put on it once you write, × takes it off. */
function docAlong(talk: number, host: TalkBlockHost, input: HTMLTextAreaElement, add: (a: Attached) => void) {
  let asked = -1;
  return () => {
    const n = host.view(talk).rounds.length;
    if (asked === n || noDoc.has(talk) || !input.value.trim()) return;
    asked = n;
    void host.doc?.(talk).then(d => { if (d && !noDoc.has(talk) && input.isConnected && input.value.trim()) add(d); });
  };
}

/** The cards of one box, and the ways to add to them. */
export interface AttachUi { draw(): void; addFiles(files: File[]): Promise<void>; typed(): void }

export function attachUi(box: HTMLElement, row: HTMLElement, line: HTMLElement, input: HTMLTextAreaElement, view: EditorView, talk: number, host: TalkBlockHost,
  say: (text: string) => void, changed: () => void): AttachUi {
  const notes = host.notes, from = () => host.noteOf?.(view) || host.talkNote?.(talk) || "";
  const files = () => host.files.get(talk) ?? [];

  const add = (a: Attached | string | null) => {
    if (!a) { say(NOT_YET()); return; }
    if (typeof a === "string") { say(a); return; }
    const list = files();
    if (list.some(f => (f.path && f.path === a.path) || (f.name === a.name && f.text === a.text))) return;
    if (list.length >= ATTACH_MAX) { say(T(`最多带 ${ATTACH_MAX} 个文件：先点 × 去掉一个`, `At most ${ATTACH_MAX} files: take one off with × first`)); return; }
    host.files.set(talk, [...list, a]);
    say(a.cut ? T(`「${a.name}」太长，只带前 4000 字`, `"${a.name}" is long: only its first 4000 characters go`) : "");
    draw(); changed();
  };

  const card = (cls: string, title: string, off: () => void) => {
    const c = row.createSpan({ cls: "tl-talk-card " + cls, attr: { title } });
    const x = c.createSpan({ cls: "tl-talk-x", text: "×", attr: { "aria-label": T("不带这个了", "Do not send this") } });
    x.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); off(); draw(); changed(); });
    return c;
  };

  function draw() {
    row.empty();
    const pics = host.pics.get(talk) ?? [], list = files();
    pics.forEach((p, i) => {
      const c = card("is-pic", p.name + "\n" + T("只发你加的图。", "Only the pictures you added go.") + (host.view(talk).seen ? T("上文的图不再重发，用已读到的内容。", " The note's pictures are not sent again: what was read in them goes.") : ""), () => { const rest = pics.filter((_, k) => k !== i); if (rest.length) host.pics.set(talk, rest); else host.pics.delete(talk); });
      c.prepend(picture(p));
    });
    list.forEach((f, i) => {
      const c = card("is-file", f.name + (f.path && !isDoc(f.path) ? `\n${f.path}` : "") + (f.cut ? T("\n只带前 4000 字", "\nonly its first 4000 characters") : ""),
        () => { if (isDoc(f.path ?? "")) noDoc.add(talk); const rest = list.filter((_, k) => k !== i); if (rest.length) host.files.set(talk, rest); else host.files.delete(talk); });
      c.prepend(createSpan({ cls: "tl-talk-card-name", text: (f.name.length > 10 ? f.name.slice(0, 10) + "…" : f.name) }),
        createSpan({ cls: "tl-talk-card-cost", text: tokensWord(tokensTaken(f.text)) }));
      c.prepend(lineIcon("file-text"));
    });
    if (notes && list.length < ATTACH_MAX) linkRow(row, notes.linked(from(), 3).filter(n => !list.some(f => f.path === n.path)), path => void notes.readLink(path, from()).then(add));
  }

  const addFiles = async (list: File[]) => {
    for (const f of list) {
      const kind = fileKind(f.name, f.type);
      if (kind === "no") { say(NOT_YET()); continue; }
      if (kind === "text") { add(attachText(f.name, await f.text())); continue; }
      const pics = host.pics.get(talk) ?? [];
      if (pics.length >= MAX_PICS) { say(T("最多 3 张图", "At most 3 pictures")); continue; }
      const pic = await host.readPicture(f, f.name && f.name !== "image.png" ? f.name : T(`粘贴的图片 ${pics.length + 1}`, `pasted picture ${pics.length + 1}`));
      if (pic) host.pics.set(talk, [...pics, pic]);
    }
    draw(); changed();
  };

  // 相关笔记: found on this computer by what the discussion is about (its questions and what you are typing)
  const related = () => {
    if (!notes) return;
    const v = host.view(talk), words = [...v.rounds.map(r => r.request), v.live?.asking ?? "", input.value].join("\n");
    notes.related(from(), words, a => { add(a); input.focus(); });
  };
  clipButton(line, f => void addFiles(f), (e, pickFile) => { if (notes) notes.menu(e, pickFile, add, related); else pickFile(); }, related);

  dropZone(box, { addFiles, link: l => { if (notes) void notes.readLink(l, from()).then(add); }, links: !!notes, say });

  const withDoc = docAlong(talk, host, input, add);

  return {
    draw, addFiles,
    // "[[" typed in the line: Obsidian's own list of notes opens; the chosen one becomes a card
    typed: () => {
      withDoc();
      const at = input.selectionStart ?? input.value.length;
      if (!notes || input.value.slice(at - 2, at) !== "[[") return;
      input.value = input.value.slice(0, at - 2) + input.value.slice(at);
      input.setSelectionRange(at - 2, at - 2);
      host.drafts.set(talk, input.value);
      notes.pickNote(a => { add(a); input.focus(); });
    },
  };
}

interface DropOpts { addFiles: (files: File[]) => Promise<void>; link: (address: string) => void; links: boolean; say: (text: string) => void }

/** A file of the computer, or a note of Obsidian's file list. Selected words (a drawing among them) dragged by hand are neither. */
export const isFileDrag = (types: readonly string[]) => types.includes("Files") || types.includes("text/uri-list");

/** The whole box is where things are let go while something is dragged over it. */
function dropZone(box: HTMLElement, o: DropOpts) {
  const off = () => { box.removeClass("is-drop", "is-refuse"); delete box.dataset.drop; };
  box.addEventListener("dragover", e => {
    const dt = e.dataTransfer, types = Array.from(dt?.types ?? []);
    if (!dt || !(isFileDrag(types) || types.includes("text/plain"))) return;
    e.preventDefault(); e.stopPropagation();
    if (!isFileDrag(types)) { dt.dropEffect = "none"; return; }
    // What kind the files are shows before they are let go (their names only on the drop)
    const no = Array.from(dt.items).some(i => i.kind === "file" && !!i.type && !/^(image\/(png|jpeg|webp)|text\/)/.test(i.type));
    box.addClass("is-drop"); box.toggleClass("is-refuse", no);
    box.dataset.drop = no ? T("追问不能带 PDF、Word", "PDF and Word cannot go with a question") : T("松手，加到这次追问", "Let go to send it with this question");
    dt.dropEffect = no ? "none" : "copy";
  });
  box.addEventListener("dragleave", e => { const to = e.relatedTarget; if (!to || !("nodeType" in to) || !box.contains(to as Node)) off(); });
  box.addEventListener("drop", e => {
    const dt = e.dataTransfer;
    off();
    if (!dt) return;
    e.preventDefault(); e.stopPropagation();
    if (!isFileDrag(Array.from(dt.types))) return;
    if (dt.files.length) { void o.addFiles(Array.from(dt.files)); return; }
    // A note dragged from Obsidian's file list: its link or address, one per line
    const links = (dt.getData("text/uri-list") || dt.getData("text/plain")).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!o.links || !links.length) { o.say(NOT_YET()); return; }
    for (const l of links) o.link(l);
  });
}

/** One picture added: small, a click shows it big. */
function picture(p: { name: string; mime: string; data: string }): HTMLElement {
  const img = createEl("img", { cls: "tl-talk-pic", attr: { src: `data:${p.mime};base64,${p.data}`, alt: p.name } });
  img.draggable = false;
  img.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); img.toggleClass("is-big", !img.hasClass("is-big")); });
  return img;
}

/** The notes this note links to, offered faintly (shown only while you type in the line). */
function linkRow(row: HTMLElement, linked: { name: string; path: string }[], add: (path: string) => void) {
  for (const n of linked) {
    const s = row.createSpan({ cls: "tl-talk-sugg", text: "+ " + n.name, attr: { title: T("这篇笔记链接到它：点一下，跟这次追问一起发", "This note links to it: click to send it with this question") } });
    s.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); add(n.path); });
  }
}

/** The paperclip: a note of the vault (Obsidian's own list) or a file of this computer. */
function clipButton(line: HTMLElement, files: (f: File[]) => void, open: (e: MouseEvent, pickFile: () => void) => void, related: () => void) {
  const pickFile = createEl("input", { attr: { type: "file", accept: ACCEPT, multiple: "" } });
  pickFile.hide();
  pickFile.addEventListener("change", () => { files(Array.from(pickFile.files ?? [])); pickFile.value = ""; });
  const clip = createSpan({ cls: "tl-talk-clip", attr: { "aria-label": T("带上笔记、文字文件或图片（也可以粘贴图片、拖进来，或打 [[ 选笔记）", "Send a note, text file or picture with it (or paste pictures, drop files, or type [[ for a note)") } });
  clip.appendChild(lineIcon("paperclip"));
  line.querySelector(".tl-talk-send")?.before(clip, pickFile);
  clip.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); });
  clip.addEventListener("mousedown", e => e.preventDefault()); // (the line keeps the keyboard)
  clip.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); open(e, () => pickFile.click()); });
  clip.addEventListener("tl-related", related);
}
