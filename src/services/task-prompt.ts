// What is really sent for a request: its prompt (fixed when you sent it), what may be said about the note, what came
// back before in its discussion, and which texts went along, by number, so that AI can say where each sentence comes
// from (context/cite.ts). 「查看发送内容」 shows the same text. Nothing is sent from here.
import { CALC_RULE, citeRules } from "../context/cite";
import { aboutFor, aboutText } from "../context/identity";
import { aiOffFor } from "../context/privacy";
import { withAbout, withBlock, withEarlier } from "../context/prompts";
import { type Sent, sentEarlier } from "../context/sent";
import type { Source } from "../core/source";
import type { Recall, Round, Talks } from "../discuss/talks";
import type { CoachSettings } from "../settings/settings";
import type { Task, TaskSpec } from "../tasks/types";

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

/** The rounds so far as they go back to AI. */
export const earlierIn = (talks: Talks, talk: number, old: ReadonlySet<Source>, how: { fresh?: boolean; skip?: (r: Round) => boolean; above?: (r: Round) => boolean } = {}): Recall[] => {
  const said = recalled(old, !!how.fresh);
  return talks.recall(talk, how.skip, (r, answer) => (how.above?.(r) ? "[the same words as the part quoted above]" : said(r, answer)));
};

/**
 * What is sent for a task: its prompt and, when it goes on with a discussion, what came back before in it (read when
 * it runs: the requests of one discussion run in order). An answer that stands in the prompt already (you pointed at it)
 * is not sent twice: its question goes along all the same, and so do the rounds that happen to say the same words.
 */
export function taskPrompt(t: Task, texts: readonly Sent[], talks: Talks, settings: CoachSettings, old: ReadonlySet<Source> = new Set()): string {
  // What is said about the note is chosen now, by the settings as they are when it is really sent
  const prompt = withAbout(t.prompt, t.about ? aboutText(aboutFor(t.about, settings.aiContext)) : "");
  // This very question goes again after AI said what it lacked: that round is said in the prompt already (「You said you lacked」)
  const last = talks.get(t.talk)?.rounds.slice(-1)[0], lacked = last?.asked ? last : undefined;
  return withBlock(withEarlier(prompt, earlierIn(talks, t.talk, old, { fresh: !!t.fresh, above: r => t.prompt.includes(`"""${r.answer}"""`), skip: r => r.request === t.asking && (r === lacked || (!!t.fresh && restsOnOld(r, old))) }), talks.seenIn(t.talk)), citeBlock(t, texts));
}
