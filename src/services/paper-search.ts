// 「给这句话加上出处」 and questions over several papers look in the FULL TEXT of the papers you have cards of (0.5.5;
// user 12-29), not only on the cards: the papers are read on this computer, the places that have to do with what is
// asked are picked here (papers/passages.ts), and only those go along, with what speaks against as well. AI is asked
// once before, for the words to look for in both languages. Never a paper or a card where AI is off, none taken out of
// the question with ×.
import { type FoundPart, LINK_RULE, foundBlock } from "../context/find-parts";
import { withBlock } from "../context/prompts";
import { aiOffFor } from "../context/privacy";
import type { Sent } from "../context/sent";
import { readThings, saysNone, thingsOf, wordsPrompt } from "../context/words-ask";
import type { Talks } from "../discuss/talks";
import { T } from "../i18n";
import { type PaperPlaces, findPlaces } from "../papers/passages";
import { nearCards, onlyQuotes, wantsOthers, wantsPapers } from "../papers/cite";
import { isDoc, shortOf } from "../papers/link";
import type { RunHandle } from "../tasks/board";
import type { ReadPart, Task } from "../tasks/types";
import { docTexts } from "./doc-parts";
import { forSource } from "./source-ask";
import { type RunnerHost, maySend } from "./task-runner";

/** A paper you have a card of: the card, its own path, its short name, what the card says. */
export interface PaperOf { card: string; path: string; name: string; text: string; title?: string }

/** So many papers are looked through at most, for so long (ms); the words are waited for as long. */
export const PAPERS = 12, SEARCH_TIME = 40_000, WORDS_TIME = 30_000;
/** So much of them goes along (characters): for a source, and for a question over several. */
const ROOM_SOURCE = 20_000, ROOM_ASK = 34_000;
/** For so much of each paper more, up to ROOM_ASK. */
const ROOM_EACH = 8_500;

type Asked = Pick<Task, "asking" | "selected" | "math" | "scope" | "sent" | "talk" | "note" | "without"> & Partial<Pick<Task, "mode" | "auto">>;
/** Neither a source nor several papers are asked for: a ";;;" question looks in the papers all the same (coordinator 12-29: no guessing by words like 「论文」; AI says when none can have to do with it). Off in the settings. */
const anyQuestion = (host: Pick<RunnerHost, "settings">, t: Asked) => t.mode === "deep" && !t.auto && t.selected === undefined && host.settings().papersFirst;
/** The papers this request looks in, the nearest first ([] = none: it is not about papers, or their text goes along already). */
export const papersFor = (host: Pick<RunnerHost, "papers" | "settings">, t: Asked, before: readonly ReadPart[] = []): PaperOf[] => papersThere(host, t, before).slice(0, PAPERS);
/** All it could look in: of these the first PAPERS are. */
export function papersThere(host: Pick<RunnerHost, "papers" | "settings">, t: Asked, before: readonly ReadPart[] = []): PaperOf[] {
  const sent = t.sent ?? [], whole = sent.some(s => isDoc(s.path)), source = forSource(t), several = whole ? wantsOthers(t.asking) : wantsPapers(t.asking);
  if (!host.papers || t.math || t.scope === "note" || (whole && !several)) return [];
  if (t.selected !== undefined && !source && !several) return [];
  const off = host.settings().aiOffPaths, out = new Set(t.without), had = new Set(before.filter(r => r.bits !== undefined).map(r => r.path));
  const all = host.papers(t.note, t.scope ?? "auto").filter(p => !out.has(p.card) && !aiOffFor(p.card, off) && !aiOffFor(p.path, off) && !sent.some(s => s.path === p.path)), along = (p: PaperOf) => sent.some(s => s.path === p.card);
  if (!source && !several && !anyQuestion(host, t)) return all.filter(p => along(p) || had.has(p.path));
  const asked = `${t.asking}\n${t.selected ?? ""}`, near = nearCards(asked, all), rank = (p: PaperOf) => (along(p) ? 0 : near.includes(p) ? 1 + near.indexOf(p) : 100);
  return all.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map(x => x.p);
}

/** The words to look for: AI's, or those of the question when it does not say in time (null = no paper has to do with it). */
async function things(host: RunnerHost, t: Task, h: RunHandle, before: string, cards: string, any: boolean): Promise<string[][] | null> {
  const own = t.selected !== undefined && forSource(t) ? t.selected : t.asking;
  try {
    const raw = await host.ask(wordsPrompt({ request: t.asking, ...(own === t.selected ? { selected: own } : {}), before, any }), { kind: t.mode, auto: t.auto, parallel: true, effort: "low", timeoutMs: WORDS_TIME, maxTokens: 900, onStop: fn => h.onCancel(fn) });
    return any && saysNone(raw) ? null : thingsOf(readThings(raw), own, cards);
  } catch { return thingsOf(null, own, cards); }
}

/** Look, and put what was found on the request (null = there is nothing to look in: it goes at once, as it is). */
export function lookInPapers(host: RunnerHost, t: Task, h: RunHandle, talks: Talks): Promise<void> | null {
  const papers = docTexts() ? papersFor(host, t, (talks.get(t.talk)?.rounds ?? []).flatMap(r => r.read ?? [])) : [];
  return papers.length && maySend(host, t) ? look(host, t, h, talks, papers) : null;
}

