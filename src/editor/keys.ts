// Tab (accept / jump to next box), Ctrl+→ / ⌥→ (one word of gray text), Esc (dismiss), Alt+] / ⌃] (other candidates).
// On the answer of an AI task the same keys act on that answer (editor/task-keys.ts).
import { Prec, StateField, Transaction } from "@codemirror/state";
import { effectiveKeys } from "../settings/keys";
import { tabOut } from "./math-assist";
import { isolateHistory } from "@codemirror/commands";
import { mayTakeKey, mayTakeSelectionKey } from "./guard";
import { checkNext } from "./line-check";
import { addRule, askedOn, ruleIn, shortcutOf } from "../services/ask";
import { addShortcut } from "../learning/own-words";
import { EditorView, keymap } from "@codemirror/view";
import { Notice } from "obsidian";
import { habitId } from "../core";
import type { AiCtx, GhostCtx, LearningCtx } from "../plugin-context";
import type { Suggestion } from "../core";
import { intentOf } from "../features/intents";
import { contextKey } from "../learning/habits";
import { T, withKeys } from "../i18n";

/** How many times the "Tab jumps to the next spot" note is shown after taking a template. */
const SLOT_TIP_TIMES = 3;
import { stopsAfter } from "./slots";
import { Ghost, clearEffect, cycleEffect, setEffect, slotEffect, slotField, suggestOpen } from "./state";
import { closedTask, openTask } from "./task-marks";
import { tookAt } from "./task-undo";
import { makeTaskKeys } from "./task-keys";
import { talkAt, talkBlocks, talkUi } from "./talk-ui";
import { pickingOf, setPicking, showPicking } from "./talk-pick";
import { enterTalk } from "./talk-block";
import { ctlOf } from "./ready-panel";
import { vimMode } from "./vim";
import { leave } from "./sel-guard";

/** Gray text about selected text (see editor/selection.ts). */
const isSel = (s: Suggestion) => s.id.startsWith("sel:");

