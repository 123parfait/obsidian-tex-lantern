// A stand-in editor for the AI task tests: the real task service, gray-text field, key handlers, selection guard and
// editor watch, on a real CodeMirror state with undo history. The AI is answered by hand (sent[i].ok / .no).
import { EditorState, Transaction, TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { history, undo } from "@codemirror/commands";
import { fakeApp } from "./fake-app";
import { makeGhostField } from "../src/editor/ghost-field";
import { foldTalk, talkBlocks, talkUi, talkUiExt } from "../src/editor/talk-ui";
import { takeUndo } from "../src/editor/task-undo";
import { makeKeymap } from "../src/editor/keys";
import { attachPreview } from "../src/editor/widget";
import { closedTask, taskMarks, taskRev } from "../src/editor/task-marks";
import { talkAnchors } from "../src/editor/talk-anchors";
import { TaskWatch, taskDecorations } from "../src/editor/task-view";
import { makeSelGuard, selHold, selTarget } from "../src/editor/sel-guard";
import { EditorView as RealView, keymap } from "@codemirror/view";
import { EditorSelection } from "@codemirror/state";
import { redo } from "@codemirror/commands";
import { TaskService } from "../src/services/task-service";
import type { AskHow } from "../src/ai/client";
import type { AskImage } from "../src/ai/provider";
import type { Embed } from "../src/context/images";
import type { Suggestion } from "../src/core";

const gl = globalThis as unknown as Record<string, unknown>;
gl.activeDocument ??= { querySelector: () => null };
export const tick = () => new Promise<void>(r => setTimeout(r, 0));

export interface Sent { prompt: string; how: AskHow; ok(t: string): void; no(e: Error): void; stopped: number }

export function setup() {
  const app = fakeApp();
  const s = app.settings;
  s.aiConsent = true; s.aiReady = true; s.aiBackend = "claude"; s.aiBudget = "save";
  (app.service as unknown as { d: { aiAskOn: () => boolean } }).d.aiAskOn = () => true;
  const sent: Sent[] = [];
  const failures: string[] = [];
  /** AI may be asked (a test turns it off to stand for "AI switched off in the settings meanwhile"). */
  const may = { ask: true };
  const paths = new Map<object, string>();
  /** Pictures as the tests want them: whether the AI sees them, which files can be read, what was loaded. */
  const pic = { sees: undefined as boolean | undefined, tokens: null as number | null, loads: [] as string[][], refused: 0 };
  /** The history file of the deep discussions, as written (null = never written; "" = removed). */
  const hist = { text: null as string | null, writes: 0 };
  const tasks = new TaskService({
    historyIo: { read: async () => hist.text, write: async t => { hist.text = t; hist.writes++; } },
    loadPictures: async (_note: string, embeds: readonly Embed[]): Promise<AskImage[]> => {
      pic.loads.push(embeds.map(x => x.link));
      return embeds.filter(x => !x.link.includes("missing") && x.kind !== "other").map(x => ({ name: x.link, mime: `image/${x.kind}` as AskImage["mime"], data: "AAAA" }));
    },
    seesPictures: () => pic.sees, cannotSee: () => { pic.sees = false; pic.refused++; }, pictureTokens: () => pic.tokens,
    settings: () => s, saveSoon() {}, styleNote: () => "", mayAsk: () => may.ask, aiOn: () => true, failure: c => { failures.push(c); },
    ask: (prompt, how) => new Promise<string>((ok, no) => { const x: Sent = { prompt, how, ok, no, stopped: 0 }; how.onStop?.(() => { x.stopped++; no(new Error("cancelled")); }); sent.push(x); }),
    noteOf: state => paths.get(state.facet(noteKey)) ?? "",
    preview: (state, items) => attachPreview(state, items),
  });
  const taken: Suggestion[] = [];
  const plugin = {
    settings: s, tasks,
    shown: (x: Suggestion) => app.service.shown(x),
    compute: (st: EditorState) => {
      const head = st.selection.main.head, line = st.doc.lineAt(head);
      return tasks.sendLine(st, app.service.candidates({ textBefore: st.doc.sliceString(0, head), lineBefore: line.text.slice(0, head - line.from), lineAfter: line.text.slice(head - line.from), nextLine: null, pos: head, scene: "" }));
    },
    taskGhost: (st: EditorState) => tasks.ghost(st),
    aiAsk: (v: EditorView, from: number, request: string, auto = false, deep = false, pics?: "once" | "always" | "none") => { tasks.send(v, from, request, deep, auto, pics); },
    acceptNow: (_v: EditorView) => false, dismissNow: (_v: EditorView) => false, taskDo: (_v: EditorView, _what: "prev" | "next") => false,
    habits: { pick() {}, skip: () => false, d: { short: {} } }, sceneOf: () => "", noteAccepted: (x: Suggestion) => { taken.push(x); }, watchEdit() {}, saveNow: async () => {},
    cancelAi() {}, aiSuggest: async () => {}, aiAcceptedAt: 0,
  };
  const field = makeGhostField(plugin as never);
  const keys = makeKeymap(plugin as never, field); // sets acceptNow (Tab) and dismissNow (Esc)
  const host = { get: (id: number) => tasks.board.get(id), attach: (v: EditorView) => tasks.attach(v), detach: (v: EditorView) => tasks.detach(v), seen: (m: Parameters<TaskService["seen"]>[0], d: Parameters<TaskService["seen"]>[1]) => tasks.seen(m, d),
    lost: (ids: number[], v: EditorView) => tasks.lost(ids, v), untake: (id: number) => tasks.stash.untake(id), retake: (id: number) => tasks.stash.retake(id), restore: (v: EditorView) => tasks.restore(v), noteOf: (st: EditorState) => paths.get(st.facet(noteKey)) ?? "" };
  const guard = makeSelGuard({ on: () => guardOn.value, trigger: () => s.askTrigger });
  const guardOn = { value: true };

  /** A stand-in editor: state, dispatch, and the watch the real editor runs on every update. */
  function editor(doc: string, cursor = doc.length, note = "a.md") {
    const key = {};
    paths.set(key, note);
    const v = {
      state: EditorState.create({ doc, selection: { anchor: cursor }, extensions: [history(), noteKey.of(key), field, taskMarks, closedTask, taskRev, talkAnchors, takeUndo, talkUiExt(id => tasks.board.get(id)?.talk), guard, keys] }),
      composing: false, dom: { isConnected: true, closest: () => null, querySelector: () => null }, dispatches: 0, key,
      dispatch(...specs: (TransactionSpec | Transaction)[]) {
        v.dispatches++;
        const start = v.state;
        const tr = specs.length === 1 && specs[0] instanceof Transaction ? specs[0] : v.state.update(...(specs as TransactionSpec[]));
        v.state = tr.state;
        watch.update({ startState: start, state: v.state, docChanged: tr.docChanged });
      },
      focus() {},
    };
    const view = v as unknown as EditorView;
    const watch = new TaskWatch(host, view);
    const e = {
      v, view, watch,
      get ghost() { const g = v.state.field(field); return g ? g.items[g.index] : null; },
      /** The answer Tab would take here: the gray text, or the chosen round when the discussion box is open. */
      get answer() { const g = e.ghost, t = g?.id === "task-box" && g.task !== undefined ? tasks.board.get(g.task) : undefined; return t ? tasks.desk.view(t.talk).rounds.find(r => r.shown)?.answer : g?.insert; },
      get doc() { return v.state.doc.toString(); },
      get marks() { return v.state.field(taskMarks); },
      get anchors() { return v.state.field(talkAnchors); },
      /** The discussions whose box is open in this editor. */
      get open() { return v.state.field(talkUi).open; },
      moveTo(pos: number) { v.dispatch({ selection: { anchor: pos } }); },
      /** Folds every discussion box (then the gray text at a request says how it is going, as before 0.5.1). */
      fold() { v.dispatch({ effects: tasks.board.list().map(t => foldTalk.of(t.talk)) }); },
      type(text: string) { const h = v.state.selection.main.head; v.dispatch({ changes: { from: h, insert: text }, selection: { anchor: h + text.length }, userEvent: "input.type" }); },
      tab: () => plugin.acceptNow(view), esc: () => plugin.dismissNow(view),
      undo: () => undo({ state: v.state, dispatch: tr => v.dispatch(tr) }),
      redo: () => redo({ state: v.state, dispatch: tr => v.dispatch(tr) }),
      /** Alt+[ and Alt+] on an answer (the same handlers the keys and the phone buttons run). */
      key: (what: "prev" | "next") => plugin.taskDo(view, what),
      select(from: number, to: number) { v.dispatch({ selection: EditorSelection.range(from, to) }); },
      /** A key typed in the real editor: the input handlers get it first (the selection guard), else it goes in. */
      press(text: string) {
        const sel = v.state.selection.main;
        for (const h of v.state.facet(RealView.inputHandler)) if (h(view, sel.from, sel.to, text, () => v.state.update({ changes: { from: sel.from, to: sel.to, insert: text } }))) return true;
        v.dispatch({ changes: { from: sel.from, to: sel.to, insert: text }, selection: { anchor: sel.from + text.length }, userEvent: "input.type" });
        return false;
      },
      /** A key as the editor's key bindings see it ("Escape", "Backspace", "Alt-]"): the first binding that takes it. */
      keydown(name: string): boolean {
        for (const list of v.state.facet(keymap)) for (const b of list) if ((b.key === name || b.mac === name) && b.run?.(view)) return true;
        return false;
      },
      get sel() { const m = v.state.selection.main; return [m.from, m.to]; },
      get hold() { return v.state.field(selHold); },
      get target() { return v.state.field(selTarget); },
      decos() { const g = v.state.field(field); const out: string[] = []; const lined = new Set(talkBlocks(v.state, { talkOf: id => tasks.board.get(id)?.talk, view: t => tasks.desk.view(t) }).map(b => b.talk));
        const set = taskDecorations(v.state.field(taskMarks), g?.items[g.index]?.task, id => tasks.board.get(id), lined); const it = set.iter(); while (it.value) { const w = (it.value.spec as { widget?: { label: string } }).widget; if (w) out.push(w.label); it.next(); } return out; },
    };
    return e;
  }
  return { tasks, sent, editor, plugin, s, taken, failures: () => failures, paths, guardOn, pic, may, hist };
}
import { Facet } from "@codemirror/state";
export const noteKey = Facet.define<object, object>({ combine: v => v[0] ?? {} });

