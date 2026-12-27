// Between an answer coming back and you seeing it as finished: it is tidied, its sentences and numbers are compared
// with what was sent (services/answer-check.ts), and what does not match is asked again, once, only those places.
// What still does not match stays in the answer and is marked: an answer is never held back, and never quietly
// changed. Then each sentence it rests on gets its place in its note, to jump to (core/anchor.ts).
import { Text } from "@codemirror/state";
import type { AskImage } from "../ai/provider";
import { fixPrompt, readFixes, readTags } from "../context/cite";
import { headingsAt } from "../context/identity";
import { type Sent, inNote } from "../context/sent";
import { tidyMarkdown } from "../core";
import { type Anchor, anchorOf } from "../core/anchor";
import { numbersIn, sameNumber } from "../core/numbers";
import { type Mark, OF_NUMBER, type Source } from "../core/source";
import { type Talks, bareParts } from "../discuss/talks";
import { T } from "../i18n";
import type { RunHandle } from "../tasks/board";
import type { Task } from "../tasks/types";
import { type Checked, type CheckWith, type Cited, type Piece, checkAnswer, holding, piecesWithTags, saidBefore, textOf, yourParts } from "./answer-check";
import { aiParts, onlyByAi } from "./ai-wrote";
import type { KeptAdopt } from "../discuss/history-format";
import { type SourceFinder, isOld } from "./source-find";
import { quotedIn, restsOnOld, taskPrompt, textsOf } from "./task-prompt";
import { type RunnerHost, type Told, maySend, runTask, withOneAi } from "./task-runner";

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

/** Asking again may take this long; after that the answer stands as it came, marked. */
const FIX_TIMEOUT = 60_000, FIX_TOKENS = 3000;
/** More places than this do not match: asking again would be writing it all anew. */
const FIX_MAX = 12;

