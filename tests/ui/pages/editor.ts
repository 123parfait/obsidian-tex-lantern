import "./poly";
import { usePlatform } from "../../../src/platform";
import { mobile } from "../../../src/platform/mobile";
if (/phone=1/.test(location.search)) usePlatform(mobile);
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, undo } from "@codemirror/commands";
import { askBox, askBoxField, type AskRequest } from "../../../src/editor/ask-box";
import { lantern, openLantern } from "../../../src/editor/lantern";
import { selBar, openSelBar, selActs } from "../../../src/editor/sel-bar";
import { openTidy } from "../../../src/ui/tidy-modal";
import { fakeObsidianApp } from "obsidian";
import { boxText } from "../../../src/editor/ask-box";
import { keyFacts, keyOwner } from "../../../src/editor/key-route";

const sent: AskRequest[] = [];
let taught = false, on = true;
const cmds: string[] = [];
let tabs = 0;
const free = (v: EditorView) => keyOwner(keyFacts(v, true)) === "ghost";
const exts = [history(), keymap.of([{ key: "Alt-/", run: v => free(v) && (openSelBar(v) || openLantern(v)) }, { key: "Tab", run: v => free(v) && (tabs++, true) }, ...defaultKeymap, ...historyKeymap]),
  askBox({ trigger: () => ";;", noteOf: () => "a.md", send: (_v, r) => { sent.push(r); return true; }, refLabel: () => "参考：只有你的问题" }),
  lantern({ on: () => on, can: () => true, taught: () => taught, teach: () => { taught = true; }, command: id => { cmds.push(id); return false; } }),
  selBar({ on: () => on, can: () => true, tidy: (v, f, t) => openTidy(fakeObsidianApp, v, f, t) }), EditorView.lineWrapping];
const mk = (doc: string, cur: number) => EditorState.create({ doc, selection: { anchor: cur }, extensions: exts });
const view = new EditorView({ state: mk("", 0), parent: document.getElementById("ed")! });
(window as any).lab = {
  set(doc: string, cur?: number) { view.setState(mk(doc, cur ?? doc.length)); view.focus(); },
  doc: () => view.state.doc.toString(),
  cur: () => view.state.selection.main.head,
  lantern: () => !!document.querySelector(".tl-lantern"),
  hint: () => document.querySelector(".tl-lantern-hint")?.textContent ?? null,
  menu: () => { const m = document.querySelector(".tl-lmenu"); return m ? { active: m.querySelector(".is-active")?.textContent?.trim(), card: document.querySelector(".tl-lmenu-how")?.textContent, focused: document.activeElement === m } : null; },
  icon: () => { const r = document.querySelector(".tl-lantern-icon")?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; },
  item: (id: string) => { const r = document.querySelector(`.tl-lmenu-item[data-id="${id}"]`)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; },
  lineTop: () => (view.contentDOM.querySelector(".cm-line:last-child") as HTMLElement).getBoundingClientRect().top,
  box: () => { const b = view.state.field(askBoxField, false); return b ? { pos: b.pos, deep: b.deep } : null; },
  taught: () => taught, setTaught: (v: boolean) => { taught = v; }, setOn: (v: boolean) => { on = v; },
  undo: () => undo(view),
  sel: () => { const m = view.state.selection.main; return [m.from, m.to]; },
  select: (a: number, b: number) => { view.dispatch({ selection: { anchor: a, head: b } }); view.focus(); },
  bar: () => { const b = document.querySelector(".tl-selbar"); return b ? { btns: [...b.querySelectorAll(".tl-selbar-btn")].map(e => e.textContent), focus: document.activeElement?.classList.contains("tl-selbar-btn") ? document.activeElement.textContent : null, card: b.querySelector(".tl-selbar-card")?.textContent ?? "" } : null; },
  btn: (label: string) => { const e = [...document.querySelectorAll(".tl-selbar-btn")].find(x => x.textContent === label); const r = e?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; },
  barBox: () => { const r = document.querySelector(".tl-selbar-row")?.getBoundingClientRect(); return r ? [r.top, r.bottom] : null; },
  charAt: (pos: number) => { const c = view.coordsAtPos(pos); return c ? [c.left, (c.top + c.bottom) / 2, c.top] : null; },
  boxText: () => boxText(view),
  acts: () => selActs(view).map(a => (a.button.ai ? "✦ " + a.button.label : a.button.tag)), act: (i: number) => selActs(view)[i].run(),
  ask: () => openSelBar(view, true) || openLantern(view, true),
  menuBox: () => { const m = document.querySelector(".tl-lmenu")?.getBoundingClientRect(), c = document.querySelector(".tl-lmenu-card")?.getBoundingClientRect(); return m ? { m: [m.left, m.top, m.right, m.bottom], c: c ? [c.left, c.top, c.right, c.bottom] : null, w: innerWidth, h: innerHeight } : null; },
  barRect: () => { const r = document.querySelector(".tl-selbar")?.getBoundingClientRect(); return r ? [r.left, r.top, r.right, r.bottom, innerWidth] : null; },
  boxBtn: (cls: string) => { const r = document.querySelector((document.querySelector(".tl-comp-row") ? ".tl-comp-" : ".tl-askbox-") + ({ send: "go", esc: "x" } as Record<string, string>)[cls])?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; },
  boxLabels: () => document.querySelector(".tl-comp-row") ? [...document.querySelectorAll(".tl-comp-row > *")].map(e => e.className.split(" ").pop()) : [document.querySelector(".tl-askbox-x")?.textContent, document.querySelector(".tl-askbox-go")?.textContent],
  sent: () => sent.map(r => r.text),
  tabs: () => tabs, active: () => document.activeElement?.className ?? "",
  boxSel: () => view.state.field(askBoxField, false)?.sel ?? null, focused: () => view.hasFocus, cmds: () => cmds.slice(),
};
