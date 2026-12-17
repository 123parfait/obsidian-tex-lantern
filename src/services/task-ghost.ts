// What shows at the cursor for an AI task: its state while it waits or works, its answer once it is ready (with the
// version and the pieces it has), the change you are typing on that answer, or the request you are writing about
// selected text. Built from the task and its mark; nothing here asks AI or changes the note.
import type { EditorState } from "@codemirror/state";
import type { Suggestion } from "../core";
import { selTarget } from "../editor/sel-guard";
import type { Ghost } from "../editor/state";
import { TaskMark, closedTask, markAt, taskMarks } from "../editor/task-marks";
import { KEYS, T as plainT, withKeys } from "../i18n";
import { platform } from "../platform";
import { piecesOf } from "../tasks/pieces";
import { Task, answerOf } from "../tasks/types";
import { aiHintText } from "./ai-errors";
import { changeIn, countChars, needsContext, selectionItems } from "./ask";

/** Texts here name Tab and Esc: shown as the keys you chose, or as the ✓ / ✕ buttons on a phone. */
const T = (zh: string, en: string) => withKeys(plainT(zh, en));

export interface TaskGhostDeps {
  get(id: number): Task | undefined;
  trigger(): string;
  /** AI may be asked with Tab here (shown in the hint of a request being written). */
  aiOn(): boolean;
  /** Fills in what the note will look like once the answer is taken (null = previews are off). */
  preview: ((state: EditorState, items: Suggestion[]) => void) | null;
}

const one = (s: Suggestion): Ghost => ({ items: [s], index: 0 });

/** The key that takes the last piece back: the "one word" key with the arrow turned round ("" = it has no arrow). */
export const backKeyLabel = () => (KEYS.word.includes("→") ? KEYS.word.replace("→", "←") : "");

/** Why a task failed, in a few plain words (a deep request has its own, longer time limit). */
function failText(t: Task): string {
  if (t.error === "empty") return T("⚠ AI 这次没给出答案", "⚠ AI gave no answer this time");
  if (t.error === "timeout" && t.mode === "deep") return T("⚠ AI 3 分钟没想完，先停了", "⚠ AI did not finish in 3 minutes, so it was stopped");
  return aiHintText(t.error);
}

/** The gray text for the cursor of this state when it stands on an AI task or on a request about selected text. */
export function taskGhostAt(d: TaskGhostDeps, state: EditorState): Ghost | null {
  const sel = state.selection.main;
  if (!sel.empty) return null;
  const head = sel.head, doc = state.doc;
  // A request being written right after selected text: it will change that text
  const target = state.field(selTarget, false);
  if (target && head > target.to && head <= target.end) {
    const c = changeIn(doc.sliceString(target.to, head), d.trigger());
    return c ? { items: selectionItems(c, countChars(doc.sliceString(target.from, target.to)), target.to, head, d.aiOn()), index: 0 } : null;
  }
  const marks = state.field(taskMarks, false);
  const m = marks?.length ? markAt(marks, head) : null, t = m ? d.get(m.id) : undefined;
  if (!m || !t || state.field(closedTask, false) === t.id) return null;
  const base = { from: m.sel ?? m.from, to: m.to, pos: head, replace: true, math: t.math, keepHint: true, task: t.id, aiKind: t.mode };
  const deep = t.mode === "deep", again = t.versions.length > 0;
  if (t.state === "queued") return one({ ...base, id: "task-queue", insert: "", hint: T("⏳ 排队中：前面的写完就轮到它，可以先去写别的（Esc 取消）", "⏳ Waiting in line: it starts when the ones before it are done, keep writing meanwhile (Esc to cancel)") });
  if (t.state === "running") return one({ ...base, id: "task-run", insert: t.partial, hint: again
    ? T("✨ AI 在改…可以先去写别的（Esc 不改了，回到上一版）", "✨ AI is changing it… keep writing (Esc to stop and keep the version before)")
    : deep ? T("✨ AI 在仔细想…", "✨ AI is thinking it through… ") + (t.partly ? T("笔记较长，只读了这里前后的一部分。", "(long note: only the part around here was read) ") : "")
        + T("可以先去写别的，好了它在这里等你（Esc 取消）", "keep writing, the answer will wait here (Esc to cancel)")
      : T("✨ AI 在写…可以先去写别的，好了它在这里等你（Esc 取消）", "✨ AI is writing… keep writing, the answer will wait here (Esc to cancel)") });
  if (t.state === "failed") return one({ ...base, id: "task-error", insert: "", hint: failText(t) + T("，按 Tab 再试一次（Esc 取消）", ", Tab to try again (Esc to cancel)") });
  // AI asked you something first: its question shows here, never as text to take. Your reply is typed after the request
  if (t.asked && m.base === undefined) return one({ ...base, id: "task-ask", insert: "", hint: T(`💬 AI 想先问你：${t.asked}`, `💬 AI asks first: ${t.asked}`)
    + T("　接着打 " + d.trigger() + " 写你的回答，按 Tab 发出（Esc 先放着）", "   Type " + d.trigger() + " and your reply right after, Tab sends it (Esc leaves it for now)") });
  const item = m.base === undefined ? answerItem(t, m, base, d.trigger()) : changeItem(d, t, m, base, doc.sliceString(m.base, m.to));
  if (d.preview) showPreview(d.preview, state, t, m, item);
  return one(item);
}

