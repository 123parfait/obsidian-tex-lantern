// What shows at the cursor for an AI task: its state while it waits or works, its answer once it is ready (with the
// version it shows), the change you are typing on that answer, or the request you are writing about
// selected text. Built from the task and its mark; nothing here asks AI or changes the note.
import { type NeedOffer, whereOutside } from "./task-need";
import type { EditorState } from "@codemirror/state";
import type { Suggestion } from "../core";
import { inOnePiece } from "../editor/guard";
import { selTarget } from "../editor/sel-guard";
import { gapAt, keepBreak } from "../editor/table-range";
import type { Ghost } from "../editor/state";
import { TaskMark, closedTask, markAt, taskMarks } from "../editor/task-marks";
import { KEYS, T as plainT, withKeys } from "../i18n";
import { platform } from "../platform";
import { Task, answerOf } from "../tasks/types";
import { aiHintText } from "../i18n/ai-errors";
import type { SourcesHost } from "../core/source";
import type { Round } from "../discuss/talks";
import { forNote } from "../discuss/to-note";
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
  /** The round of its discussion that holds the answer shown: what that rests on (sources, numbers found nowhere). */
  roundOf?(t: Task): Round | undefined;
  /** How the sentences it rests on stand now, and going there. */
  from?: SourcesHost;
  /** What AI lacks, found outside the range (「会读」 layer 2): offered here, Tab gives it. */
  offer?(talk: number): NeedOffer | undefined;
}

const one = (s: Suggestion): Ghost => ({ items: [s], index: 0 });

/** Why a task failed, in a few plain words (a deep request has its own, longer time limit). */
function failText(t: Task): string {
  if (t.error === "empty") return T("⚠ AI 这次没给出答案", "⚠ AI gave no answer this time");
  if (t.error === "timeout" && t.mode === "deep") return T("⚠ AI 3 分钟一个字都没写，先停了（Tab 再试）", "⚠ AI wrote nothing for 3 minutes, so it was stopped (Tab tries again)");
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
  // A request from the box: its 灯痕 says it is waiting or thinking, and a deep answer is read in its box (opened by a
  // click on the 灯痕 or the AI key). Only a quick answer shows as gray text, being written or ready to take
  if (m.point && (t.state === "queued" || (deep && (t.state === "running" || t.state === "ready")))) return null;
  if (m.point && t.state === "running" && !again) return t.partial ? one({ ...base, id: "task-run", insert: t.partial, hint: "" }) : null;
  if (t.state === "queued") return one({ ...base, id: "task-queue", insert: "", hint: T("⏳ 排队中：前面的写完就轮到它，可以先去写别的（Esc 取消）", "⏳ Waiting in line: it starts when the ones before it are done, keep writing meanwhile (Esc to cancel)") });
  if (t.state === "running") return one({ ...base, id: "task-run", insert: t.partial, hint: again
    ? T("✨ AI 在改…可以先去写别的（Esc 不改了，回到上一版）", "✨ AI is changing it… keep writing (Esc to stop and keep the version before)")
    : deep ? T("✨ AI 在仔细想…", "✨ AI is thinking it through… ") + (t.partly ? T("笔记较长，只读了这里前后的一部分。", "(long note: only the part around here was read) ") : "")
        + T("可以先去写别的，好了它在这里等你（Esc 取消）", "keep writing, the answer will wait here (Esc to cancel)")
      : T("✨ AI 在写…可以先去写别的，好了它在这里等你（Esc 取消）", "✨ AI is writing… keep writing, the answer will wait here (Esc to cancel)") });
  if (t.state === "failed") return one({ ...base, id: "task-error", insert: "", hint: failText(t) + T("，按 Tab 再试一次（Esc 取消）", ", Tab to try again (Esc to cancel)") });
  // AI asked you something first: its question shows here, never as text to take. Your reply is typed after the request
  const o = t.asked && m.base === undefined ? d.offer?.(t.talk) : undefined, p = o?.parts[0];
  if (o && p) return one({ ...base, id: "task-need", insert: "", hint: T(`💬 AI 还缺：${o.words} · 在${whereOutside(t.note, p.path)}找到《${p.name}》 · Tab 给它读（Esc 先放着）`, `💬 AI lacks: ${o.words} · found in ${whereOutside(t.note, p.path)}: “${p.name}” · Tab lets it read that (Esc leaves it)`) });
  if (t.asked && m.base === undefined) return one({ ...base, id: "task-ask", insert: "", hint: T(`💬 AI 想先问你：${t.asked}`, `💬 AI asks first: ${t.asked}`)
    + T("　接着打 " + d.trigger() + " 写你的回答，按 Tab 发出（Esc 先放着）", "   Type " + d.trigger() + " and your reply right after, Tab sends it (Esc leaves it for now)") });
  const item = m.base === undefined ? answerItem(d, t, m, base, state) : changeItem(d, t, m, base, doc.sliceString(m.base, m.to));
  if (d.preview) showPreview(d.preview, state, t, m, item);
  return one(item);
}

