// Between the queue and the AI: one task's request is sent the way its kind needs (how hard to think, how long it
// may take, the longest answer), the answer so far is passed on while it is written, and an answer that got too
// long keeps only its whole pieces. Knows nothing about editors or what the note looks like.
import type { AskHow } from "../ai/client";
import { type AiPick, aiKey } from "../ai/which";
import { AskImage, NO_IMAGES } from "../ai/provider";
import { type Tag, hideTags, lettersIn, readTags, retag, retagBy } from "../context/cite";
import { hideSeen, splitSeen } from "../context/images";
import { aiOffFor } from "../context/privacy";
import { hideSvg } from "../core/drawing";
import { cardLinks, realLinks, tidyMarks } from "../papers/cite";
import { wantsSvg } from "../context/drawings";
import { type AskedFor, UNCLEAR, asksNew, newTextIn, onlyNewPrompt, partialText, unwrapped } from "../context/only-text";
import { hideMissing, lacksWords, splitMissing } from "../context/missing";
import { askedBack, neededBack } from "../context/prompts";
import { T } from "../i18n";
import { parallelFor } from "../settings/settings";
import type { CoachSettings } from "../settings/settings";
import type { DrawingHost } from "./drawings";
import type { PaperOf } from "./paper-search";
import type { RunHandle } from "../tasks/board";
import { wholePieces } from "../tasks/pieces";
import { thinkOf } from "../tasks/think";
import type { Task } from "../tasks/types";
import { ASK_TIMEOUT, DEEP_TIMEOUT, MAX_ANSWER, MAX_DEEP_ANSWER, readAskAnswer } from "./ask";

/** What sending needs from the app. */
export interface RunnerHost {
  settings(): CoachSettings;
  saveSoon(): void;
  /** One AI request (the AI client's ask). */
  ask(prompt: string, how: AskHow): Promise<string>;
  /** A request failed in a way the settings can fix (signed out, wrong key, program too old): show the ⚠. */
  failure(code: string, ai?: AiPick): void;
  /** The AI chosen now (which one, its program and models). */
  chosenAi?(): AiPick;
  /** AI may be asked right now (auto = a request TeX Lantern sends by itself): it is on, set up, and within its limits. */
  mayAsk(auto: boolean): boolean;
  /** The drawings of an answer: looked at before it is offered, kept as picture files when it is taken (drawings.ts). */
  drawings?: DrawingHost;
  /** The card of a document, as a link in this note names it ("" = it has none); a note, the same way. */
  cardName?(link: string, note: string): string;
  noteName?(path: string, note: string): string;
  /** The papers there are cards of in this range, whose full text can be looked through. */
  papers?(note: string, scope: string): PaperOf[];
  /** How long a deep request may stay quiet: before its first text, and between texts (ms; tests make them short). */
  quiet?: { first: number; idle: number };
}

/**
 * The same host with the AI held to what is chosen now: all requests of one answer (asked, asked again for a place that
 * does not match) go to one AI, also when you switch to another while it is written (「换成它」).
 */
export function withOneAi<T extends RunnerHost>(host: T): T {
  const ai = host.chosenAi?.();
  if (!ai) return host;
  return Object.assign(Object.create(host) as T, { chosenAi: () => ai, ask: (prompt: string, how: AskHow) => host.ask(prompt, { ...how, ai }), failure: (code: string) => host.failure(code, ai) });
}

/** The request was not sent: AI is off for its note (settings › AI context), or AI was turned off meanwhile. */
export const AI_OFF = "AI_OFF";
/** The request was not sent: which note it belongs to is not known for sure (its place was lost, or it never had one). */
export const NO_NOTE = "NO_NOTE";

/**
 * The one check right before anything is sent, as the settings are at that moment: a request that waited in the
 * queue, a retry and a follow-up all pass here, whatever was allowed when they were typed. Other notes that go along
 * (「笔记范围」) are checked the same way: one of them where AI is off now, and nothing is sent.
 */
export const maySend = (host: RunnerHost, t: Pick<Task, "paths" | "auto" | "read">) => knownAndOn([...t.paths, ...(t.read ?? []).map(r => r.path)], host.settings().aiOffPaths) && host.mayAsk(t.auto);

/**
 * May anything of a note that had these paths leave? Only when each one is known and none is a place where AI is
 * off: a path that is not known (lost, never had one) means it is not sent, never that it is allowed.
 */
export const knownAndOn = (paths: readonly string[], off: readonly string[]) => paths.length > 0 && paths.every(p => !!p && !aiOffFor(p, off));

/** The answer so far is passed on at most this often (ms). */
const PARTIAL_EVERY = 120;
/**
 * A deep request is stopped when nothing comes for too long, not after a fixed time: no text yet after DEEP_TIMEOUT
 * (it thinks first; Codex writes nothing until it has thought), or no new text for DEEP_IDLE once it writes. While text
 * keeps coming it may go on up to DEEP_MAX. Stopped while writing, what is whole so far is kept (said to be cut short).
 */
