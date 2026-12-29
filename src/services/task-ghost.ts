// What shows at the cursor for an AI task: its state while it waits or works, its answer once it is ready (with the
// version it shows), the change you are typing on that answer, or the request you are writing about
// selected text. Built from the task and its mark; nothing here asks AI or changes the note.
import { askLineOf, splitAsk } from "../context/ask-options";
import { UNCLEAR } from "../context/only-text";
import { type NeedOffer, whereOutside } from "./task-need";
import type { EditorState, Text } from "@codemirror/state";
import type { Suggestion } from "../core";
import { editorLivePreviewField } from "obsidian";
import { thingIn } from "../editor/thing";
import { inOnePiece } from "../editor/guard";
import { selTarget } from "../editor/sel-guard";
import { gapAt, keepBreak } from "../editor/table-range";
import type { Ghost } from "../editor/state";
import { TaskMark, closedTask, isUnder, markAt, taskMarks } from "../editor/task-marks";
import { talkUi } from "../editor/talk-ui";
import { KEYS, T as plainT, withKeys } from "../i18n";
import { platform } from "../platform";
import { Task, answerOf } from "../tasks/types";
import { aiHintText } from "../i18n/ai-errors";
import type { SourcesHost } from "../core/source";
import type { Round } from "../discuss/talks";
import { forNote, ownNumbers } from "../discuss/to-note";
import { answerWords, otherWords } from "../editor/source-rows";
import { lacksWords } from "../context/missing";
import { basisOf } from "../learning/ai-memory";
import { saysNoSource } from "../papers/cite";
import type { Stand } from "../core/stand";
import { standWords } from "../papers/stand-words";
import { asksSource, proofOf } from "../papers/proof";
import { type Rewrite, rewriteOf } from "../editor/review-hunks";
import { type ThingDeps, thingItem } from "./thing-ghost";
import { changeIn, countChars, selectionItems } from "./ask";

/** Texts here name Tab and Esc: shown as the keys you chose, or as the ✓ / ✕ buttons on a phone. */
const T = (zh: string, en: string) => withKeys(plainT(zh, en));

export interface TaskGhostDeps extends ThingDeps {
  get(id: number): Task | undefined;
  trigger(): string;
  /** AI may be asked with Tab here (shown in the hint of a request being written). */
  aiOn(): boolean;
  /** Fills in what the note will look like once the answer is taken (null = previews are off). */
  preview: ((state: EditorState, items: Suggestion[]) => void) | null;
  /** The round of its discussion that holds the answer shown: what that rests on (sources, numbers found nowhere). */
  roundOf?(t: Task): Round | undefined;
  /** The round in which it only said something (no source was found for your text). */
  askedOf?(t: Task): Round | undefined;
  /** How the sentences it rests on stand now, and going there. */
  from?: SourcesHost;
  /** What AI lacks, found outside the range (「笔记范围」 layer 2): offered here, Tab gives it. */
  offer?(talk: number): NeedOffer | undefined;
}

const inTableAt = (doc: Text, from: number, at: number) => { const x = thingIn(doc, from, at); return x?.kind === "table" && x.to === at; };
const one = (s: Suggestion): Ghost => ({ items: [s], index: 0 });

/** Why a task failed, in a few plain words (a deep request has its own, longer time limit). */
function failText(t: Task): string {
  if (t.error === "empty") return T("⚠ AI 这次没给出答案", "⚠ AI gave no answer this time");
  if (t.error === "timeout" && t.mode === "deep") return T("⚠ AI 3 分钟一个字都没写，先停了（Tab 再试）", "⚠ AI wrote nothing for 3 minutes, so it was stopped (Tab tries again)");
  return aiHintText(t.error);
}