/** At a request whose discussion is folded: how it is going, in a few words, and that Tab opens it. */
export function foldHint(id: string, partly = false): string {
  const what = id === "task-run" ? T("AI 在想", "AI is thinking") : id === "task-queue" ? T("排队中", "Waiting in line")
    : id === "task-error" ? T("这次没问成", "That did not go through") : id === "task-ask" ? T("AI 想先问你", "AI asks you first") : T("讨论好了", "Discussion ready");
  return what + (partly ? " · " + PARTLY() : "") + (platform.touch ? T(" · 点 ✓ 打开", " · tap ✓ to open") : T(" · Tab 打开", " · Tab to open"));
}

/** A long note: the deep request read only the part around it. Said so, so nobody thinks the whole note was checked. */
const PARTLY = () => T("笔记较长，只读了这里前后的一部分", "long note: only the part around here was read");

type Base = Pick<Suggestion, "from" | "to" | "pos" | "replace" | "math" | "keepHint" | "task" | "aiKind">;

/** An answer as it goes in at its request: a table, a list or a diagram asked for in a line of text gets lines of its own. */
function spaced(state: EditorState, t: Task, m: TaskMark, words: string): string {
  if (t.math) return words;
  const { lead, tail } = gapAt(state.doc, m.from, m.to, words);
  return lead + words + tail;
}

/** The finished answer: Tab takes all of it. With more than one version, the hint says which keys show the others. */
function answerItem(d: TaskGhostDeps, t: Task, m: TaskMark, base: Base, state: EditorState): Suggestion {
  const answer = answerOf(t), round = d.roundOf?.(t), words = forNote(answer, round ?? { answer }), insert = m.sel === undefined ? spaced(state, t, m, words) : keepBreak(state.sliceDoc(m.sel, m.from), words), trigger = d.trigger(), deep = t.mode === "deep", selected = m.sel !== undefined;
  const n = t.versions.length, keys = !platform.touch, notes: string[] = [];
  if (n > 1) notes.push(T(`第 ${t.shown + 1}/${n} 版`, `version ${t.shown + 1} of ${n}`) + (keys ? T(`，${KEYS.prev} 上一版，${KEYS.next} 下一版`, `, ${KEYS.prev} older, ${KEYS.next} newer`) : ""));
  if (t.cut && t.cut === answer) notes.push(T("太长，后面的没写完", "it got too long: the rest is missing")
    + (selected || t.math ? "" : T("，收下后再打 " + trigger + "，在框里写「继续」就接着写", ": take it, then type " + trigger + " and write “go on” in the box to continue")));
  if (t.partly) notes.push(PARTLY());
  const what = t.error ? T("⚠ 这次没问成，这还是之前的回答", "⚠ That did not go through, this is still the answer from before")
    : selected ? T("✨ AI 改好的（原文还没动）", "✨ Changed by AI (your text is untouched so far)")
      : deep ? T("✨ AI 想好了", "✨ Thought through by AI") : T("✨ AI 写好的", "✨ Written by AI");
  // An answer that does not lean on the text around it is worth keeping: the same words get it again without AI
  // (never one that rests on your notes, or that has a number found nowhere: those are only true where they were said)
  const own = !t.read?.length && !round?.sources?.length && !round?.marks?.some(x => x.is !== "plain" && x.is !== "known");
  const keep = own && !deep && !selected && !t.round && t.request && !needsContext(t.request) ? { kind: "ask" as const, intent: t.request, tex: words, name: "" } : undefined;
  return { ...base, id: "task", insert, hint: what + (notes.length ? T("（", " (") + notes.join(T("；", "; ")) + T("）", ")") : ""), learnAs: keep,
    taskUi: { versions: n > 1 ? [t.shown + 1, n] : undefined, ...(round && (round.marks || round.read) ? { rests: { answer, sources: round.sources, marks: round.marks, read: round.read }, from: d.from } : {}) },
    // Selected text: the answer takes its place, and the request typed after it goes first, outside undo
    ...(selected ? { to: m.from, drop: { from: m.from, to: m.to }, reviews: !t.math && !inOnePiece(state, m.sel!, m.from) } : {}) };
}