export const DEEP_IDLE = 90_000, DEEP_MAX = 600_000;
/** A quick request that hands text back changed (selected text, a change to an answer) may take this long. */
const CHANGE_TIMEOUT = 90000;
/**
 * The longest answer asked for, in tokens (web services count them): a quick answer is short on purpose, text that
 * comes back whole (selected text, a change to an answer, deep work) may be longer. An answer that still gets too
 * long keeps its whole pieces. Claude Code / Codex have no such limit: there the prompt asks for a short answer.
 */
const QUICK_TOKENS = 1200, LONG_TOKENS = 4000, DRAWING_TOKENS = 8000;
/** An answer that says where its sentences come from (context/cite.ts) is this much longer before the tags are taken out. */
const TAGS_ROOM = 1.6;

/** Handed over apart from an answer (never for a question back): what AI said its sentences rest on, and what it read in pictures. */
export interface Told { tags: Tag[]; seen: string }
/** The answer without its tags; the tags count from its first letter (a ```markdown wrapper is not part of it). sure = false: a change to selected text in which the new text cannot be told from AI's own words. */
export function untagged(raw: string, a: AskedFor = { request: "" }): { answer: string; tags: Tag[]; sure: boolean } {
  const only = a.selected !== undefined ? newTextIn(raw, a) : { text: unwrapped(raw, a), sure: true };
  const { text, tags } = readTags(only.text), answer = readAskAnswer(text, Infinity) ?? "", skip = lettersIn(text.slice(0, Math.max(0, text.indexOf(answer))));
  return { answer, tags: tags.map(t => ({ ...t, at: t.at - skip })), sure: only.sure };
}

/** The sources of an answer: the name goes to the card, the page to the document. */
function linked(host: RunnerHost, t: Task, answer: string, tags: Tag[]): { answer: string; tags: Tag[] } {
  // (each link is another number of letters now: the tags after the second one moved on by both)
  const place = (s: string) => cardLinks(s, t.selected ?? "", link => host.cardName?.(link, t.note) ?? ""), placed = place(answer);
  return { answer: placed, tags: placed === answer ? tags : retagBy(tags, answer, place) };
}

/** The new text asked for once more, alone: a short request with only the selected text, what was asked and the reply. */
async function onlyNew(host: RunnerHost, t: Task, h: RunHandle, asked: AskedFor, reply: string): Promise<ReturnType<typeof untagged>> {
  const none = { answer: "", tags: [], sure: false };
  if (!maySend(host, t)) return none;
  try { return untagged(await host.ask(onlyNewPrompt(asked, reply), { kind: t.mode, auto: t.auto, parallel: true, effort: "low", timeoutMs: CHANGE_TIMEOUT, maxTokens: LONG_TOKENS, onStop: fn => h.onCancel(fn) }), asked); }
  catch { return none; } // what came first is shown
}

/**
 * Ask the AI for one task (prompt = what is sent, with its pictures); resolves with the answer, rejects with an Error
 * whose message is a short code. What AI read in the pictures, and a question back, are handed over apart (h.also).
 */
