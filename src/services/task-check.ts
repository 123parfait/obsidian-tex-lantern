// Between an answer coming back and you seeing it as finished: it is tidied, and its sentences and numbers are compared
// with what was sent (services/answer-check.ts). What does not match stays in the answer and is marked: an answer is
// never held back, never quietly changed, and never asked again by itself (user 12-28: asking again put nothing right
// in 14 of 30 rounds and spoiled two; a second look is yours to ask for, services/review.ts). Then each sentence it rests on gets its place in its note, to jump to (core/anchor.ts).
import { Text } from "@codemirror/state";
import type { AskImage } from "../ai/provider";
import { headingsAt } from "../context/identity";
import { type Sent, inNote } from "../context/sent";
import { tidyMarkdown } from "../core";
import { type Anchor, anchorOf } from "../core/anchor";
import { numbersIn, sameNumber } from "../core/numbers";
import { type Replaced, withoutEchoes } from "../core/old-values";
import { type Mark, OF_NUMBER, type Source } from "../core/source";
import { type Talks, bareParts } from "../discuss/talks";
import { T } from "../i18n";
import type { RunHandle } from "../tasks/board";
import type { Task } from "../tasks/types";
import { type CheckWith, type Cited, type Piece, checkAnswer, piecesWithTags, textOf } from "./answer-check";
import { changedValuesOf } from "../discuss/changed-values";
import { saidBefore, yourParts } from "./said-before";
import { aiParts, onlyByAi } from "./ai-wrote";
import type { KeptAdopt } from "../discuss/history-format";
import { pageWord } from "../papers/card";
import { shortOf } from "../papers/link";
import { isDoc, pageLink } from "./doc-parts";
import { type SourceFinder, isOld } from "./source-find";
import { lookInPapers } from "./paper-search";
import { forSource, runSource } from "./source-ask";
import { broughtBy, quotedIn, restsOnOld, taskPrompt, textsOf } from "./task-prompt";
import { type RunnerHost, type Told, runTask, withOneAi } from "./task-runner";

export interface CheckDeps {
  host: RunnerHost & { /** The text of a note as it is now (null = it is gone). Never asked for a note where AI is off. */ readNote?(path: string): Promise<string | null> };
  talks: Talks;
  /** How the sentences quoted before stand now (source-find.ts). */
  sources?: Pick<SourceFinder, "now" | "look">;
  /** What AI wrote into a note before (traces.ts). */
  wrote?(path: string): readonly KeptAdopt[];
  /** Runs a prompt with the pictures of this task (task-pictures.ts). */
  withPictures(id: number, round: number, prompt: string, go: (prompt: string, images?: AskImage[]) => Promise<string>): Promise<string>;
}

/** Ask for one task, and check what comes back. */
export async function runChecked(deps: CheckDeps, t: Task, h: RunHandle): Promise<string> {
  const d = { ...deps, host: withOneAi(deps.host) };
  const looking = lookInPapers(d.host, t, h, d.talks);
  if (looking) await looking;
  if (h.cancelled()) return "";
  const before = d.sources ? quotedIn(d.talks, t.talk) : []; // (nothing quoted so far: sent at once)
  if (before.length) await d.sources?.look(before);
  if (h.cancelled()) return "";
  const old = new Set(before.filter(x => isOld(d.sources?.now(x))));
  const s = d.host.settings(), texts = textsOf(t, quotedIn(d.talks, t.talk, old), s.aiOffPaths);
  let told: Told | undefined;
  h.also(broughtBy(d.talks, t, old));
  const raw = await d.withPictures(t.id, t.round, taskPrompt(t, texts, d.talks, s, old), (prompt, images) => (forSource(t) ? runSource(d.host, t, h, prompt, x => { told = x; }) : runTask(d.host, t, h, prompt, images, x => { told = x; })));
  if (!told || h.cancelled() || t.math) return raw; // a question back, or a formula: nothing to compare
  if (forSource(t)) return await sourcedAnswer(d, t, texts, raw, told, h);
  const answer = tidyMarkdown(raw, { auto: true }).text, c: CheckWith = { sent: texts, ...wordsOf(t, texts, d.talks, old), names: [...(t.read ?? []), ...(d.talks.get(t.talk)?.rounds ?? []).flatMap(r => r.read ?? [])].map(r => shortOf(r.name)), ...(t.mode === "quick" && t.selected ? { rewriting: t.selected } : {}), seen: [d.talks.seenIn(t.talk), told.seen].join("\n") };
  const pieces = piecesWithTags(answer, told.tags), got = checkAnswer(pieces, c);
  if (h.cancelled()) return "";
  const sources = await placed(d, t, texts, got.cited), marks = whole(t, texts, got.marks, pieces, c);
  h.also({ sources, marks: [...marks, ...got.maybe], loose: got.loose });
  return textOf(pieces);
}

