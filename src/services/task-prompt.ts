// What is really sent for a request: its prompt (fixed when you sent it), what may be said about the note, what came
// back before in its discussion, and which texts went along, by number, so that AI can say where each sentence comes
// from (context/cite.ts). 「查看发送内容」 shows the same text. Nothing is sent from here.
import { CALC_RULE, citeRules } from "../context/cite";
import { aboutFor, aboutText } from "../context/identity";
import { aiOffFor } from "../context/privacy";
import { withAbout, withBlock, withEarlier } from "../context/prompts";
import { asksStand } from "../context/source-ask";
import { type Sent, sentEarlier } from "../context/sent";
import { changedValues, ownWords } from "../context/earlier";
import type { Replaced } from "../core/old-values";
import type { Source } from "../core/source";
import { changedValuesOf } from "../discuss/changed-values";
import { ownLine, ownLines } from "../discuss/own-lines";
import { countedRounds, roundNo } from "../discuss/round-count";
import { type Recall, type Round, type Talks, clip } from "../discuss/talks";
import type { CoachSettings } from "../settings/settings";
import type { Task, TaskSpec } from "../tasks/types";
import { pastThings, rulesIn, thingBlock } from "./thing-talk";

type Asked = Pick<TaskSpec, "sent" | "math" | "selected" | "mode" | "partly" | "note">;

/** Every text a request goes with, in the order they are numbered: its own, then sentences quoted earlier (not from where AI is off now). */
export function textsOf(t: Asked, earlier: readonly Source[], off: readonly string[]): Sent[] {
  const own = t.sent ?? [];
  return t.math ? [] : [...own, ...sentEarlier(earlier.filter(s => !s.path || !aiOffFor(s.path, off)), own, t.note)];
}

/** The rules for saying where things come from, for a request with these texts ("" = none: a formula, or nothing went along). */
export const citeBlock = (t: Asked, texts: readonly Sent[]) => (t.math || !texts.length ? "" : t.selected !== undefined ? CALC_RULE : citeRules(texts, { quick: t.mode === "quick", partly: t.partly }));

/** The sentences a discussion quoted so far (never one that was changed since: `old`). */
export const quotedIn = (talks: Talks, talk: number, old?: ReadonlySet<Source>): Source[] => (talks.get(talk)?.rounds ?? []).flatMap(r => r.sources ?? []).filter(s => !old?.has(s));

/** This round rests on a sentence that was changed since. */
export const restsOnOld = (r: Pick<Round, "sources">, old: ReadonlySet<Source>) => !!r.sources?.some(s => old.has(s));
/** An answer as it goes back to AI: one that rests on old text says so; asked again on the new text (`fresh`), it does not go at all. */
const recalled = (old: ReadonlySet<Source>, fresh: boolean) => (r: Round, answer: string) => (!restsOnOld(r, old) ? answer
  : fresh ? "[left out: the note this answer rested on was changed since]" : answer + "\n[the note this answer rested on was changed since: check every fact and number in it against the note as it stands now]");

/** What is asked, for choosing the earlier rounds that go with it (discuss/choose.ts). */
export type Next = Pick<Task, "id" | "talk" | "asking" | "thing"> & Partial<Pick<Task, "fresh" | "prompt" | "selected">>;

/** The rounds so far as they go back to AI. An answer that stands in the prompt already (you pointed at it) is not sent twice. */
export function earlierIn(talks: Talks, t: Next, old: ReadonlySet<Source>): Recall[] {
  const said = recalled(old, !!t.fresh), past = pastThings(t, talks);
  // This very question goes again after AI said what it lacked: that round is said in the prompt already (「You said you lacked」)
  const last = talks.get(t.talk)?.rounds.slice(-1)[0], lacked = last?.asked ? last : undefined;
  return talks.recall(t.talk, { ask: t.asking, all: !!t.thing, skip: r => r.request === t.asking && (r === lacked || (!!t.fresh && restsOnOld(r, old))),
    said: (r, answer) => { const bare = past(r); return bare !== undefined ? said(r, clip(bare, 1200)) : t.prompt?.includes(`"""${r.answer}"""`) ? "[the same words as the part quoted above]" : said(r, answer); } });
}

/** The values you changed in this discussion, the new request included. */
function changes(talks: Talks, t: Next): string {
  const before = talks.get(t.talk)?.rounds ?? [], rounds = [...before, { request: t.asking }], { gone, maybe } = changedValuesOf(before, t.asking);
  const told = (l: Replaced[]) => l.map(g => ({ was: g.old.text, now: g.now, round: roundNo(rounds, g.by), ...(g.only ? { of: [...g.only.runs, ...g.only.labels].join(" ") } : {}), ...(g.calc ? { calc: g.calc } : {}) }));
  return before.length ? changedValues(told(gone), told(maybe)) : "";
}

/** The rounds that give only your own words for this question, out of those left behind (a table or a drawing shows itself what was done to it). */
function linesIn(talks: Talks, t: Next, earlier: readonly Recall[]): { n: number; id?: string; said: string }[] {
  if (t.thing || !earlier.some(r => r.gap)) return [];
  const all = countedRounds(talks.get(t.talk)?.rounds ?? []), go = new Set(earlier.map(r => r.n)), said = all.map(r => r.request);
  return ownLines(said, all.map((_, i) => i).filter(i => !go.has(i + 1) && said[i] !== t.asking), t.asking).map(i => ({ n: i + 1, ...(all[i].id ? { id: all[i].id } : {}), said: ownLine(said[i]) }));
}

/** The discussion so far put into a prompt: its rounds, your own words from others, the table or drawing it is about, what you changed since. */
export function withTalk(prompt: string, talks: Talks, t: Next, old: ReadonlySet<Source>): string {
  const earlier = earlierIn(talks, t, old), rounds = withBlock(withEarlier(prompt, earlier, talks.seenIn(t.talk)), ownWords(linesIn(talks, t, earlier)));
  return withBlock(withBlock(rounds, earlier.length ? thingBlock(t.thing, rulesIn(t, earlier), t.selected !== undefined, earlier.some(r => r.gap)) : ""), changes(talks, t));
}

/** What a round keeps of it, taken when it is sent (never looked up again): every round that goes along, which of them beyond the usual ones, and how many requests for its table or drawing. */
export function broughtBy(talks: Talks, t: Next, old: ReadonlySet<Source>): Pick<Round, "along" | "brought" | "lines" | "rules"> {
  const earlier = earlierIn(talks, t, old), idsOf = (l: readonly Recall[]) => l.flatMap(r => (r.id ? [r.id] : [])), lines = linesIn(talks, t, earlier).flatMap(r => (r.id ? [r.id] : [])), along = idsOf(earlier), brought = t.thing ? [] : idsOf(earlier.filter(r => r.more)), rules = rulesIn(t, earlier);
  return { ...(along.length ? { along } : {}), ...(brought.length ? { brought } : {}), ...(lines.length ? { lines } : {}), ...(rules ? { rules } : {}) };
}

/**
 * What is sent for a task: its prompt and, when it goes on with a discussion, what came back before in it (read when
 * it runs: the requests of one discussion run in order).
 */
export function taskPrompt(t: Task, texts: readonly Sent[], talks: Talks, settings: CoachSettings, old: ReadonlySet<Source> = new Set()): string {
  // What is said about the note is chosen now, by the settings as they are when it is really sent
  const prompt = withAbout(t.prompt, t.about ? aboutText(aboutFor(t.about, settings.aiContext)) : "");
  return withBlock(withTalk(prompt, talks, t, old), asksStand(t.prompt) ? "" : citeBlock(t, texts));
}