export function runTask(host: RunnerHost, t: Task, h: RunHandle, prompt = t.prompt, images?: AskImage[], told?: (x: Told) => void): Promise<string> {
  const deep = t.mode === "deep", s = host.settings(), ai = host.chosenAi?.() ?? s, think = thinkOf(t, !!images?.length), hard = think?.used === "high";
  if (!t.paths.length || t.paths.some(x => !x)) return Promise.reject(new Error(NO_NOTE)); // not known: never taken as allowed
  if (!maySend(host, t)) return Promise.reject(new Error(AI_OFF)); // nothing leaves, and no ⚠: nothing is broken
  // Selected text, or a change to an answer, comes back whole: it may be as long as what went in. The same for a
  // request about text that is already there (translate, polish, summarize what is above) and for one that goes on
  // with a discussion ("the English version"): what comes back is as long as what it is about, so it is not cut
  // like a new short answer
  const about = t.talk !== t.id || !!t.sent?.length;
  const draws = !t.math && (wantsSvg(t.asking) || prompt.includes("```svg"));
  const long = deep || draws || t.selected !== undefined || t.round > 0 || about, max = long ? MAX_DEEP_ANSWER : MAX_ANSWER;
  // Only the text itself goes into the note: a change to selected text comes in a pair of tags (context/only-text.ts)
  const asked: AskedFor = { ...(t.selected !== undefined ? { selected: t.selected } : {}), request: t.asking }, must = asksNew(prompt, asked);
  let shownAt = 0, stopped = false;
  // Deep: a watch that stops it when nothing comes for too long (see DEEP_IDLE)
  let stop: (() => void) | undefined, quiet = false, sofar = "", watch = 0;
  const arm = () => { window.clearTimeout(watch); watch = window.setTimeout(() => { quiet = true; stop?.(); }, sofar ? host.quiet?.idle ?? DEEP_IDLE : host.quiet?.first ?? DEEP_TIMEOUT); };
  if (deep) arm();
  let said: Told | undefined;
  return host.ask(prompt, {
    kind: t.mode, auto: t.auto, parallel: true, effort: hard ? "high" : "low", model: hard || images?.length ? ai.aiModelDeep ?? undefined : undefined, // (pictures: the model that was asked whether it can see them)
    timeoutMs: deep ? DEEP_MAX : long ? CHANGE_TIMEOUT : ASK_TIMEOUT, maxTokens: Math.round((draws ? DRAWING_TOKENS : long ? LONG_TOKENS : QUICK_TOKENS) * (t.sent?.length ? TAGS_ROOM : 1)),
    onStop: fn => { stop = fn; h.onCancel(fn); }, ...(images?.length ? { images } : {}), lanes: parallelFor(s),
    onCut: () => { stopped = true; },
    onPartial: text => {
      if (deep && text.length > sofar.length) { sofar = text; arm(); }
      const now = Date.now();
      if (now - shownAt < PARTIAL_EVERY) return;
      shownAt = now;
      const part = readAskAnswer(hideTags(hideMissing(partialText(hideSeen(text), asked, must))), max);
      if (part && !/^\s*<(need|ask)>/i.test(part)) h.partial(hideSvg(part, T("（正在画…）", "(drawing…)")));
    },
  }).then(async raw => {
    if (h.cancelled()) return ""; // cancelled, or the plugin was turned off meanwhile: touch nothing
    if (s.aiReady !== true && aiKey(ai) === aiKey(s)) { s.aiReady = true; host.saveSoon(); } // it works (whether it may run by itself stays your choice)
    const { seen, answer: whole } = splitSeen(tidyMarks(realLinks(raw, prompt), `${t.selected ?? ""}\n${t.asking}`)), { answer: rest, lacks } = splitMissing(whole);
    if (seen) h.also({ seen });
    if (think) h.also({ think });
    if (lacks && !rest.trim()) { h.also({ asked: true }); return lacksWords(lacks); } // nothing but what is missing: said, never put into the note
    if (lacks) h.also({ lacks });
    // AI asked back instead of answering: its question waits for your reply (never put into the note)
    // …or said what it lacks from other notes: looked for on this computer (services/task-need.ts)
    const need = neededBack(rest);
    if (need) { h.also({ asked: true, need }); return lacksWords(need); }
    const question = askedBack(rest);
    if (question) { h.also({ asked: true }); return question; }
    let { answer, tags, sure } = untagged(rest, asked);
    if (!sure && must) {
      // Asked once more for the new text alone; still not clear = AI's words are shown, never put into the note
      ({ answer, tags, sure } = stopped ? { answer, tags, sure } : await onlyNew(host, t, h, asked, rest));
      if (h.cancelled()) return "";
      if (!sure) { h.also({ asked: true }); return UNCLEAR() + "\n" + readTags(rest).text.trim(); }
    }
    ({ answer, tags } = linked(host, t, answer, tags));
    told?.(said = { tags, seen });
    if (!stopped && answer.length <= max) return answer;
    // Too long: what is whole is kept. Text that takes the place of your own (selected text, a formula) is
    // never put in half
    const kept = t.selected !== undefined || t.math ? "" : wholePieces(answer, max, stopped);
    if (!kept) throw new Error("TOO_LONG");
    h.short();
    return kept;
  }).then(async answer => {
    if (!host.drawings || !answer || h.cancelled() || t.math) return answer;
    const drawn = await host.drawings.check(answer, !deep);
    if (said && drawn !== answer) told?.({ ...said, tags: retag(said.tags, answer, drawn) });
    return drawn;
  }).catch((e: unknown) => {
    // Stopped by the watch: what is whole so far is the answer, said to be cut short; nothing yet = timed out
    if (quiet && !h.cancelled()) {
      const part = t.selected !== undefined || t.math ? "" : wholePieces(untagged(splitSeen(sofar).answer, asked).answer, max, true);
      if (part && !askedBack(part) && !neededBack(part)) { told?.({ tags: untagged(splitSeen(sofar).answer, asked).tags, seen: "" }); h.short(); return part; }
      e = new Error("timeout");
    }
    const code = e instanceof Error ? e.message : String(e);
    if (!h.cancelled() && code !== NO_IMAGES) host.failure(code); // pictures it cannot take: sent again without them
    throw e instanceof Error ? e : new Error(code);
  }).finally(() => window.clearTimeout(watch));
}