/** Your own text with sources in it: not a letter of it is tidied or marked, only where its sentences stand is kept. */
async function sourcedAnswer(d: CheckDeps, t: Task, texts: readonly Sent[], raw: string, told: Told, h: RunHandle): Promise<string> {
  const got = checkAnswer(piecesWithTags(raw, told.tags), { sent: texts, said: raw }), sources = await placed(d, t, texts, got.cited);
  h.also({ sources, marks: got.marks.filter(m => m.is === "source") });
  return raw;
}

/** What is said of an answer as a whole, when none of its parts says anything. */
function whole(t: Task, texts: readonly Sent[], marks: Mark[], pieces: readonly Piece[], c: CheckWith): Mark[] {
  if (t.mode === "quick" || t.selected !== undefined || marks.some(m => m.is === "plain")) return marks;
  if (marks.some(m => !OF_NUMBER.has(m.is))) return [...marks, ...yourParts(pieces, marks, c)];
  const answer = textOf(pieces);
  // Nothing went along: it can only be what AI knows. Something did, and AI did not say what it used: said as it is,
  // or, when all its numbers are known from this discussion, where those are from
  if (!texts.length) return [{ from: 0, to: answer.length, is: "known" }, ...marks];
  return [{ from: 0, to: answer.length, ...(saidBefore(answer, c) ?? { is: "none" }) }, ...marks];
}

/**
 * said = your own words, and what was already compared before in this discussion: numbers in them are not new.
 * claimed = what AI said before with nothing behind it (常识, numbers found nowhere, answers nothing went along for):
 * saying it once more does not make it a basis, and neither does pointing at it: a quoted part (`quote`) is AI's words,
 * and counts as far as the answer it is from does (user 12-26). checked = the answers so far without what is claimed.
 */
function wordsOf(t: Task, texts: readonly Sent[], talks: Talks, old: ReadonlySet<Source>): { said: string; typed: string; claimed: string; checked: string; gone: (Replaced & { round?: string })[]; maybe: (Replaced & { round?: string })[] } {
  const rounds = talks.get(t.talk)?.rounds ?? [], a = t.about, claimed: string[] = [], checked: string[] = [];
  // A number you only ask back about ("是 93 ℃ 吗") is AI's still, when AI said it before with nothing behind it
  const yours = (request: string) => withoutEchoes(request, numbersIn(claimed.join("\n"), { words: true }));
  const typed: string[] = [], before = rounds.flatMap(r => {
    const asked = yours(r.request);
    typed.push(asked);
    if (restsOnOld(r, old)) return [asked]; // its note was changed since: its numbers have to be found anew
    const sums = (r.marks ?? []).flatMap(m => m.sums ?? []);
    let answer = r.marks ? r.answer : "";
    if (r.marks) for (const [from, to] of bareParts(r)) { claimed.push(r.answer.slice(from, to)); answer = answer.slice(0, from) + " ".repeat(to - from) + answer.slice(to); }
    // An answer of before 0.5.3 was never compared: its numbers count for nothing here
    checked.push(...sums, answer);
    return [asked, ...sums, answer];
  });
  const now = [yours(t.request), yours(t.asking)];
  const own = numbersIn(t.selected ?? t.thing?.text ?? "", { words: true }); // what stands in your own table or words now is yours, never called old
  // Only what is asked now comes after the rounds: a follow-up's t.request is still the first question, and an old value in it is not said again
  const not = changedValuesOf(rounds, t.asking), named = (l: Replaced[]) => l.filter(g => !own.some(n => sameNumber(n, g.old))).map(g => ({ ...g, ...(rounds[g.by]?.id ? { round: rounds[g.by].id } : {}) }));
  const said = [...now, t.selected ?? "", ...(a ? [a.title, ...a.headings, ...a.tags, ...a.props.map(p => p.join(" "))] : []), ...texts.flatMap(s => [s.name, s.heading ?? ""]), ...before].filter(Boolean).join("\n");
  return { said, typed: [...now, ...typed].join("\n"), gone: named(not.gone), maybe: named(not.maybe), claimed: claimed.join("\n"), checked: checked.join("\n") };
}