async function look(host: RunnerHost, t: Task, h: RunHandle, talks: Talks, papers: readonly PaperOf[]): Promise<void> {
  const texts = docTexts(), rounds = talks.get(t.talk)?.rounds ?? [];
  if (!texts) return;
  const any = !forSource(t) && !wantsPapers(t.asking) && !wantsOthers(t.asking);
  let none = false;
  const until = Date.now() + SEARCH_TIME, read: (PaperOf & { all: string })[] = [], missed: PaperOf[] = [];
  const said = things(host, t, h, rounds.filter(r => r.request && r.request !== t.asking).slice(-1)[0]?.request ?? "", papers.map(p => p.text).join("\n"), any).then(w => { none = !w; return w; });
  for (const p of papers) { // one after the other: a PDF open at a time
    if (h.cancelled() || none) return;
    const all = Date.now() < until ? await soon(texts.text(p.path).catch(() => null), until - Date.now()) : null;
    if (all) read.push({ ...p, all }); else missed.push(p);
  }
  const want = await said;
  if (h.cancelled() || !want) return;
  const places = findPlaces(read.map(p => ({ path: p.path, name: T(`${p.name} 原文`, `${p.name}, the document`), text: p.all })), want, forSource(t) ? ROOM_SOURCE : Math.min(ROOM_ASK, Math.max(ROOM_SOURCE, ROOM_EACH * read.length)));
  putOn(t, papers, places, missed, any);
}

const soon = <V>(p: Promise<V>, ms: number): Promise<V | null> => { let id = 0; return Promise.race([p, new Promise<null>(r => { id = window.setTimeout(() => r(null), ms); })]).finally(() => window.clearTimeout(id)); };

function putOn(t: Task, papers: readonly PaperOf[], places: readonly PaperPlaces[], missed: readonly PaperOf[], any: boolean) {
  const found = places.filter(p => p.places), searched = new Set(places.map(p => p.path)), sent = t.sent ?? [];
  // For a source only a paper's own sentences count: of a card whose paper was looked through, those are what stays
  const cards = new Set(forSource(t) ? papers.filter(p => searched.has(p.path)).map(p => p.card) : []), now = sent.map((s): Sent => (cards.has(s.path) ? { ...s, text: onlyQuotes(s.text) } : s)).filter(s => !cards.has(s.path) || s.text.includes("\n"));
  const was = foundBlock(partsOf(sent)), prompt = was && t.prompt.includes(was) ? t.prompt.replace(was, () => foundBlock(partsOf(now))) : t.prompt;
  t.prompt = withBlock(prompt, block(found, places.filter(p => !p.places), missed, forSource(t), any));
  t.sent = [...now, ...found.map((p): Sent => ({ kind: "note", path: p.path, name: p.name, text: p.text }))];
  t.read = [...(t.read ?? []).filter(r => r.bits === undefined), ...places.map((p): ReadPart => ({ path: p.path, name: p.name, heading: "", bits: p.places })), ...missed.map((p): ReadPart => ({ path: p.path, name: T(`${p.name} 原文`, `${p.name}, the document`), heading: "", bits: -1 }))];
}
const partsOf = (sent: readonly Sent[]) => sent.filter(s => !s.here && !s.known && s.kind === "note").map(s => ({ name: s.name, heading: s.heading ?? "", text: s.text }) as FoundPart);

/** What was found, as it goes to AI. */
function block(found: readonly PaperPlaces[], none: readonly PaperPlaces[], missed: readonly PaperOf[], source: boolean, any: boolean): string {
  const said = (p: { name: string }) => `"${shortOf(p.name).replace(/"/g, "'")}"`, names = (l: readonly { name: string }[]) => l.map(said).join(", "), n = found.length + none.length;
  const places = found.map(p => `<paper name=${said(p)}>\n${p.text.replace(/<\/paper>/gi, "</ paper>")}\n</paper>`).join("\n");
  return [`The full text of ${n} paper${n === 1 ? "" : "s"} of the user was searched on this computer for this request, by words. ${found.length ? "Below is what was found, word for word: places of a paper, never the whole of it." : "Nothing was found."} ${found.length ? LINK_RULE : ""}`,
    none.length ? `No place was found in: ${names(none)}.` : "", missed.length ? `Could not be read in time: ${names(missed)}.` : "",
    source ? "" : (any ? "The question itself may not be about papers: use what bears on it, and where nothing does, answer as you would without these places and leave them out. " : "") + "A paper is called by its name above, once in a sentence: where the sentence has its link, that names it. Where the authors sum up themselves what is asked, their own conclusion comes first, before any detail. Look at what speaks against as carefully as at what speaks for. Give the condition a sentence of a paper gives, and its \"up to\", \"about\", \"sometimes\", with every number and claim you take from it; papers that measured under other conditions are not simply set side by side. " + (any ? "" : "Go through every paper named here: those that have nothing on it are named together in one sentence at the end, as having nothing in the places that were found, never that the paper does not say it. ") + "Where a card and the paper's own words differ, the paper counts.", places].filter(Boolean).join("\n").trim();
}

/** In 发送预览: how many papers will be looked through ("" = none). */
export function papersLine(n: number): string {
  return n ? T(`发出后，还会在这台电脑上查 ${n} 篇资料的原文，只带上有关的段落`, `Once sent, the full text of ${n} paper${n === 1 ? "" : "s"} is searched on this computer; only the passages that matter go along`) : "";
}
