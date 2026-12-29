// A discussion about a table or a drawing in the note (0.5.5 long discussions): every earlier request for it goes
// along, and the thing goes as it stands now, also what you changed in it by hand. Earlier versions of it stay behind,
// so that no old cell is taken for a present one, unless you ask to go back to one. Nothing is sent from here.
import type { EditorState } from "@codemirror/state";
import { type Hands, asksBack } from "../core/hand-changes";
import { type AboutThing, type ThingText, holdsThing, thingText, withoutThings } from "../core/thing-text";
import { handSteps, lastPut, sawNow } from "../discuss/hand-steps";
import type { Round, RoundMore, Talks } from "../discuss/talks";
import { talkAnchors } from "../editor/talk-anchors";
import type { ChangeOwner } from "../editor/change-review";
import { type Thing, oneThing, thingIn } from "../editor/thing";
import type { AnswerMore, TaskBoard } from "../tasks/board";
import { type Task, type TaskSpec, answerOf } from "../tasks/types";

const aboutOf = (state: EditorState, t: Thing): AboutThing => ({ kind: t.kind === "table" ? "table" : "drawing", text: state.doc.sliceString(t.from, t.to) });

/** What a discussion standing at [from, to) is about, when that is a thing. */
export function aboutAt(state: EditorState, from: number, to: number): AboutThing | undefined {
  const t = oneThing(state.doc, from, to);
  return t ? aboutOf(state, t) : undefined;
}

/** There are two of them now where its answer had one: you made two out of it, and whose the discussion is cannot be told. */
function split(state: EditorState, a: { from: number; to: number }, kind: ThingText, rounds: readonly Round[]): boolean {
  if (oneThing(state.doc, a.from, a.to) || !thingIn(state.doc, a.from, a.to)) return false;
  const was = lastPut(rounds, kind), last = [...rounds].reverse().find(r => r.taken && !r.asked);
  return was === undefined || !last || !holdsThing((last.put ?? last.answer).replace(was, ""), kind);
}

/** Selected in a thing AI made or changed before: the discussion it came from goes on (undefined = a new one). */
function talkOfThing(state: EditorState, sel: { from: number; to: number }, talks: Talks, free: (talk: number) => boolean): { talk: number; about: AboutThing } | undefined {
  const t = oneThing(state.doc, sel.from, sel.to);
  if (!t || sel.from < t.from || sel.to > t.to) return undefined; // (words around it are selected too: something else)
  const a = state.field(talkAnchors, false)?.find(x => x.from < t.to && t.from < x.to && free(x.talk));
  if (!a) return undefined;
  const about = aboutOf(state, t);
  return split(state, a, about.kind, talks.get(a.talk)?.rounds ?? []) ? undefined : { talk: a.talk, about };
}

/** Something selected in a table or a drawing of a discussion with nothing at work: the request goes on with it, so that what you asked for it before goes along. */
export function joinThing(spec: TaskSpec, state: EditorState, sel: { from: number; to: number } | undefined, d: { talks: Talks; board: { busy(talk: number): boolean } }) {
  const on = sel && talkOfThing(state, sel, d.talks, talk => !!d.talks.get(talk) && !d.board.busy(talk));
  if (on) { spec.talk = on.talk; spec.thing = on.about; }
}

type Asks = Pick<Task, "id" | "asking" | "talk" | "thing">;

/** The earlier rounds whose thing does not count any more: up to the last one that went into the note, not of the request still at work. */
function pastOf(t: Asks, rounds: readonly Round[]): ReadonlySet<Round> {
  if (!t.thing || asksBack(t.asking)) return new Set();
  const last = rounds.reduce((at, r, i) => (r.taken ? i : at), -1);
  return new Set(rounds.filter((r, i) => i <= last && r.task !== t.id && !r.asked && holdsThing(r.answer, t.thing!.kind)));
}

/** An earlier answer as it goes along: without the thing it made, when that is past. */
export function pastThings(t: Asks, talks: Talks): (r: Round) => string | undefined {
  const kind = t.thing?.kind, past = pastOf(t, talks.get(t.talk)?.rounds ?? []);
  return r => (kind && past.has(r) ? withoutThings(r.answer, kind, `[the ${kind} as it was then]`) : undefined);
}

/** Said about the thing itself ("" = the discussion is not about one). selected = it stands in the prompt as the selected text. */
export function thingBlock(about: AboutThing | undefined, earlier: number, selected: boolean, gaps = false): string {
  if (!about) return "";
  const { kind, text } = about;
  return (selected ? `The selected text is part of the ${kind} this discussion is about, as it stands in the note now.` : `This discussion is about a ${kind} in the note. This is how it stands now:\n"""${text}"""`)
    + ` The user may have changed it by hand since you wrote it: what stands there now counts, never an earlier version. A single change asked for above that is in it already is done: do not do it again.${gaps ? " The requests left out above were carried out already, or replaced by a later one." : ""}` + (earlier ? ` What the user asked for it in the rounds above still holds (units, decimals, order, wording), unless they said otherwise later or changed it by hand.` : "")
    + (selected ? "" : ` When the request changes the ${kind}, reply with the whole ${kind}, and leave everything the request does not name exactly as it is.`);
}

/** How many of your earlier requests for this thing went along. */
export const rulesIn = (t: Asks, rounds: readonly { request: string; answer: string; asked?: boolean }[]) => (t.thing ? rounds.filter(r => r.request && !r.asked && (holdsThing(r.answer, t.thing!.kind) || r.answer.includes(`[the ${t.thing!.kind} as it was then`))).length : 0);

/** How the table or drawing stood when this was asked, where you had changed it since AI wrote it (discuss/hand-steps.ts). */
function sawBy(t: Pick<Task, "thing" | "selected">, rounds: readonly Round[]): string | undefined {
  const text = t.thing?.text ?? t.selected ?? "", kind = t.thing?.kind ?? kindIn(text);
  return kind && sawNow(rounds, kind, text);
}
/** What a round keeps besides its question and its answer. */
export function keptOf(t: Task, more: AnswerMore, rounds: readonly Round[]): RoundMore {
  const { lacks, sources, marks, stands, loose, think, along, brought, lines, rules } = more, read = t.read?.filter(r => (r.bits ?? 1) <= 0 || t.sent?.some(x => x.path === r.path && (x.heading ?? "") === r.heading));
  return { asked: !!more.asked, lacks, deep: t.mode === "deep", quote: t.quote, read, scope: t.scope, sources, marks, stands, loose, think, partly: t.partly, along, brought, lines, rules, saw: sawBy(t, rounds) };
}
const kindIn = (text: string): ThingText | undefined => (holdsThing(text, "table") ? "table" : holdsThing(text, "drawing") ? "drawing" : undefined);

/** What you changed by hand in the thing `now`, for looking at this answer over it. */
export function handsOf(owner: ChangeOwner, now: string, talks: Talks, board: Pick<TaskBoard, "get">): Hands | undefined {
  const t = typeof owner === "number" ? board.get(owner) : undefined, talk = typeof owner === "number" ? t?.talk : owner.talk, rounds = talk === undefined ? [] : talks.get(talk)?.rounds ?? [];
  const at = typeof owner === "number" ? (t ? rounds.map(r => r.task === t.id && !r.asked && r.answer === answerOf(t)).lastIndexOf(true) : -1) : owner.round, kind = kindIn(now);
  return kind && rounds[at] ? handSteps(rounds, at, kind, thingText(now, kind) ?? now) : undefined;
}