const lf = (s: string) => s.replace(/\r\n?/g, "\n");

/** The sentences as they are kept: numbered, each with its place in its note as that was (this one) or is (another one). */
async function placed(d: CheckDeps, t: Task, texts: readonly Sent[], cited: readonly Cited[]): Promise<Source[]> {
  const docs = new Map<string, Text | null>(), out: Source[] = [];
  const read = async (path: string) => {
    if (!docs.has(path)) { let text: string | null = null; try { text = await d.host.readNote?.(path) ?? null; } catch { text = null; } docs.set(path, text === null ? null : Text.of(lf(text).split("\n"))); }
    return docs.get(path) ?? null;
  };
  const ours = new Map<string, ReturnType<typeof aiParts>>(); // where AI's own words stand, by note
  const byAi = (path: string, text: string, quote: string) => { let p = ours.get(path); if (!p) ours.set(path, p = aiParts(text, d.wrote?.(path) ?? [])); return onlyByAi(text, quote, p); };
  for (const [i, c] of cited.entries()) {
    const id = i + 1;
    const check = c.found ? "found" : "same";
    if (c.known) { out.push({ ...c.known, id, check }); continue; }
    if (c.seen) { out.push({ id, kind: "image", path: "", name: T("图片", "Picture"), quote: "", check: "unable" }); continue; }
    const s = texts[c.sent], base = { id, kind: s.kind, path: s.path, name: s.name, quote: c.quote, check };
    let doc: Text | null = null, at: { from: number; to: number } | null = null;
    if (s.doc) { at = inNote(s, c.from, c.to); doc = at ? Text.of(lf(s.doc.sliceString(0)).split("\n")) : null; }
    else if (s.kind === "note" && s.path) { doc = await read(s.path); at = doc && only(doc, c.quote, s.heading); }
    const page = isDoc(s.path) ? pageLink(s.text, c.from)?.page : 0, heads = doc && at && !page ? headingsAt(doc, at.from) : [], heading = page ? pageWord(T("zh", "en") as "zh" | "en", page) : heads[heads.length - 1] ?? s.heading;
    const anchor: Anchor | undefined = doc && at && doc.sliceString(at.from, at.to) === c.quote ? anchorOf(doc.toString(), at.from, at.to, heads) : undefined;
    out.push({ ...base, ...(heading ? { heading } : {}), ...(anchor ? { anchor } : {}), ...(doc && byAi(s.path, doc.toString(), c.quote) ? { byAi: true as const } : {}) });
  }
  return out;
}

/** The one place these words stand in a note (under this heading, when they stand in several). */
function only(doc: Text, words: string, heading?: string): { from: number; to: number } | null {
  const text = doc.toString(), all: number[] = [];
  for (let i = text.indexOf(words); i >= 0 && all.length < 50; i = text.indexOf(words, i + 1)) all.push(i);
  const fits = all.length > 1 && heading !== undefined ? all.filter(i => { const h = headingsAt(doc, i); return h[h.length - 1] === heading; }) : all;
  return fits.length === 1 ? { from: fits[0], to: fits[0] + words.length } : null;
}
