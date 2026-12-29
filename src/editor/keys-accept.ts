// Tab and Ctrl+→ on gray text: what each kind of suggestion does, and what follows a Tab that put text in.
import { StateField, Transaction } from "@codemirror/state";
import { isolateHistory } from "@codemirror/commands";
import { mayTakeKey, mayTakeSelectionKey } from "./guard";
import { checkNext } from "./line-check";
import { addRule, askedOn, ruleIn } from "../context/request-line";
import { shortcutIn } from "../learning/own-words";
import { addShortcut } from "../learning/own-words";
import { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import { habitId } from "../core";
import type { AiCtx, GhostCtx, LearningCtx } from "../plugin-context";
import type { Suggestion } from "../core";
import { intentOf } from "../features/intents";
import { contextKey } from "../learning/habits";
import { T, withKeys } from "../i18n";
import { platform } from "../platform";
import { stopsAfter } from "./slots";
import { placesOf, stepPlace } from "./places";
import { Ghost, clearEffect, setEffect, slotEffect, slotField, suggestOpen } from "./state";
import { closedTask, openTask } from "./task-marks";
import { tookAt } from "./task-undo";
import { makeTaskKeys } from "./task-keys";
import { takeRewrite } from "./review-host";
import { takeChange } from "./change-review";
import { aiWrote } from "./trace-mark";
/** How many times the "Tab jumps to the next spot" note is shown after taking a template. */
const SLOT_TIP_TIMES = 3;

export type KeyHost = GhostCtx & AiCtx & Pick<LearningCtx, "habits" | "watchEdit">;
export interface KeyCtx { plugin: KeyHost; field: StateField<Ghost | null>; taskKeys: ReturnType<typeof makeTaskKeys> }
interface Put { s: Suggestion; g: Ghost | null; text: string; boxes: number[]; replacedWord: string }

/** Gray text about selected text (see editor/selection.ts). */
export const isSel = (s: Suggestion) => s.id.startsWith("sel:");

export function currentOf(field: StateField<Ghost | null>, view: EditorView): Suggestion | null {
  const g = view.state.field(field, false);
  return g ? g.items[g.index] : null;
}

/** A finished answer you closed with Esc, with the cursor still on its request: Tab opens it again. */
export function reopen(field: StateField<Ghost | null>, view: EditorView): boolean {
  const closed = view.state.field(closedTask, false);
  if (closed === null || closed === undefined || !mayTakeKey(view) || suggestOpen()) return false;
  view.dispatch({ effects: openTask.of(null) });
  return true;
}

/** Tab on gray text (or on a closed answer: it opens again). */
export function makeAccept(ctx: KeyCtx) {
  const { field, taskKeys } = ctx;
  return (view: EditorView): boolean => {
    const g = view.state.field(field, false) ?? null;
    const s = currentOf(field, view);
    if (!s) return reopen(field, view) || (!suggestOpen() && taskKeys.tabOpen(view));
    if (!(isSel(s) ? mayTakeSelectionKey(view, s.from, s.to ?? s.pos) : mayTakeKey(view)) || view.state.selection.main.head !== s.pos) return false;
    if (suggestOpen()) return false; // let Obsidian's own popup (tags, links) keep Tab
    const done = specialTab(ctx, view, s);
    if (done !== null) return done;
    return putIn(ctx, view, s, g);
  };
}

/** Gray text that is not put in by Tab: a box, a wait, a question, a setup, a retry (null: none of these). */
function specialTab(ctx: KeyCtx, view: EditorView, s: Suggestion): boolean | null {
  const { plugin, taskKeys } = ctx;
  if (s.id === "task-fold") return taskKeys.foldTab(view, s); // its discussion is folded: Tab opens it (nothing goes in unseen)
  if (s.id === "task-box") return taskKeys.boxTab(view, s); // its discussion box is open: Tab takes the chosen answer there
  if (s.id === "ai-wait" || s.id === "task-run" || s.id === "task-queue") return true; // AI is still writing: Tab waits for the whole answer
  // ";;" with nothing asked yet: Tab has nothing to send (it must not indent the line either)
  // AI lacks something found outside the range (笔记范围): Tab lets it read that
  if (s.id === "task-need" && s.task !== undefined) { const t = plugin.tasks.board.get(s.task); if (t) plugin.tasks.needs.act(t.talk, true); return true; }
  if (s.id === "task" && !s.insert) return true; // AI changed nothing
  if (s.id === "ask-here" || s.id === "ask-long" || s.id === "task-change") return true;
  if (s.id === "task-ask") return taskKeys.askTab(view, s); // a question from AI is never put into the note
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
  if (s.id === "ask" || s.id === "ask-deep" || s.id === "ask-rule" || s.id === "ask-short") return askKey(ctx, view, s);
  return null;
}

/** Tab puts the gray text in: one undo step, the AI trace with it, the boxes to fill after it. */
function putIn(ctx: KeyCtx, view: EditorView, s: Suggestion, g: Ghost | null): boolean {
  const { plugin } = ctx;
  if (!plugin.shown(s).insert) return false;
  // A note the answer rests on was changed since: nothing goes in, you are asked first (services/fresh-gate.ts)
  if (!plugin.tasks.gate.tab(view, s, () => putIn(ctx, view, s, g))) return true;
  const caret = s.insert.indexOf("§");
  const text = s.insert.replace(/§/g, "");
  const at = caret < 0 ? text.length : caret;
  const replacedWord = view.state.doc.sliceString(s.from, s.pos);
  const boxes = stopsAfter(text, at).map(p => s.from + p);
  // AI rewrote selected text: the changes you see go in. All of them put back = as Esc
  if (s.changes) return takeRewrite(view, plugin.tasks, s) || plugin.dismissNow(view);
  // …a table or a drawing: it goes over the one there, as drawn
  if (s.thing) return takeChange(view, s.thing);
  // …but one with a table among other words goes in as a whole: numbers of yours it changes are named first (services/number-gate.ts)
  if (s.drop && s.task !== undefined && !s.math && !plugin.tasks.numbers.pass({ old: view.state.sliceDoc(s.from, s.drop.from), neu: text, asked: plugin.tasks.board.get(s.task)?.asking ?? "", r: s.taskUi?.rests }, () => putIn(ctx, view, s, g), () => view.focus())) return true;
  // The request typed for selected text goes first, outside undo: one Ctrl+Z then gives back the text alone
  if (s.drop) view.dispatch({ changes: s.drop, annotations: Transaction.addToHistory.of(false) });
  const took = s.task !== undefined && !s.drop ? tookAt(view, s.task, plugin.tasks.board.get(s.task)?.talk, s.from, s.from + text.length) : [];
  view.dispatch({
    changes: { from: s.from, to: s.drop ? s.drop.from : s.to ?? s.pos, insert: text },
    selection: { anchor: s.from + at },
    effects: [clearEffect.of(null), slotEffect.of(boxes.length ? { list: boxes, from: s.from, to: s.from + text.length, ...(platform.touch ? { all: placesOf(text, at, s.from) } : {}) } : null), ...took],
    userEvent: "input.complete",
    // Ctrl+Z undoes just the Tab: back to what you typed, gray text gone. What AI wrote is kept as AI 痕迹 (T5)
    annotations: [isolateHistory.of("full"), ...(s.task !== undefined ? [aiWrote.of({ task: s.task, kind: s.drop ? "rewrite" as const : "insert" as const, ...(s.drop ? { before: view.state.sliceDoc(s.from, s.drop.from) } : {}) })] : [])],
    scrollIntoView: true,
  });
  afterPut(ctx, view, { s, g, text, boxes, replacedWord });
  return true;
}

/** What follows a Tab that put text in: counts, habits, the task done, the next suggestion. */
function afterPut(ctx: KeyCtx, view: EditorView, { s, g, text, boxes, replacedWord }: Put) {
  const { plugin } = ctx;
  const learned = plugin.settings.learned;
  learned[s.id] = (learned[s.id] ?? 0) + 1;
  learned["accepted-any"] = (learned["accepted-any"] ?? 0) + 1; // after a few, the "more options" note may show
  plugin.habits.pick(g?.key ?? "", habitId(s), plugin.sceneOf(view.state));
  plugin.noteAccepted(s);
  if (s.task !== undefined) plugin.tasks.taken(s.task, view, s.from, s.from + text.length); // its answer is in the note now: the task is done, its discussion stays with it
  if (s.kept !== undefined) plugin.tasks.kept.taken(s.kept); // a kept answer was put in: not kept any longer
  // A formula you might adjust right away: watch it, and learn your version if you change it (a template with places
  // to fill is only being filled in: the next 三阶矩阵 must not come with today's numbers)
  if (!boxes.length && text.length >= 3 && (s.math || text.includes("$"))) plugin.watchEdit(view, s.from, s.from + text.length, text);
  if (s.id === "ai" || s.task !== undefined) plugin.aiAcceptedAt = Date.now(); // the AI level checks this
  // AI understood a word for a structure: remember it so next time it works offline, instantly
  if (s.id === "ai" && s.replace) {
    const word = replacedWord.trim().toLowerCase();
    const kind = intentOf(s.insert);
    if (kind && word && word.length <= 16 && !/\s{2,}/.test(word)) plugin.settings.habits.words[word] = kind;
  }
  // Spots left to fill: say once (the first few times) what Tab does now, right where the cursor is (a phone
  // has a bar for it above its keyboard: touch-bar.ts)
  if (boxes.length && !platform.touch && plugin.settings.enabled && plugin.settings.showHints && (learned["slot-tip"] ?? 0) < SLOT_TIP_TIMES) {
    learned["slot-tip"] = (learned["slot-tip"] ?? 0) + 1;
    const head = view.state.selection.main.head;
    view.dispatch({ effects: setEffect.of({ items: [{ id: "slot-tip", from: head, pos: head, insert: "", replace: false, math: false,
      hint: withKeys(T("写完这里按 Tab，跳到下一个要填的地方", "When this part is done, press Tab to jump to the next spot to fill")) }], index: 0 }) });
  }
  // "Check this note": straight on to the next problem
  if (s.id.startsWith("check:")) { checkNext(view); void plugin.saveNow(); return; }
  // Show the next step right away so Tab, Tab, Tab flows (not when boxes are waiting for Tab)
  if (!boxes.length && plugin.settings.enabled) {
    const next = plugin.compute(view.state).filter(n => n.insert && n.id !== s.id);
    const line = view.state.doc.lineAt(view.state.selection.main.head);
    if (next.length) view.dispatch({ effects: setEffect.of({ items: next, index: 0, key: contextKey(line.text.slice(0, view.state.selection.main.head - line.from)) }) });
  }
  void plugin.saveNow();
}

/** Tab on a ";;" request: sent, or kept as a shortcut or a rule (never sent then). */
function askKey(ctx: KeyCtx, view: EditorView, s: Suggestion): boolean {
  const { plugin } = ctx;
  const line = view.state.doc.lineAt(s.pos), asked = askedOn(line.text.slice(0, s.pos - line.from), plugin.settings.askTrigger);
  const request = view.state.doc.sliceString(s.from, s.pos).slice((plugin.settings.askTrigger || ";;").length).trim();
  // Sent as a task: it works in the background and waits at its request
  if (s.id === "ask" || s.id === "ask-deep") { if (asked) plugin.aiAsk(view, line.from + asked.start, asked.request, false, !!asked.deep, s.pics); return !!asked; }
  const short = s.id === "ask-short" ? shortcutIn(request) : null; // offered only when it names no structure (services/ask.ts shortcutOf)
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
}

// Ctrl+→ takes just the next word of the gray text, like Copilot
export function acceptWord(ctx: KeyCtx, accept: (v: EditorView) => boolean, view: EditorView): boolean {
  const { plugin, field } = ctx;
  const s = currentOf(field, view);
  if (!s || s.replace || !s.insert || !mayTakeKey(view) || view.state.selection.main.head !== s.pos || suggestOpen()) return false;
  if (!plugin.shown(s).insert) return false;
  if (!plugin.tasks.gate.tab(view, s, () => acceptWord(ctx, accept, view))) return true;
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
}

export function jump(view: EditorView): boolean {
  const v = view.state.field(slotField, false);
  if (!v || !(v.list.length || v.all) || !mayTakeKey(view) || suggestOpen()) return false;
  if (v.all) return stepPlace(view, 1); // a phone or tablet with a keyboard: Tab does what the bar's button does
  const [next, ...rest] = v.list;
  view.dispatch({ selection: { anchor: next }, effects: slotEffect.of(rest.length ? { ...v, list: rest } : null), scrollIntoView: true });
  return true;
}
