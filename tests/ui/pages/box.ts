import "./poly";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, undoDepth } from "@codemirror/commands";
import { askBox, askBoxField, boxText, boxNoteSwitched, type AskRequest } from "../../../src/editor/ask-box";

const docs: string[] = [];          // every state the note ever had (what autosave could have written)
const sent: AskRequest[] = [];
let trigger = ";;";
let note = "a.md";
const host = {
  trigger: () => trigger,
  noteOf: () => note,
  send: (_v: EditorView, r: AskRequest) => { sent.push(r); return true as const; },
  refLabel: (_s: unknown, _p: number, scope?: string, _sel?: unknown, found = 0) => "笔记范围：" + ({ auto: "", note: "", folder: "这个文件夹 · ", vault: "整个笔记库 · " } as any)[scope ?? "auto"] + "这一篇" + (found ? ` + ${found} 段` : "") + "\n这一篇 12 字\n会带上：标题",
  scopes: () => ["auto", "note", "folder", "vault"].map(s => ({ scope: s as any, label: ({ auto: "自动", note: "这一篇", folder: "这个文件夹", vault: "整个笔记库" } as any)[s], hint: "" })),
  showSent: (_v: EditorView, r: AskRequest, back?: () => void) => { shown.push(r); back?.(); }, // (its window opens and closes at once)
};
const shown: AskRequest[] = [];
const exts = [history(), keymap.of([...defaultKeymap, ...historyKeymap]), askBox(host), EditorView.lineWrapping,
  EditorView.updateListener.of(u => { if (u.docChanged) docs.push(u.state.doc.toString()); })];
const mk = (doc: string, cur: number) => EditorState.create({ doc, selection: { anchor: cur }, extensions: exts });
const view = new EditorView({ state: mk("", 0), parent: document.getElementById("ed")! });
(window as any).lab = {
  /** So many papers can be searched (the sources of ask-sources.ts), and one note is found that the question names. */
  papers(n: number) {
    const list = Array.from({ length: n }, (_, i) => ({ path: `卡片/${i + 1}.md`, name: `Smith ${2000 + i}`, title: `Cups and lids, part ${i + 1}` }));
    Object.assign(host, { papers: () => ({ most: 12, list }),
      find: async (_s: unknown, q: string) => (q.includes("手冲记录") ? [{ key: "手冲记录.md#", path: "手冲记录.md", name: "手冲记录", heading: "", text: "19.8%", snippet: "19.8%", terms: [], named: true }] : []) });
  },
  set(doc: string, cur?: number) { view.setState(mk(doc, cur ?? doc.length)); docs.length = 0; docs.push(doc); sent.length = 0; view.focus(); },
  doc: () => view.state.doc.toString(),
  cur: () => view.state.selection.main.head,
  docs: () => docs.slice(),
  sent: () => sent.slice(),
  box: () => { const b = view.state.field(askBoxField, false); return b ? { pos: b.pos, deep: b.deep, typed: b.typed, text: boxText(view), focused: document.activeElement?.classList.contains("tl-askbox-input") ?? false, mode: document.querySelector(".tl-askbox-mode")?.textContent, back: document.querySelector(".tl-askbox-back")?.textContent, say: document.querySelector(".tl-askbox-say")?.textContent } : null; },
  undoDepth: () => undoDepth(view.state),
  trigger: (t: string) => { trigger = t; },
  focusBody: () => view.focus(),
  switchNote(doc: string) { boxNoteSwitched(view); note = note === "a.md" ? "b.md" : "a.md"; view.setState(mk(doc, doc.length)); view.focus(); },
  paste(text: string) { const dt = new DataTransfer(); dt.setData("text/plain", text); view.contentDOM.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); },
  composing: () => view.composing,
  active: () => document.activeElement?.className,
  shown: () => shown.slice(),
  q: (sel: string) => [...document.querySelectorAll(sel)].map(e => e.textContent),
  focusCls: () => (document.activeElement as HTMLElement | null)?.className ?? "",
  rect: (sel: string) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2, top: r.top, h: r.height } : null; },
  lineRect: (n: number) => { const l = view.contentDOM.querySelectorAll(".cm-line")[n] as HTMLElement | undefined; const r = l?.getBoundingClientRect(); return r ? { x: r.x + 40, y: r.y + r.height / 2, top: r.top, h: r.height } : null; },
  lineCount: () => view.contentDOM.querySelectorAll(".cm-line").length,
  menu: () => [...document.querySelectorAll(".menu .menu-item")].map(e => e.textContent),
};