/** Ask for one task, and check what comes back. */
export async function runChecked(deps: CheckDeps, t: Task, h: RunHandle): Promise<string> {
  const d = { ...deps, host: withOneAi(deps.host) };
  const before = d.sources ? quotedIn(d.talks, t.talk) : []; // (nothing quoted so far: sent at once)
  if (before.length) await d.sources?.look(before);
  if (h.cancelled()) return "";
  const old = new Set(before.filter(x => isOld(d.sources?.now(x))));
  const s = d.host.settings(), texts = textsOf(t, quotedIn(d.talks, t.talk, old), s.aiOffPaths);
  let told: Told | undefined;
  const raw = await d.withPictures(t.id, t.round, taskPrompt(t, texts, d.talks, s, old), (prompt, images) => runTask(d.host, t, h, prompt, images, x => { told = x; }));
  if (!told || h.cancelled() || t.math) return raw; // a question back, or a formula: nothing to compare
  const answer = tidyMarkdown(raw, { auto: true }).text, c: CheckWith = { sent: texts, ...wordsOf(t, texts, d.talks, old), ...(t.mode === "quick" && t.selected ? { rewriting: t.selected } : {}), typed: [...(d.talks.get(t.talk)?.rounds ?? []).map(r => r.request), t.asking, t.request].join("\n"), seen: [d.talks.seenIn(t.talk), told.seen].join("\n") };
  let pieces = piecesWithTags(answer, told.tags), got = checkAnswer(pieces, c);
  if (got.wrong.length && got.wrong.length <= FIX_MAX && texts.length) { pieces = await askAgain(d, t, h, pieces, got, c); got = checkAnswer(pieces, c); }
  if (h.cancelled()) return "";
  const sources = await placed(d, t, texts, got.cited), marks = whole(t, texts, got.marks, pieces, c);
  h.also({ sources, marks, loose: got.loose });
  return textOf(pieces);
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
function wordsOf(t: Task, texts: readonly Sent[], talks: Talks, old: ReadonlySet<Source>): { said: string; claimed: string; checked: string } {
  const rounds = talks.get(t.talk)?.rounds ?? [], a = t.about, claimed: string[] = [], checked: string[] = [];
  const before = rounds.flatMap(r => {
    if (restsOnOld(r, old)) return [r.request]; // its note was changed since: its numbers have to be found anew
    const sums = (r.marks ?? []).flatMap(m => m.sums ?? []);
    let answer = r.marks ? r.answer : "";
    if (r.marks) for (const [from, to] of bareParts(r)) { claimed.push(r.answer.slice(from, to)); answer = answer.slice(0, from) + " ".repeat(to - from) + answer.slice(to); }
    // An answer of before 0.5.3 was never compared: its numbers count for nothing here
    checked.push(...sums, answer);
    return [r.request, ...sums, answer];
  });
  const said = [t.request, t.asking, t.selected ?? "", ...(a ? [a.title, ...a.headings, ...a.tags, ...a.props.map(p => p.join(" "))] : []), ...texts.flatMap(s => [s.name, s.heading ?? ""]), ...before].filter(Boolean).join("\n");
  return { said, claimed: claimed.join("\n"), checked: checked.join("\n") };
}

/** Ask once more, only for the places that do not match. A place is replaced only when it matches better than before, and never when a number that was right is gone from it. */
async function askAgain(d: CheckDeps, t: Task, h: RunHandle, pieces: Piece[], got: Checked, c: CheckWith): Promise<Piece[]> {
  if (h.cancelled() || !maySend(d.host, t) || t.selected !== undefined) return pieces;
  const places = [...new Set(got.wrong.map(w => w.piece))], why = (k: number) => got.wrong.filter(w => w.piece === k).map(w => w.why);
  const prompt = fixPrompt(places.map(k => ({ item: pieces[k].src, why: why(k) })), c.sent, t.asking);
  let reply = "";
  try {
    reply = await d.host.ask(prompt, { kind: t.mode, auto: t.auto, parallel: true, effort: "low", timeoutMs: FIX_TIMEOUT, maxTokens: FIX_TOKENS, onStop: fn => h.onCancel(fn) });
  } catch { return pieces; } // the answer that came stands, marked
  const fixes = readFixes(reply), out: Piece[] = [];
  pieces.forEach((p, k) => {
    const anew = places.includes(k) ? fixed(p, fixes.get(places.indexOf(k) + 1) ?? "") : null;
    const now = anew ? numbersIn(textOf(anew), { words: true }) : [], kept = !!anew && holding(pieces, k, got).every(n => now.some(x => sameNumber(n, x) || sameNumber(x, n)));
    out.push(...(anew && kept && checkAnswer(anew, c).wrong.length < why(k).length ? anew : [p]));
  });
  return out;
}

/** What a part is made of: a table is only replaced by a table, a sentence by sentences. */
const kindOf = (src: string) => /^\s*(?:(\|)|(#{1,6}\s)|(>)|([-*+]\s|\d+[.)]\s))/.exec(src)?.slice(1).findIndex(Boolean) ?? -1;

function fixed(p: Piece, text: string): Piece[] | null {
  const { text: bare, tags } = readTags(text), src = tidyMarkdown(bare.trim(), { auto: true }).text.trim(), anew = src ? piecesWithTags(src, tags) : [];
  if (!anew.length || anew.some(x => kindOf(x.src) !== kindOf(p.src) || /^\s*(?:```|~~~|\$\$)/.test(x.src) || x.para !== 0)) return null;
  const lead = /^\s*/.exec(p.src)?.[0] ?? "", tail = /\s*$/.exec(p.src)?.[0] ?? "", last = anew.length - 1;
  return anew.map((x, i) => ({ ...x, para: p.para, src: (i ? "" : lead) + (i === last ? x.src.trimEnd() + tail : x.src) }));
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
    const heads = doc && at ? headingsAt(doc, at.from) : [], heading = heads[heads.length - 1] ?? s.heading;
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
