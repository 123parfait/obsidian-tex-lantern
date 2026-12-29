// AI 痕迹 (spec v0.9 T5): which words in a note AI wrote in, and where they came from. It is never shown unless you ask
// (command 「查看 AI 痕迹」): the note looks like your own note. When shown, one line above the note:
//   「AI 痕迹  待核对 4  全部 7  ↑ ↓  ×」   (counts only, never a percentage)
// 待核对 (the default) tints what AI wrote and you did not check yet with faint purple; 全部 also underlines what you
// checked. A click on a trace opens a small card: AI 插入 / AI 改写 and the date, what was asked, 查看讨论, 对照原文
// (a rewrite whose old text you chose to keep), ✓ 已核对. Words you rewrite yourself are never marked (the anchors,
// editor/anchor-field.ts, split around them). Only drawn on screen: nothing of it is in the .md.
// Every write of AI into a note says so with the aiWrote annotation; the service (services/traces.ts) keeps the record.
import { inBreaks } from "./table-range";
import { Annotation, EditorState, type Extension, type Range, StateEffect, StateField, type Transaction } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, type Panel, type Tooltip, ViewPlugin, type ViewUpdate, showPanel, showTooltip } from "@codemirror/view";
import { Menu } from "obsidian";
import { T } from "../i18n";
import { platform } from "../platform";
import { anchorsIn, setAnchors } from "./anchor-field";
import { pressMenu } from "./press";

/** Said by whatever writes AI's words into a note. parts: where AI's words are in the new text (default: all inserted text). */
/** `key`: the kept record of the discussion, for one not open now (an answer put in from 以前的). */
export interface AiWrite { task?: number; talk?: number; key?: string; round?: number; kind: "insert" | "rewrite"; parts?: [number, number][]; before?: string; /** What changed, in a few words (a table, a flowchart). */ did?: string }
export const aiWrote = Annotation.define<AiWrite>();
/** The anchors of traces are named so (anchor-field.ts holds every kind of anchor). */
export const TRACE = "ai:";

/** A trace found in several places: where each could be, and the other pieces (found for sure; null = this one). */
export interface UnsureTrace { id: string; request: string; at: (readonly [number, number])[]; parts: ((readonly [number, number]) | null)[] }
export interface TraceInfo { kind: "insert" | "rewrite"; at: number; request: string; talk: "ok" | "gone" | "missing" | "none"; checked: boolean; before?: string }
export interface TraceHost {
  /** May what AI writes into this note be kept (the setting is on, AI is not off there)? */
  may(state: EditorState): boolean;
  /** AI wrote in: its anchor `id` is in the note already (added with the write, so one undo takes both). */
  wrote(view: EditorView, w: AiWrite, id: string, before?: Transaction): void;
  moved(view: EditorView): void;
  restore(view: EditorView): void;
  info(id: string): TraceInfo | null;
  check(view: EditorView, id: string, on: boolean): void;
  openTalk(view: EditorView, id: string): void;
  /** 位置不确定: traces of this note found in several places. */
  unsure(view: EditorView): UnsureTrace[];
  /** 指出是哪一处: this place is it. */
  pointAt(view: EditorView, id: string, at: readonly [number, number]): void;
}

interface Shown { all: boolean; card: { id: string; pos: number; compare?: boolean } | null }
const setShown = StateEffect.define<Shown | null>();
/** Something about the traces changed outside the note (one checked): drawn again. */
export const traceRedraw = StateEffect.define<null>();
export const traceShown = StateField.define<Shown | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(setShown)) return e.value;
    return v?.card && tr.docChanged ? { ...v, card: { ...v.card, pos: tr.changes.mapPos(v.card.pos) } } : v;
  },
  provide: f => [showPanel.from(f, v => (v ? bar : null)), showTooltip.from(f, v => (v?.card ? card(v.card) : null))],
});