/** What to do comes first, then the beginning of what AI wrote (all of it is in the discussion). */
function unclearText(said: string, trigger: string): string {
  const words = said.trim().replace(/\s+/g, " "), cut = words.length > UNCLEAR_SHOWN ? words.slice(0, UNCLEAR_SHOWN).trimEnd() + "…" : words;
  return T(`💬 分不清哪些是改好的文字，所以没有写进正文。接着打 ${trigger} 再说一次要怎么改，按 Tab 发出（Esc 先放着）。AI 写的是：${cut}`,
    `💬 It is not clear which part is the new text, so nothing went into the note. Type ${trigger} and say again how to change it, Tab sends it (Esc leaves it for now). AI wrote: ${cut}`);
}
const UNCLEAR_SHOWN = 80;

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
  const m = marks?.length ? markAt(marks, head, doc) : null, t = m ? d.get(m.id) : undefined;
  if (!m || !t || state.field(closedTask, false) === t.id) return null;
  // The note ends with the table it is about: Obsidian draws the table over this place, so nothing would be seen (nor
  // count as read). A finished change is drawn over it (thing-ghost.ts)
  if (m.point && t.state !== "ready" && m.sel !== undefined && head === doc.length && state.field(editorLivePreviewField, false) && inTableAt(doc, m.sel, head)) return null;
  // The box of another discussion asked at the same place is open: you are in that one, and Tab takes its answer
  const open = state.field(talkUi, false)?.open ?? [];
  if (open.length && !open.includes(t.talk) && marks!.some(x => x !== m && markAt([x], head, doc) && open.includes(d.get(x.id)?.talk ?? NaN))) return null;
  const base = { from: m.sel ?? m.from, to: m.to, pos: head, replace: true, math: t.math, keepHint: true, task: t.id, aiKind: t.mode };
  const deep = t.mode === "deep", again = t.versions.length > 0;
  // A request from the box: its 灯痕 says it is waiting or thinking, and a deep answer is read in its box (opened by a
  // click on the 灯痕 or the AI key). Only a quick answer shows at its place
  if (m.point && (t.state === "queued" || (deep && (t.state === "running" || t.state === "ready")))) return null;
  // Being written: only the lantern is lit, the answer comes once and whole (user 12-27). Tab does nothing there yet
  if (m.point && t.state === "running") return one({ ...base, id: "task-run", insert: "", hint: "" });
  if (t.state === "queued") return one({ ...base, id: "task-queue", insert: "", hint: T("⏳ 排队中：前面的写完就轮到它，可以先去写别的（Esc 取消）", "⏳ Waiting in line: it starts when the ones before it are done, keep writing meanwhile (Esc to cancel)") });
  if (t.state === "running") return one({ ...base, id: "task-run", insert: "", hint: again
    ? T("✨ AI 在改…可以先去写别的（Esc 不改了，回到上一版）", "✨ AI is changing it… keep writing (Esc to stop and keep the version before)")
    : deep ? T("✨ AI 在仔细想…", "✨ AI is thinking it through… ") + (t.partly ? T("笔记较长，只读了这里前后的一部分。", "(long note: only the part around here was read) ") : "")
        + T("可以先去写别的，好了它在这里等你（Esc 取消）", "keep writing, the answer will wait here (Esc to cancel)")
      : T("✨ AI 在写…可以先去写别的，好了它在这里等你（Esc 取消）", "✨ AI is writing… keep writing, the answer will wait here (Esc to cancel)") });
  if (t.state === "failed") return one({ ...base, id: "task-error", insert: "", hint: failText(t) + T("，按 Tab 再试一次（Esc 取消）", ", Tab to try again (Esc to cancel)") });
  // AI asked you something first: its question shows here, never as text to take. Your reply is typed after the request
  const o = t.asked && m.base === undefined ? d.offer?.(t.talk) : undefined, p = o?.parts[0];
  if (o && p) return one({ ...base, id: "task-need", insert: "", hint: T(`💬 AI 还缺：${o.words} · 在${whereOutside(t.note, p.path)}找到《${p.name}》 · Tab 带上它再答（Esc 先放着）`, `💬 AI lacks: ${o.words} · found in ${whereOutside(t.note, p.path)}: “${p.name}” · Tab lets it read that (Esc leaves it)`) });
  if (t.asked?.startsWith(UNCLEAR()) && m.base === undefined) return one({ ...base, id: "task-ask", insert: "", hint: unclearText(t.asked.slice(UNCLEAR().length), d.trigger()) });
  if (t.asked && saysNoSource(t.asked) && m.base === undefined) return one({ ...base, id: "task-ask", insert: "", hint: "✨ " + t.asked.split("\n")[0] + T("（Esc 收起）", " (Esc closes this)"), taskUi: { quotes: quotesOf(d.askedOf?.(t)?.stands), from: d.from } });
  if (t.asked && m.base === undefined) return one({ ...base, id: "task-ask", insert: "", hint: T(`💬 AI 想先问你：${askLineOf(t.asked)}`, `💬 AI asks first: ${askLineOf(t.asked)}`)
    + (splitAsk(t.asked).options.length ? (platform.touch ? T("　点 ✓ 打开，再点一个答案", "   ✓ opens it, then tap an answer") : T("　按 Tab 打开，再按数字选（Esc 先放着）", "   Tab opens it, then a number chooses (Esc leaves it for now)"))
      : T("　接着打 " + d.trigger() + " 写你的回答，按 Tab 发出（Esc 先放着）", "   Type " + d.trigger() + " and your reply right after, Tab sends it (Esc leaves it for now)")) });
  return one(m.base === undefined ? answerItem(d, t, m, base, state) : changeItem(d, t, m, base, doc.sliceString(m.base, m.to)));
}

