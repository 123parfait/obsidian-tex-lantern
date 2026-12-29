// What the bar above the keyboard offers on a phone or tablet: worked out from what the editor shows (a gray text, a
// template being filled in), without a page. The bar that draws it is editor/touch-bar.ts.
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { T } from "../i18n";
import { changeOf, leaveChange, takeChange } from "./change-review";
import { matrixAt } from "./matrix-cells";
import { leavePlaces, placeState, stepPlace } from "./places";
import { partOf } from "./sel-bar";

export interface BarAct {
  /** main = the filled one at the right, quiet = the light ones, back = the round one at the left. */
  kind: "main" | "quiet" | "back";
  text: string;
  /** What a screen reader says when the text is only a sign. */
  label?: string;
  /** The key of a real keyboard that does the same. */
  key?: "Tab" | "Esc" | "⇧Tab";
  off?: boolean;
  run(view: EditorView): void;
}
/** What the note shows at the cursor, for the bar (editor/ghost-field.ts barSource). */
export interface BarSource {
  text: string; hint: string; busy: boolean; replace: boolean;
  onAccept?: (view: EditorView) => void;
  onDismiss?: (view: EditorView) => void;
  /** An AI task, or a request about to be sent: which state it shows, and what the keys do there. */
  task?: {
    dismiss: (view: EditorView) => void;
    run?: (view: EditorView, what: "prev" | "next" | "talk") => void;
    state: string;
    /** [the one shown, how many]. */
    versions?: [number, number];
    /** A request about to be sent has other choices (what to do with pictures nearby): a button steps through them. */
    choices?: boolean;
  };
}
/** On an answer AI wrote for you: go on talking about it. */
const talkWord = () => T("展开聊", "Discuss");
export interface BarModel { words: string; acts: BarAct[] }

/** Task states where the main button sends something to AI. */
const SEND = ["ask", "ask-deep", "ask-go", "task-change-go"];

/** The buttons for a gray text or its box (null = there is nothing to decide: words only). */
export function ghostBar(w: BarSource, typed: string): BarModel | null {
  const { task, onAccept } = w, state = task?.state ?? "", acts: BarAct[] = [];
  const main = (text: string) => { if (onAccept) acts.push({ kind: "main", text, key: "Tab", run: onAccept }); };
  const send = SEND.includes(state), run = task?.run;
  if (task) acts.push({ kind: "quiet", key: "Esc", run: task.dismiss, text: state === "task" ? T("先收起", "Close") : state.startsWith("task-change") ? T("不改了", "Leave it") : T("取消", "Cancel") });
  else if (w.text && w.onDismiss) acts.push({ kind: "quiet", text: T("不要", "No"), key: "Esc", run: w.onDismiss });
  // (with several versions there is no room for it, and its lantern opens the discussion then)
  if (state === "task" && run && !task?.versions) acts.push({ kind: "quiet", text: talkWord(), run: v => run(v, "talk") });
  if (send && run && task?.choices) acts.push({ kind: "quiet", text: T("换一种", "Other"), run: v => run(v, "next") });
  // Several versions of an answer: step through them
  if (state === "task" && run && task?.versions) {
    const [at, n] = task.versions;
    acts.push({ kind: "quiet", text: "‹", label: T("上一版", "Older version"), off: at <= 1, run: v => run(v, "prev") }, { kind: "quiet", text: "›", label: T("下一版", "Newer version"), off: at >= n, run: v => run(v, "next") });
  }
  if (state === "task-error") main(T("↻ 再试一次", "↻ Try again"));
  else if (w.text && !w.busy) main(T("✓ 用它", "✓ Use it"));
  else if (send) main(T("✓ 发给 AI", "✓ Ask AI"));
  else if (/ · 点 ✓| · tap ✓/.test(w.hint)) main(T("✓ 打开", "✓ Open"));
  if (!acts.length) return null;
  return { words: task?.versions && state === "task" ? `${task.versions[0]} / ${task.versions[1]}` : w.replace && !/^\s*(?:```|\|)/.test(typed) ? typed : "", acts };
}

/** The buttons for a part of a drawing you picked (a box of a flowchart, a bar of a progress chart), AI last; or for a
 *  change of AI's shown in its place. They need no keyboard: the bar then stands at the bottom of the screen. */
export function pickedBar(state: EditorState): BarModel | null {
  if (changeOf(state)) return { words: "", acts: [
    { kind: "quiet", text: T("不要", "No"), key: "Esc", run: v => { leaveChange(v); } },
    { kind: "main", text: T("✓ 用它", "✓ Use it"), key: "Tab", run: v => { takeChange(v); } }] };
  const p = partOf(state);
  return p && { words: p.part.words ?? "", acts: p.part.btns.map(b => ({ kind: b.ai ? "main" : "quiet", text: b.ai ? T("✦ 让 AI 改", "✦ Ask AI") : b.label, label: b.tag, run: v => p.press(v, b) })) };
}

/** The buttons while a template is being filled in: back, how far, done, next (null = not in one). */
export function placesBar(state: EditorState): BarModel | null {
  const p = placeState(state);
  if (!p) return null;
  const last = p.at >= p.n - 1, cells = !!matrixAt(state);
  const acts: BarAct[] = [];
  if (p.n > 1) acts.push({ kind: "back", text: "‹", label: T("上一格", "The place before"), key: "⇧Tab", off: p.at === 0, run: v => { stepPlace(v, -1); } });
  if (!last) acts.push({ kind: "quiet", text: T("完成", "Done"), run: v => { leavePlaces(v); } });
  acts.push({ kind: "main", key: "Tab", text: last ? (p.lines ? T("写下一行", "New line") : T("完成", "Done")) : cells ? T("下一格 ›", "Next cell ›") : T("下一处 ›", "Next ›"), run: v => { stepPlace(v, 1); } });
  return { words: p.n > 1 ? `${p.at + 1} / ${p.n}` : "", acts };
}