let host: TraceHost | null = null;
const newId = () => `a${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

/** The traces of this note that can be drawn: id → parts (only those found for sure: never a guess). */
function traces(state: EditorState, all: boolean): { id: string; parts: (readonly [number, number])[]; checked: boolean }[] {
  const out = [];
  for (const a of anchorsIn(state).values()) {
    if (!a.id.startsWith(TRACE)) continue;
    const id = a.id.slice(TRACE.length), info = host?.info(id);
    if (!info || (info.checked && !all)) continue;
    out.push({ id, parts: a.parts.filter(p => p[1] > p[0]), checked: info.checked });
  }
  return out.filter(t => t.parts.length).sort((x, y) => x.parts[0][0] - y.parts[0][0]);
}

/** Where AI's words stand that you have not marked 已核对. */
export const unchecked = (state: EditorState) => traces(state, false).flatMap(t => t.parts);

function decos(state: EditorState): DecorationSet {
  const v = state.field(traceShown, false);
  if (!v) return Decoration.none;
  const out: Range<Decoration>[] = [];
  for (const t of traces(state, v.all)) for (const [a, b] of t.parts) out.push(Decoration.mark({ class: "tl-trace" + (t.checked ? " is-checked" : ""), attributes: { "data-tl-ai": t.id } }).range(a, b));
  return Decoration.set(out, true);
}

/** Show or hide the traces of this note (the command). */
export function toggleTraces(view: EditorView, on?: boolean) {
  const now = !!view.state.field(traceShown, false), next = on ?? !now;
  if (next !== now) view.dispatch({ effects: setShown.of(next ? { all: false, card: null } : null) });
}

/** ↑ / ↓ on the bar: the trace before or after the cursor. */
function jump(view: EditorView, dir: 1 | -1) {
  const v = view.state.field(traceShown, false);
  if (!v) return;
  const here = view.state.selection.main.head, starts = traces(view.state, v.all).map(t => t.parts[0][0]);
  const to = dir > 0 ? starts.find(p => p > here) ?? starts[0] : [...starts].reverse().find(p => p < here) ?? starts[starts.length - 1];
  if (to !== undefined) view.dispatch({ selection: { anchor: to }, scrollIntoView: true });
  view.focus();
}

function bar(view: EditorView): Panel {
  const dom = createDiv({ cls: "tl-trace-bar" });
  const fill = (state: EditorState) => {
    const v = state.field(traceShown, false);
    if (!v) return;
    dom.empty();
    const todo = traces(state, false).length, all = traces(state, true).length;
    dom.createSpan({ cls: "tl-trace-title", text: T("AI 痕迹", "AI traces") });
    const b = (cls: string, text: string, run: () => void, label = text, menu = false) => {
      const el = dom.createSpan({ cls: "tl-trace-b " + cls, text, attr: { role: "button", "aria-label": label } });
      if (menu) pressMenu(el, run); else el.addEventListener("mousedown", e => { e.preventDefault(); run(); });
    };
    b(v.all ? "" : "is-on", T(`待核对 ${todo}`, `To check ${todo}`), () => view.dispatch({ effects: setShown.of({ all: false, card: null }) }));
    b(v.all ? "is-on" : "", T(`全部 ${all}`, `All ${all}`), () => view.dispatch({ effects: setShown.of({ all: true, card: null }) }));
    const maybe = host?.unsure(view) ?? [];
    if (maybe.length) b("is-unsure", T(`位置不确定 ${maybe.length}`, `Unsure ${maybe.length}`), () => pickUnsure(view, dom), T("这些痕迹在笔记里有几处一样的文字：指出是哪一处", "These traces match several places: point at the right one"), true);
    b("is-step", "↑", () => jump(view, -1), T("上一处", "Previous"));
    b("is-step", "↓", () => jump(view, 1), T("下一处", "Next"));
    dom.createSpan({ cls: "tl-trace-gap" });
    b("is-x", "×", () => toggleTraces(view, false), T("关闭", "Close"));
  };
  fill(view.state);
  return { dom, top: true, update: (u: ViewUpdate) => fill(u.state) };
}

/** 位置不确定 → which trace (a menu), then its places one by one, selected in the note: 就是这一处 / 下一处. */
function pickUnsure(view: EditorView, from: HTMLElement) {
  const list = host?.unsure(view) ?? [];
  const m = new Menu();
  for (const t of list) m.addItem(i => i.setTitle(t.request || T("（没写要求）", "(no request)")).onClick(() => window.setTimeout(() => placeOne(view, t, 0), 0)));
  const r = from.getBoundingClientRect();
  m.showAtPosition({ x: r.left, y: r.bottom + 2 });
}
function placeOne(view: EditorView, t: UnsureTrace, i: number) {
  const at = t.at[i];
  if (!at) return;
  view.dispatch({ selection: { anchor: at[0], head: at[1] }, scrollIntoView: true });
  view.requestMeasure({ read: () => view.coordsAtPos(at[1]), write: c => {
    const m = new Menu();
    m.addItem(x => x.setTitle(T(`就是这一处（${i + 1}/${t.at.length}）`, `This is it (${i + 1}/${t.at.length})`)).onClick(() => { host?.pointAt(view, t.id, at); view.focus(); }));
    if (t.at.length > 1) m.addItem(x => x.setTitle(T("下一处", "Next place")).onClick(() => window.setTimeout(() => placeOne(view, t, (i + 1) % t.at.length), 0)));
    m.addItem(x => x.setTitle(T("先不管", "Not now")).onClick(() => view.focus()));
    m.showAtPosition({ x: c?.left ?? 0, y: (c?.bottom ?? 0) + 4 });
  } });
}

const day = (ms: number) => { const d = new Date(ms); return T(`${d.getMonth() + 1}月${d.getDate()}日`, d.toLocaleDateString("en", { month: "short", day: "numeric" })); };

function card(c: { id: string; pos: number; compare?: boolean }): Tooltip {
  return {
    pos: c.pos, above: false, create: view => {
      const dom = createDiv({ cls: "tl-trace-card" }), info = host?.info(c.id);
      if (!info) return { dom };
      dom.createDiv({ cls: "tl-trace-kind", text: `${info.kind === "rewrite" ? T("AI 改写", "AI rewrite") : T("AI 插入", "AI insert")} · ${day(info.at)}` });
      if (info.request) dom.createDiv({ cls: "tl-trace-req", text: T("当时的要求：", "Asked: ") + info.request });
      if (info.talk === "gone") dom.createDiv({ cls: "tl-trace-note", text: T("原讨论已删除", "The discussion was deleted") });
      if (info.talk === "missing") dom.createDiv({ cls: "tl-trace-note", text: T("暂未找到原讨论", "The discussion is not here (yet)") });
      if (c.compare && info.before !== undefined) {
        const cmp = dom.createDiv({ cls: "tl-trace-cmp" }), now = traceText(view.state, c.id);
        cmp.createDiv({ cls: "tl-trace-cmp-k", text: T("原文", "Before") }); cmp.createDiv({ cls: "tl-trace-cmp-old", text: info.before });
        cmp.createDiv({ cls: "tl-trace-cmp-k", text: T("修改后", "After") }); cmp.createDiv({ cls: "tl-trace-cmp-new", text: now });
      }
      const acts = dom.createDiv({ cls: "tl-trace-acts" });
      const b = (text: string, run: () => void, cls = "") => { const el = acts.createEl("button", { cls: "tl-trace-act " + cls, text }); el.addEventListener("mousedown", e => { e.preventDefault(); run(); }); };
      if (info.talk === "ok") b(T("查看讨论", "Open discussion"), () => host?.openTalk(view, c.id));
      if (info.kind === "rewrite" && info.before !== undefined) b(c.compare ? T("收起对照", "Hide") : T("对照原文", "Compare"), () => view.dispatch({ effects: setShown.of({ ...view.state.field(traceShown)!, card: { ...c, compare: !c.compare } }) }));
      b(info.checked ? T("取消核对", "Not checked") : T("✓ 已核对", "✓ Checked"), () => { host?.check(view, c.id, !info.checked); view.dispatch({ effects: setShown.of({ ...view.state.field(traceShown)!, card: null }) }); }, info.checked ? "" : "mod-cta");
      return { dom };
    },
  };
}

/** The words of a trace as they stand now. */
export const traceText = (state: EditorState, id: string) => (anchorsIn(state).get(TRACE + id)?.parts ?? []).map(([a, b]) => state.sliceDoc(a, b)).join(" … ");

/** The traces: what is drawn when shown, the card, and the records kept as AI writes and as you edit. */
export function traceMarks(h: TraceHost): Extension {
  host = h;
  return [
    traceShown,
    // the anchor of what AI wrote comes with the write itself: one undo takes both, a redo brings both back
    EditorState.transactionExtender.of(tr => {
      const w = tr.annotation(aiWrote);
      if (!w || !tr.docChanged || !h.may(tr.startState)) return null;
      // Another part of the editor filtered this step (CodeMirror extends it again then): it has its anchor already
      if (tr.effects.some(e => e.is(setAnchors) && e.value.some(x => x.id.startsWith(TRACE)))) return null;
      const parts: [number, number][] = [];
      if (w.parts) parts.push(...w.parts.filter(([a, b]) => b > a));
      else tr.changes.iterChangedRanges((_a, _b, from, to) => { if (to > from) parts.push(inBreaks(tr.newDoc, from, to)); });
      return parts.length ? { effects: setAnchors.of([{ id: TRACE + newId(), parts }]) } : null;
    }),
    ViewPlugin.define(view => {
      window.setTimeout(() => { if (view.dom.isConnected) h.restore(view); }, 0);
      return {
        decorations: decos(view.state),
        update(u: ViewUpdate) {
          for (const tr of u.transactions) {
            const w = tr.annotation(aiWrote);
            if (!w) continue;
            const had = anchorsIn(tr.startState);
            for (const id of anchorsIn(tr.state).keys()) if (id.startsWith(TRACE) && !had.has(id)) h.wrote(view, w, id.slice(TRACE.length), tr);
          }
          if (u.docChanged) h.moved(view);
          if (u.docChanged || u.transactions.some(t => t.effects.some(e => e.is(setShown) || e.is(traceRedraw))) || u.startState.field(traceShown, false) !== u.state.field(traceShown, false) || anchorsIn(u.startState) !== anchorsIn(u.state)) this.decorations = decos(u.state);
        },
      };
    }, { decorations: p => p.decorations }),
    EditorView.domEventHandlers({
      mousedown: (e, view) => {
        const v = view.state.field(traceShown, false), el = (e.target as HTMLElement).closest?.("[data-tl-ai]");
        if (!v || !el || (e.target as HTMLElement).closest(".tl-trace-card")) return false;
        const pos = view.posAtDOM(el);
        view.dispatch({ effects: setShown.of({ ...v, card: { id: el.getAttribute("data-tl-ai") ?? "", pos } }) });
        return platform.touch; // a tap only opens the card; with a mouse the cursor goes there too
      },
    }),
  ];
}