/** The answer of a request from the box as it stands at its place while the cursor is elsewhere (editor/stays.ts). */
export function answerAway(d: TaskGhostDeps, state: EditorState, id: number): Suggestion | null {
  const marks = state.field(taskMarks, false) ?? [], m = marks.find(x => x.id === id), t = d.get(id);
  if (!m?.point || t?.state !== "ready" || t.asked || t.mode === "deep" || isUnder(marks, m)) return null;
  return answerItem(d, t, m, { from: m.sel ?? m.from, to: m.to, pos: m.to, replace: true, math: t.math, keepHint: true, task: t.id, aiKind: t.mode }, state);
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

/** With more than one version: which one this is, and the keys that show the others. */
const versionWords = (t: Task) => (t.versions.length < 2 ? "" : T(`第 ${t.shown + 1}/${t.versions.length} 版`, `version ${t.shown + 1} of ${t.versions.length}`) + (platform.touch ? "" : T(`（${KEYS.prev} ${KEYS.next} 换一版）`, ` (${KEYS.prev} ${KEYS.next} for another)`)));
/** What went wrong with it, in orange. */
const troubles = (t: Task) => [t.error ? T("这次没问成，这还是之前的回答", "that did not go through, this is still the answer from before") : "", t.cut && t.cut === answerOf(t) ? T("太长，后面的没写完（点灯笼写「继续」就接着写）", "it got too long: the rest is missing (click the lantern and write “go on”)") : ""].filter(Boolean);

/** Worked out once for an answer: the cursor moving on does not compare it all again. */
let worked: { key: string; r: Rewrite } | null = null;
/** The sentences found for and against your text, to look at before Tab. */
const quotesOf = (stands: readonly Stand[] | undefined) => (stands ?? []).flatMap(s => s.quotes.map(q => ({ at: q.against && s.is !== "opposite" ? T(`${q.at} · 不同的说法`, `${q.at} · says otherwise`) : q.at, text: q.text, ...(q.link ? { link: q.link } : {}) })));

/** The finished rewrite of selected text, as its changes in that text (editor/review.ts). */
function rewriteItem(t: Task, m: TaskMark, base: Base, state: EditorState, neu: string, round?: Round, from?: SourcesHost): Suggestion {
  const old = state.sliceDoc(m.sel, m.from), seen = round?.marks ? ownNumbers(round, "new").map(x => x.text) : undefined, key = [t.id, t.shown, t.asking, seen?.join() ?? "-", old, neu].join("\u0000"), n = t.versions.length;
  if (worked?.key !== key) worked = { key, r: rewriteOf(old, neu, t.asking, seen) };
  const same = !worked.r.hunks.length, hint = versionWords(t);
  const warns = [...troubles(t), ...(round ? otherWords(round) : []), round?.marks?.some(x => x.is === "lost") ? T("有一句引用没找到原文", "one quoted sentence was not found") : ""].filter(Boolean);
  const says = round?.lacks ? [lacksWords(round.lacks)] : [];
  const out: Suggestion = { ...base, id: "task", insert: same ? "" : neu, hint, to: m.from, drop: { from: m.from, to: m.to },
    taskUi: { versions: n > 1 ? [t.shown + 1, n] : undefined, warns, says, ...(round && (round.marks || round.read) ? { rests: { answer: answerOf(t), sources: round.sources, marks: round.marks, read: round.read } } : {}) } };
  // A source for your sentence: AI said how far the document supports it (papers/stand.ts), that comes first
  const said = round?.stands && standWords(round.stands);
  if (said && !same) return { ...out, changes: worked.r, taskUi: { ...out.taskUi, from, quotes: quotesOf(round.stands), says: said.says, warns: [...troubles(t), ...said.warn] } };
  // A source for your sentence: what it rests on is shown before Tab (papers/proof.ts)
  const proof = same ? null : proofOf(old, neu, (t.sent ?? []).map(x => x.text), round?.sources?.map(x => x.quote));
  if (proof) out.taskUi = { ...out.taskUi, from, quotes: proof.quotes, warns: proof.lacks ? [proof.lacks] : warns };
  if (proof?.lacks) return { ...out, insert: "" };
  if (same && asksSource(t.asking)) return { ...out, hint: T("✨ AI 没找到能支持这句话的原文，没有改（Esc 收起）", "✨ AI found no sentence that supports this, and changed nothing (Esc closes this)") + (hint ? "　" + hint : "") };
  return same ? { ...out, hint: T("✨ AI 看过了，觉得不用改（Esc 收起）", "✨ AI looked at it and would change nothing (Esc closes this)") + (hint ? "　" + hint : "") } : { ...out, changes: worked.r };
}

/** The finished answer: Tab takes all of it. */
function answerItem(d: TaskGhostDeps, t: Task, m: TaskMark, base: Base, state: EditorState): Suggestion {
  const answer = answerOf(t), round = d.roundOf?.(t), words = forNote(answer, round ?? { answer }), insert = m.sel === undefined ? spaced(state, t, m, words) : keepBreak(state.sliceDoc(m.sel, m.from), words), deep = t.mode === "deep", selected = m.sel !== undefined;
  const n = t.versions.length, thing = thingItem(d, t, m, state, words, round, { ...base, id: "task", insert: "", hint: versionWords(t), taskUi: { versions: n > 1 ? [t.shown + 1, n] : undefined, warns: troubles(t) } });
  if (thing) return thing;
  if (selected && !t.math && !inOnePiece(state, m.sel!, m.from)) return rewriteItem(t, m, base, state, insert, round, d.from);
  const beside = round?.marks || round?.lacks ? answerWords({ answer, lacks: round.lacks, sources: round.sources, marks: round.marks }, t.asking) : { warn: [], says: [] };
  // Kept: the same words get it again without AI, but only where the same text stands before them (user 12-29)
  // (never one that rests on your notes, or that has a number found nowhere: those are only true where they were said)
  const own = !t.read?.length && !round?.sources?.length && !round?.marks?.some(x => x.is !== "plain" && x.is !== "known");
  const keep = own && !deep && !selected && !t.round && t.request && !round?.lacks ? { kind: "ask" as const, intent: t.request, tex: words, name: "", on: basisOf(t.sent?.find(x => x.here)?.text ?? "") } : undefined;
  const item: Suggestion = { ...base, id: "task", insert, hint: versionWords(t), learnAs: keep,
    taskUi: { versions: n > 1 ? [t.shown + 1, n] : undefined, warns: [...troubles(t), ...beside.warn], says: beside.says, ...(round && (round.marks || round.read) ? { rests: { answer, sources: round.sources, marks: round.marks, read: round.read }, from: d.from } : {}) },
    // Selected text: the answer takes its place, and the request typed after it goes first, outside undo
    ...(selected ? { to: m.from, drop: { from: m.from, to: m.to }} : {}) };
  if (d.preview && t.math) showPreview(d.preview, state, t, m, item);
  return item;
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

/** In a formula: how the whole of it will look once the answer is taken (editor/answer-view.ts draws that instead of its source). */
function showPreview(preview: (state: EditorState, items: Suggestion[]) => void, state: EditorState, t: Task, m: TaskMark, item: Suggestion) {
  const whole: Suggestion = { ...item, id: "task", from: m.sel ?? m.from, pos: m.to, insert: answerOf(t), preview: undefined };
  preview(state, [whole]);
  item.preview = whole.preview;
}

/**
 * A task that has a discussion: never the old gray answer there. Open: the box says it all (Tab and Esc act on the
 * box, editor/task-keys.ts). Folded: one short line, and Tab opens the box first, so nothing goes in unseen.
 */
export function boxedGhost(g: Ghost, box: "open" | "folded", partly: (task: number) => boolean): Ghost {
  const open = box === "open";
  return { ...g, items: g.items.map(x => ({ ...x, id: open ? "task-box" : "task-fold", insert: "", hint: open ? "" : foldHint(x.id, x.task !== undefined && partly(x.task)), preview: undefined, changes: undefined, thing: undefined, learnAs: undefined, taskUi: undefined })) };
}