export function makeKeymap(plugin: GhostCtx & AiCtx & Pick<LearningCtx, "habits" | "watchEdit">, field: StateField<Ghost | null>) {
  const taskKeys = makeTaskKeys(plugin, field);
  const current = (view: EditorView): Suggestion | null => {
    const g = view.state.field(field, false);
    return g ? g.items[g.index] : null;
  };
  /** A finished answer you closed with Esc, with the cursor still on its request: Tab opens it again. */
  const reopen = (view: EditorView): boolean => {
    const closed = view.state.field(closedTask, false);
    if (closed === null || closed === undefined || !mayTakeKey(view) || suggestOpen()) return false;
    view.dispatch({ effects: openTask.of(null) });
    return true;
  };
  const accept = (view: EditorView): boolean => {
    const g = view.state.field(field, false);
    const s = current(view);
    if (!s) return reopen(view) || (!suggestOpen() && taskKeys.tabOpen(view));
    if (!(isSel(s) ? mayTakeSelectionKey(view, s.from, s.to ?? s.pos) : mayTakeKey(view)) || view.state.selection.main.head !== s.pos) return false;
    if (suggestOpen()) return false; // let Obsidian's own popup (tags, links) keep Tab
    if (s.id === "task-fold") return taskKeys.foldTab(view, s); // its discussion is folded: Tab opens it (nothing goes in unseen)
    if (s.id === "task-box") return taskKeys.boxTab(view, s); // its discussion box is open: Tab takes the chosen answer there
    if (s.id === "ai-wait" || s.id === "task-run" || s.id === "task-queue") return true; // AI is still writing: Tab waits for the whole answer
    // ";;" with nothing asked yet: Tab has nothing to send (it must not indent the line either)
    if (s.id === "ask-here" || s.id === "ask-long" || s.id === "task-change" || s.id === "task-ask") return true; // a question from AI is never put into the note
    // AI is not on: Tab opens its setup (it used to indent the line); AI off in this folder: Tab does nothing
    if (s.id === "ask-off") { plugin.openAiSetup(); return true; }
    if (s.id === "ask-off-here") return true;
    // A task that failed: Tab asks again, this one only
    if (s.id === "task-error" && s.task !== undefined) { plugin.tasks.again(s.task); return true; }
    // A change typed on a finished answer: Tab asks for the next version
    if (s.id === "task-change-go" && s.task !== undefined) { plugin.tasks.revise(view, s.task); return true; }
    // ";;" right after text you wrote: Tab lets AI go on writing from there
    if (s.id === "ask-go") { plugin.aiAsk(view, s.from, "", false, false); return true; }
    // ";;request": Tab asks AI, or keeps a rule you taught
    if (s.id === "ask" || s.id === "ask-deep" || s.id === "ask-rule" || s.id === "ask-short") return askKey(view, s);
    if (!plugin.shown(s).insert) return false;
    const caret = s.insert.indexOf("§");
    const text = s.insert.replace(/§/g, "");
    const at = caret < 0 ? text.length : caret;
    const replacedWord = view.state.doc.sliceString(s.from, s.pos);
    const boxes = stopsAfter(text, at).map(p => s.from + p);
    // The request typed for selected text goes first, outside undo: one Ctrl+Z then gives back the text alone
    if (s.drop) view.dispatch({ changes: s.drop, annotations: Transaction.addToHistory.of(false) });
    const took = s.task !== undefined && !s.drop ? tookAt(view, s.task, plugin.tasks.board.get(s.task)?.talk, s.from, s.from + text.length) : [];
    view.dispatch({
      changes: { from: s.from, to: s.drop ? s.drop.from : s.to ?? s.pos, insert: text },
      selection: { anchor: s.from + at },
      effects: [clearEffect.of(null), slotEffect.of(boxes.length ? { list: boxes, from: s.from, to: s.from + text.length } : null), ...took],
      userEvent: "input.complete",
      annotations: isolateHistory.of("full"), // Ctrl+Z undoes just the Tab: back to what you typed, gray text gone
      scrollIntoView: true,
    });
    const learned = plugin.settings.learned;
    learned[s.id] = (learned[s.id] ?? 0) + 1;
    learned["accepted-any"] = (learned["accepted-any"] ?? 0) + 1; // after a few, the "more options" note may show
    plugin.habits.pick(g?.key ?? "", habitId(s), plugin.sceneOf(view.state));
    plugin.noteAccepted(s);
    if (s.task !== undefined) plugin.tasks.taken(s.task, view, s.from, s.from + text.length); // its answer is in the note now: the task is done, its discussion stays with it
    if (s.kept !== undefined) plugin.tasks.kept.taken(s.kept); // a kept answer was put in: not kept any longer
    // A formula you might adjust right away: watch it, and learn your version if you change it
    if (text.length >= 3 && (s.math || text.includes("$"))) plugin.watchEdit(view, s.from, s.from + text.length, text);
    if (s.id === "ai") plugin.aiAcceptedAt = Date.now(); // the AI level checks this
    // AI understood a word for a structure: remember it so next time it works offline, instantly
    if (s.id === "ai" && s.replace) {
      const word = replacedWord.trim().toLowerCase();
      const kind = intentOf(s.insert);
      if (kind && word && word.length <= 16 && !/\s{2,}/.test(word)) plugin.settings.habits.words[word] = kind;
    }
    // Spots left to fill: say once (the first few times) what Tab does now, right where the cursor is
    if (boxes.length && plugin.settings.enabled && plugin.settings.showHints && (learned["slot-tip"] ?? 0) < SLOT_TIP_TIMES) {
      learned["slot-tip"] = (learned["slot-tip"] ?? 0) + 1;
      const head = view.state.selection.main.head;
      view.dispatch({ effects: setEffect.of({ items: [{ id: "slot-tip", from: head, pos: head, insert: "", replace: false, math: false,
        hint: withKeys(T("写完这里按 Tab，跳到下一个要填的地方", "When this part is done, press Tab to jump to the next spot to fill")) }], index: 0 }) });
    }
    // "Check this note": straight on to the next problem
    if (s.id.startsWith("check:")) { checkNext(view); void plugin.saveNow(); return true; }
    // Show the next step right away so Tab, Tab, Tab flows (not when boxes are waiting for Tab)
    if (!boxes.length && plugin.settings.enabled) {
      const next = plugin.compute(view.state).filter(n => n.insert && n.id !== s.id);
      const line = view.state.doc.lineAt(view.state.selection.main.head);
      if (next.length) view.dispatch({ effects: setEffect.of({ items: next, index: 0, key: contextKey(line.text.slice(0, view.state.selection.main.head - line.from)) }) });
    }
    void plugin.saveNow();
    return true;
  };
  plugin.acceptNow = accept;
  const askKey = (view: EditorView, s: Suggestion): boolean => {
    const line = view.state.doc.lineAt(s.pos), asked = askedOn(line.text.slice(0, s.pos - line.from), plugin.settings.askTrigger);
    const request = view.state.doc.sliceString(s.from, s.pos).slice((plugin.settings.askTrigger || ";;").length).trim();
    // Sent as a task: it works in the background and waits at its request
    if (s.id === "ask" || s.id === "ask-deep") { if (asked) plugin.aiAsk(view, line.from + asked.start, asked.request, false, !!asked.deep, s.pics); return !!asked; }
    const short = s.id === "ask-short" ? shortcutOf(request, plugin.settings.habits.words) : null;
    if (short) {
      // kept here only (never sent to AI); said right where the request was
      addShortcut(plugin.habits.d.short, short.abbr, short.to);
      view.dispatch({ changes: { from: s.from, to: s.pos }, effects: clearEffect.of(null), userEvent: "delete" });
      view.dispatch({ effects: setEffect.of({ items: [{ id: "short-saved", from: s.from, pos: s.from, insert: "", replace: false, math: false, keepHint: true,
        hint: T(`记住了：以后打 ${short.abbr} 就给「${short.to}」（我的习惯里能删）`, `Remembered: typing ${short.abbr} now offers “${short.to}” (remove it in My habits)`) }], index: 0 }) });
      void plugin.saveNow();
      return true;
    }
    const rule = ruleIn(request);
    if (!rule) return false;
    plugin.settings.aiRules = addRule(plugin.settings.aiRules, rule);
    view.dispatch({ changes: { from: s.from, to: s.pos }, effects: clearEffect.of(null), userEvent: "delete" });
    new Notice(T(`记住了：以后${rule}（设置 → AI 里能看到和删掉）`, `Remembered: ${rule} (see or remove it under Settings → AI)`), 5000);
    void plugin.saveNow();
    return true;
  };
  // Ctrl+→ takes just the next word of the gray text, like Copilot
  const acceptWord = (view: EditorView): boolean => {
    const s = current(view);
    if (!s || s.replace || !s.insert || !mayTakeKey(view) || view.state.selection.main.head !== s.pos || suggestOpen()) return false;
    if (!plugin.shown(s).insert) return false;
    const text = s.insert.replace(/§/g, "");
    const w = text.match(/^\s*(\\[a-zA-Z]+|[a-zA-Z0-9]+|[\u4e00-\u9fa5]|\S)/);
    if (!w || w[0].length >= text.length) return accept(view);
    const part = w[0];
    const rest = text.slice(part.length);
    const at = s.pos + part.length;
    view.dispatch({
      changes: { from: s.pos, insert: part },
      selection: { anchor: at },
      effects: setEffect.of({ items: [{ ...s, from: at, pos: at, insert: rest, preview: s.preview }], index: 0 }),
      userEvent: "input.complete",
    });
    return true;
  };
  const jump = (view: EditorView): boolean => {
    const v = view.state.field(slotField, false);
    if (!v || !v.list.length || !mayTakeKey(view) || suggestOpen()) return false;
    const [next, ...rest] = v.list;
    view.dispatch({ selection: { anchor: next }, effects: slotEffect.of(rest.length ? { ...v, list: rest } : null), scrollIntoView: true });
    return true;
  };
  const dismiss = (view: EditorView): boolean => {
    if (suggestOpen() || view.composing) return false; // Esc while composing cancels the input method, not us
    // With Vim keys on, Esc only closes what shows (editor/vim.ts): nothing is cancelled, dropped or counted as
    // "not wanted", and in insert mode the key goes on to Vim, which leaves insert mode with it
    const vim = vimMode(view), did = () => vim !== "insert";
    if (!vim && leave(view)) return true; // a request being written about selected text: it goes, the text is selected again
    const g = view.state.field(field, false);
    if (!g) {
      if (taskKeys.foldOpen(view)) return did(); // a box open at an answer you took: Esc folds it, as at a request
      if (!vim && taskKeys.escClosed(view)) return true;
      if (!view.state.field(slotField, false)) return false;
      view.dispatch({ effects: slotEffect.of(null) });
      return did();
    }
    const s = g.items[g.index];
    // An AI task: Esc closes a finished answer (it stays ready at its request), and cancels one not finished
    if (s?.task !== undefined) return taskKeys.esc(view, s, !!vim) && did();
    if (!vim) plugin.cancelAi(view); // drop an AI answer still on its way (in this editor only)
    if (s?.id.startsWith("check:")) { view.dispatch({ effects: clearEffect.of(null) }); checkNext(view); return did(); } // skip this one
    if (!vim && s && !s.id.startsWith("ai") && !s.keepHint && plugin.habits.skip(habitId(s), plugin.settings.muteAfter)) {
      new Notice(T(`以后不再提示：${s.label ?? s.hint.slice(0, 20)}（设置里可以恢复）`, `Won't suggest this again: ${s.label ?? s.hint.slice(0, 30)} (restore in settings)`), 6000);
    }
    if (!vim) void plugin.saveNow();
    view.dispatch({ effects: clearEffect.of(null) });
    return did();
  };

  plugin.dismissNow = dismiss;

  // The buttons on a phone: other versions of an answer, or the other choices of a request about to be sent
  plugin.taskDo = (view, what) => (what === "prev" || what === "next" ? cycle(what === "prev" ? -1 : 1)(view) : taskKeys.run(view, what));
  const cycle = (dir: number) => (view: EditorView): boolean => {
    const g = view.state.field(field, false);
    const s = g ? g.items[g.index] : null;
    // On the answer of an AI task these keys show its other versions (only there: rule of the 0.5.0 keys)
    if (s?.task !== undefined && (s.id === "task" || s.id === "task-box")) return taskKeys.step(view, dir);
    if (!g || !s || g.items.length < 2 || !(isSel(s) ? mayTakeSelectionKey(view, s.from, s.to ?? s.pos) : mayTakeKey(view))) return false;
    view.dispatch({ effects: cycleEffect.of(dir) });
    plugin.settings.learned["cycle"] = (plugin.settings.learned["cycle"] ?? 0) + 1; // used it: the "more options" note can go
    return true;
  };

  // Keys from the settings (defaults per OS in settings/keys.ts). Each only acts while gray text or boxes are showing.
  const k = effectiveKeys(plugin.settings.keys);
  /** The AI key with the cursor at a discussion: into its line to ask more (the box opens when it was folded). */
  const intoTalk = (view: EditorView): boolean => {
    const m = view.state.selection.main, talk = m.empty && mayTakeKey(view) ? talkAt(view.state, id => plugin.tasks.board.get(id)?.talk, t => plugin.tasks.desk.view(t)) : undefined;
    if (talk === undefined) return false;
    // A quick ";;" answer ready as gray text: it opens as a box to pick sentences from (user, 12-18); else the ask line
    const live = plugin.tasks.desk.view(talk).live;
    if (live?.mode === "quick" && live.state === "ready" && !live.asked && !view.state.field(talkUi, false)?.open.includes(talk)) intoAnswers(view, talk);
    else enterTalk(view, talk);
    return true;
  };
  /**
   * ↓ on the line a box is open under (its request, or the answer you took): into its answers with a sentence lit, to
   * pick, without the mouse (user, 12-18). No answer yet: into its ask line. Anywhere else ↓ is the editor's.
   */
  const downIntoTalk = (view: EditorView): boolean => {
    const m = view.state.selection.main;
    if (!m.empty || !mayTakeKey(view)) return false;
    const b = talkBlocks(view.state, { talkOf: id => plugin.tasks.board.get(id)?.talk, view: t => plugin.tasks.desk.view(t) }).find(x => x.open);
    if (!b || view.state.doc.lineAt(m.head).number !== view.state.doc.lineAt(Math.min(b.at, view.state.doc.length)).number) return false;
    intoAnswers(view, b.talk);
    return true;
  };
  /** Into a discussion's answers, the light on the first sentence of the chosen one (no answer yet: its ask line). */
  const intoAnswers = (view: EditorView, talk: number) => {
    const rounds = plugin.tasks.desk.view(talk).rounds, r = rounds.find(x => x.shown && !x.asked) ?? [...rounds].reverse().find(x => !x.asked);
    if (!r) { enterTalk(view, talk, "ask"); return; }
    // Coming from the text: the light starts on the first sentence (what was kept stays kept)
    setPicking(talk, r.answer, { at: 0, picked: pickingOf(talk, r.answer).picked });
    enterTalk(view, talk, "rounds");
    window.setTimeout(() => {
      const box = view.dom.querySelector<HTMLElement>(`.tl-talk.is-open[data-talk="${talk}"]`), a = box?.querySelector<HTMLElement>(".tl-talk-round.is-picked .tl-talk-a");
      if (a) showPicking(a, pickingOf(talk, r.answer), box?.querySelector<HTMLElement>(".tl-talk-body") ?? undefined);
    }, 0);
  };
  /** The AI key while the bubble offers the side-by-side panel (or it is open): into the panel, to pick. */
  const intoPanel = (view: EditorView): boolean => {
    const c = ctlOf(view);
    if (!c || !view.state.selection.main.empty || !(c.offered || c.state.open)) return false;
    if (c.state.open) c.focusActive(); else c.open();
    return true;
  };
  return Prec.highest(keymap.of([
    { key: k.accept, run: v => accept(v) || jump(v) || (k.accept === "Tab" && tabOut(plugin, v)) },
    { key: k.word, run: acceptWord },
    { key: k.dismiss, run: dismiss },
    { key: k.next, run: cycle(1) },
    { key: k.prev, run: cycle(-1) },
    { key: "ArrowDown", run: downIntoTalk },
    // Ask AI at the cursor (desktop): TeX Lantern's own key, changeable in its settings (not an Obsidian hotkey)
    ...(k.ai ? [{ key: k.ai, run: (v: EditorView) => { if (intoTalk(v) || intoPanel(v)) return true; const m = v.state.selection.main; if (!(m.empty ? mayTakeKey(v) : mayTakeSelectionKey(v, m.from, m.to))) return false; void plugin.aiSuggest(v); return true; } }] : []),
  ]));
}
