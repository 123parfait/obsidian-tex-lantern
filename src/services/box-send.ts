// What happens when you press Tab in the request box (0.5.3): the same reading of a request as before, but the
// request comes from the box, never from the note. In this order:
//   a shortcut you teach ("sxgl 就是三相功率")  → kept on this device, AI is not asked
//   a rule you teach ("以后电角度用 θ")         → kept, sent with every request from then on
//   something known here (a named formula, math in words, an answer you took before) → gray text at the place, Tab
//   AI                                           → a task at the place; the note is not changed
// And the line under the box: what goes along, so nothing leaves unseen.
import { piecesOf } from "../context/sent";
import { platform } from "../platform";
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Suggestion } from "../core";
import { aboutNote } from "../context/identity";
import { aiOffFor } from "../context/privacy";
import { readWords } from "../context/read-range";
import { type RefScope, type RefText, refSize, refText } from "../context/scope";
import type { AskRequest } from "../editor/ask-box";
import { setEffect } from "../editor/state";
import { waitTalk } from "../editor/talk-ui";
import { T, withKeys } from "../i18n";
import type { AiMemory } from "../learning/ai-memory";
import { addShortcut } from "../learning/own-words";
import type { CoachSettings } from "../settings/settings";
import { addRule, askItems, ruleIn, shortcutOf } from "./ask";
import { sendsLine } from "../editor/send-line";
import type { TaskService } from "./task-service";

export interface BoxSendHost {
  settings: CoachSettings;
  tasks: TaskService;
  /** AI may be asked with the AI key / Tab (an AI chosen, you agreed, the mode allows it). */
  aiAskOn(): boolean;
  memory(): AiMemory;
  shortcuts(): Record<string, string>;
  noteOf(state: EditorState): string;
  saveNow(): Promise<void>;
  /** Fills in what the note will look like once a local answer is taken. */
  preview?(state: EditorState, items: Suggestion[]): void;
}

/** Tab in the box: true = done (the box closes), a string = why not (said under the box, which stays). */
export function boxSend(h: BoxSendHost, view: EditorView, req: AskRequest): true | string {
  const s = h.settings, state = view.state, pos = Math.min(req.pos, state.doc.length);
  const line = state.doc.lineAt(pos);
  const ownLine = !line.text.slice(0, pos - line.from).trim() && !line.text.slice(pos - line.from).trim();
  const items = askItems({ start: 0, request: req.text, deep: req.deep }, pos, pos, { words: s.habits.words, memory: h.memory(), aiOn: h.aiAskOn(), ownLine, inMath: false,
    goesWith: () => { const r = refText(state.doc, pos, "auto"); return piecesOf([{ text: r.before, at: r.at?.[0] ?? 0 }, { text: r.after, at: r.at?.[1] ?? 0 }])?.text ?? ""; } });
  const first = items[0];
  if (!first) return T("没看懂，换个说法试试", "Not understood: try other words");
  if (first.id === "ask-short") {
    const short = shortcutOf(req.text, s.habits.words);
    if (!short) return T("没看懂这个缩写", "That shortcut was not understood");
    addShortcut(h.shortcuts(), short.abbr, short.to);
    void h.saveNow();
    said(view, pos, T(`记住了：以后打 ${short.abbr} 就给「${short.to}」（我的习惯里能删）`, `Remembered: typing ${short.abbr} now offers “${short.to}” (remove it in My habits)`));
    return true;
  }
  if (first.id === "ask-rule") {
    const rule = ruleIn(req.text);
    if (!rule) return T("没看懂这条规则", "That rule was not understood");
    s.aiRules = addRule(s.aiRules, rule);
    void h.saveNow();
    said(view, pos, T(`记住了：以后${rule}（设置 → AI 里能看到和删掉）`, `Remembered: ${rule} (see or remove it under Settings → AI)`));
    return true;
  }
  // Known here: gray text at the place, nothing sent (Tab puts it in, Esc leaves it)
  if (first.insert) {
    const local = items.filter(x => x.insert).map(x => ({ ...x, from: pos, pos, replace: false }));
    h.preview?.(state, local);
    view.dispatch({ selection: { anchor: pos }, effects: setEffect.of({ items: local, index: 0 }) });
    return true;
  }
  if (first.id === "ask-off") return T("还没设置 AI（公式、表格这些本地功能照常）", "No AI set up yet (formulas, tables and the rest work without it)");
  const t = h.tasks.sendAt(view, pos, req.text, req.deep, undefined, req.sel, { ref: req.ref, think: req.think, ...(req.found?.length ? { found: req.found } : {}), without: req.without });
  if (t === "AI_OFF") return T("这篇笔记所在的地方关了 AI，没有发出去（设置 › AI 上下文）", "AI is off where this note is, so nothing was sent (Settings › AI context)");
  if (t === "NO_AI") return T("现在不能用 AI（没同意、额度用完或设置里关了）", "AI cannot be used right now (not agreed, quota used up, or turned off)");
  if (t === "PLACE") return T("这里发不了", "Cannot be sent from here");
  // You may want to wait right there: a question's box is open from the start, and folds once you write on (editor/talk-ui.ts).
  // Not on phones and tablets: there it would cover the note, and the mark says 「正在想…」 in words
  if (req.deep && !platform.touch) view.dispatch({ effects: waitTalk.of(t.talk) });
  return true;
}

/** A short word at the place (gray, goes with the next key). */
function said(view: EditorView, pos: number, text: string) {
  view.dispatch({ selection: { anchor: pos }, effects: setEffect.of({ items: [{ id: "box-said", from: pos, pos, insert: "", replace: false, math: false, keepHint: true, hint: withKeys(text) }], index: 0 }) });
}

/**
 * The line under the box: where the request reads (user 12-22, 「笔记范围：这一篇 + 2 段 ▾」), worked out like the prompt
 * itself. This note always goes (cut around the place when long); `found` = passages of other notes found and kept.
 * Two lines: what is read, then what is said about the note (shown on hover).
 */
export function boxRefLabel(h: Pick<BoxSendHost, "settings" | "noteOf" | "aiAskOn">, state: EditorState, pos: number, scope: RefScope = "auto", sel?: { from: number; to: number }, found = 0): string {
  const s = h.settings, doc = state.doc, note = h.noteOf(state);
  if (aiOffFor(note, s.aiOffPaths)) return platform.touch ? T("这里关了 AI", "AI is off here") : T("这里关了 AI：只有本地能懂的会有结果", "AI is off here: only what is known locally works");
  if (!h.aiAskOn()) return platform.touch ? T("还没设置 AI", "No AI yet") : T("还没设置 AI：只有本地能懂的会有结果", "No AI yet: only what is known locally works");
  const r = refText(doc, pos, scope, sel);
  return [readWords(scope, found, s.readAsk), sizeWords(r, sel), sendsLine(aboutNote(note, doc, pos, s.aiContext), -1)].filter(Boolean).join("\n");
}

/** 「这一篇 3200 字（太长，只取这里前后）」: said on hover. */
function sizeWords(r: RefText, sel?: { from: number; to: number }): string {
  const n = refSize(r), cut = r.cut ? T("（太长，只取这里前后）", " (too long: only around here)") : "";
  const picked = sel && sel.to > sel.from ? T(`，另有选中的 ${sel.to - sel.from} 字`, `, and the ${sel.to - sel.from} selected characters`) : "";
  return T(`这一篇 ${n} 字`, `this note: ${n} characters`) + cut + picked;
}