/** A long note: the deep request read only the part around it. Said so, so nobody thinks the whole note was checked. */
const PARTLY = () => T("笔记较长，只读了这里前后的一部分", "long note: only the part around here was read");

type Base = Pick<Suggestion, "from" | "to" | "pos" | "replace" | "math" | "keepHint" | "task" | "aiKind">;

/** The finished answer: Tab takes all of it. With more than one version or piece, the hint says which keys do what. */
function answerItem(t: Task, m: TaskMark, base: Base, trigger: string): Suggestion {
  const insert = answerOf(t), deep = t.mode === "deep", selected = m.sel !== undefined;
  const pieces = selected || t.math ? 1 : piecesOf(insert).length, took = m.took?.length ?? 0, n = t.versions.length;
  const keys = !platform.touch, back = backKeyLabel(), notes: string[] = [];
  if (n > 1) notes.push(T(`第 ${t.shown + 1}/${n} 版`, `version ${t.shown + 1} of ${n}`) + (keys ? T(`，${KEYS.prev} 上一版，${KEYS.next} 下一版`, `, ${KEYS.prev} older, ${KEYS.next} newer`) : ""));
  if (pieces > 1) notes.push(T(`分 ${pieces} 段`, `${pieces} pieces`) + (keys ? T(`，${KEYS.word} 只收亮着的这一段`, `, ${KEYS.word} takes only the lit one`) : ""));
  if (took && keys && back) notes.push(T(`${back} 撤回上一段`, `${back} takes the last piece back`));
  if (t.cut && t.cut === insert) notes.push(T("太长，后面的没写完", "it got too long: the rest is missing")
    + (selected || t.math ? "" : T("，收下后在下一行打 " + trigger + "继续 就接着写", ": take it, then type " + trigger + "go on on the next line to continue")));
  if (t.partly) notes.push(PARTLY());
  const what = t.error ? T("⚠ 这次没改成，还是上一版", "⚠ The change did not work, this is still the version before")
    : selected ? T("✨ AI 改好的（原文还没动）", "✨ Changed by AI (your text is untouched so far)")
      : deep ? T("✨ AI 想好了", "✨ Thought through by AI") : T("✨ AI 写好的", "✨ Written by AI");
  // An answer that does not lean on the text around it is worth keeping: the same words get it again without AI
  const keep = !deep && !selected && !took && !t.round && t.request && !needsContext(t.request) ? { kind: "ask" as const, intent: t.request, tex: insert, name: "" } : undefined;
  return { ...base, id: "task", insert, hint: what + (notes.length ? T("（", " (") + notes.join(T("；", "; ")) + T("）", ")") : ""), learnAs: keep,
    taskUi: { versions: n > 1 ? [t.shown + 1, n] : undefined, pieces, took },
    // Selected text: the answer takes its place, and the request typed after it goes first, outside undo
    ...(selected ? { to: m.from, drop: { from: m.from, to: m.to } } : {}) };
}

/** A change being typed on the answer (";;换成标幺值"): nothing is sent until Tab. The answer stays in view. */
function changeItem(d: TaskGhostDeps, t: Task, m: TaskMark, base: Base, typed: string): Suggestion {
  const c = changeIn(typed, d.trigger());
  if (!d.aiOn()) return { ...base, id: "task-change", insert: "", hint: T("这个要 AI 才能改：先在设置里打开 AI", "This needs AI: turn AI on in the settings first") };
  if (!c || !c.request) return { ...base, id: "task-change", insert: "", hint: !c ? T("再打一个分号：接着改上一版…", "One more semicolon: change the version you have…")
    : c.deep ? T("深度分析，接着改上一版：写下你的问题…（Esc 不改了）", "Deep analysis on the version you have: type your question… (Esc to leave it)")
      : T("继续修改上一版：写下要怎么改…（Esc 不改了）", "Change the version you have: type how… (Esc to leave it)") };
  return { ...base, id: "task-change-go", insert: "", hint: c.deep
    ? T("按 Tab 让 AI 仔细想着改这一版（更慢，也更费额度；Esc 不改了）", "Tab to let AI think it through and change this version (slower, uses more quota; Esc to leave it)")
    : T("按 Tab 让 AI 按这个要求改这一版（Esc 不改了）", "Tab to let AI change this version as asked (Esc to leave it)") };
}

/** How the note will look once the answer is taken: the whole request is replaced, wherever in it the cursor stands. */
function showPreview(preview: (state: EditorState, items: Suggestion[]) => void, state: EditorState, t: Task, m: TaskMark, item: Suggestion) {
  const answer = answerOf(t);
  if (m.sel !== undefined && !t.math) { item.preview = { md: answer }; return; } // the new text for the selection
  const parts = item.taskUi?.pieces && item.taskUi.pieces > 1 ? piecesOf(answer) : [answer];
  const whole: Suggestion = { ...item, id: "task", from: m.sel ?? m.from, pos: m.to, insert: parts[0], preview: undefined };
  preview(state, [whole]);
  if (whole.preview && parts.length > 1) whole.preview.rest = parts.slice(1).join("");
  item.preview = whole.preview;
}