/** A follow-up being typed on the answer (";;换成标幺值", ";;为什么"): nothing is sent until Tab. The answer stays in view. */
function changeItem(d: TaskGhostDeps, t: Task, m: TaskMark, base: Base, typed: string): Suggestion {
  const c = changeIn(typed, d.trigger());
  if (!d.aiOn()) return { ...base, id: "task-change", insert: "", hint: T("这个要 AI 才能改：先在设置里打开 AI", "This needs AI: turn AI on in the settings first") };
  if (!c || !c.request) return { ...base, id: "task-change", insert: "", hint: !c ? T("再打一个分号：接着这个回答问或改…", "One more semicolon: ask about this answer or change it…")
    : c.deep ? T("讨论问题：写下你的问题，或要怎么改…（Esc 不问了）", "Ask: type your question, or how to change it… (Esc to leave it)")
      : T("接着问或改：写下你的问题，或要怎么改…（Esc 不问了）", "Ask or change: type your question, or how to change it… (Esc to leave it)") };
  return { ...base, id: "task-change-go", insert: "", hint: c.deep
    ? T("按 Tab 让 AI 仔细想（是问题就只回答，要改才重写；更慢，也更费额度；Esc 不问了）", "Tab to let AI think it through (a question is only answered, a change rewrites; slower, uses more quota; Esc to leave it)")
    : T("按 Tab 发给 AI：是问题就只回答，要改才重写（Esc 不问了）", "Tab sends it to AI: a question is only answered, a change rewrites (Esc to leave it)") };
}

/** How the note will look once the answer is taken: the whole request is replaced, wherever in it the cursor stands. */
function showPreview(preview: (state: EditorState, items: Suggestion[]) => void, state: EditorState, t: Task, m: TaskMark, item: Suggestion) {
  const answer = answerOf(t);
  // Plain words would look just like the gray text: no second picture of the same answer (user 12-20)
  if (m.point && m.sel === undefined && !/[$\\]|^\s*[|#>*+-]\s|\*\*|`/m.test(answer)) return;
  if (m.sel !== undefined && !t.math) { item.preview = { md: answer }; return; } // the new text for the selection
  const whole: Suggestion = { ...item, id: "task", from: m.sel ?? m.from, pos: m.to, insert: m.sel === undefined ? spaced(state, t, m, answer) : answer, preview: undefined };
  preview(state, [whole]);
  item.preview = whole.preview;
}

/**
 * A task that has a discussion: never the old gray answer there. Open: the box says it all (Tab and Esc act on the
 * box, editor/task-keys.ts). Folded: one short line, and Tab opens the box first, so nothing goes in unseen.
 */
export function boxedGhost(g: Ghost, box: "open" | "folded", partly: (task: number) => boolean): Ghost {
  const open = box === "open";
  return { ...g, items: g.items.map(x => ({ ...x, id: open ? "task-box" : "task-fold", insert: "", hint: open ? "" : foldHint(x.id, x.task !== undefined && partly(x.task)), preview: undefined, learnAs: undefined, taskUi: undefined })) };
}
