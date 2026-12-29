// A card as AI reads it, and the links AI gives back (0.5.5 整理资料, picture 4): 「哪篇说双层杯子更保温」 or 「给这句话加上出处」
// are ordinary questions, answered from the cards. A link to a page of a document goes into your note only when that very
// link was in what AI was given: no page, author or document of its own. Pure.
import { T } from "../i18n";
import { questionTerms } from "../context/find-parts";
import { PARTS } from "./ask";
import { forAi } from "./beside";
import { FIELDS, cardLink, family, pageWord } from "./card";
import type { Stand } from "../core/stand";
import { mended } from "../core/one-line";
import { asksSource } from "./proof";
import { type Found, SOURCE_LINKS, foundLink, readLink, sourceLink, targetOf } from "./link";

const text = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const list = (v: unknown) => (Array.isArray(v) ? v : [v]).map(text).filter(Boolean);
const langOf = (data: Record<string, unknown>) => (["zh", "en"] as const).find(x => FIELDS[x].source in data && FIELDS[x].id in data);
/** How the document of a card is spoken of: 「Smith 2021」, else its title. */
function whoOf(data: Record<string, unknown>, l: "zh" | "en", title: string): string {
  const by = text(data[FIELDS[l].by]).split(" · "), year = by.find(x => /^(?:19|20)\d\d$/.test(x));
  return by[0] && by[0] !== year ? [family(by[0]), year].filter(Boolean).join(" ") : title.replace(/\s*[（(]\d{4}[)）]$/, "");
}
/** Its short name: 「Smith 2022」 (its title where nobody is named on it; "" = this is no card). */
export const docName = (data: Record<string, unknown>): string => { const l = langOf(data), to = l && cardLink(data); return to ? whoOf(data, l, to.words) : ""; };
/** Pages of the document of this card, each after the link to it (null = this is no card). */
export function docText(data: Record<string, unknown>, pages: readonly { n: number; text: string }[]): string | null {
  const l = langOf(data), to = l && cardLink(data);
  if (!to) return null;
  const who = whoOf(data, l, to.words), whole = pages.map(p => p.text).join("\n");
  return pages.map(p => `${sourceLink(to.link, p.n, `${who}${l === "zh" ? "，" : ", "}${pageWord(l, p.n)}`)}\n${mended(p.text, whole)}`).join("\n\n");
}
/** The properties of a card as lines to read: what it says, and each sentence with the link to its page ("" = this is no card). What is yours (我的笔记) is left out. */
export function cardText(data: Record<string, unknown> | undefined): string {
  const l = data && langOf(data), to = l && cardLink(data);
  if (!to) return "";
  const f = FIELDS[l], who = whoOf(data, l, to.words);
  const at = (page: number, end?: number, spot?: string) => sourceLink(to.link, page, `${who}${l === "zh" ? "，" : ", "}${pageWord(l, page, end)}`, spot);
  const lines = list(data[f.proof]).flatMap(p => {
    const own = readLink(p), m = /(?:第 |pp?\. )(\d+)(?:–(\d+))?(?: 页)?(?:\s?[（(](?:刊印|printed) [\d–]+[）)])?[:：]\s*“([\s\S]*)”/.exec(own?.words ?? p);
    return m ? [`${at(Number(m[1]), m[2] ? Number(m[2]) : undefined, own?.spot)} “${m[3]}”`] : [];
  });
  const said = (k: string) => list(data[k]).map(x => forAi(readLink(x)?.words ?? x)), facts = said(f.data);
  // (its words to search by, its headings and its captions: how a question finds the card, and where in the document to look)
  const more = [f.keywords, f.outline, f.figures].map(k => said(k).length && `${k}: ${said(k).join("; ")}`);
  return [`${f.source}: ${to.words}`, ...PARTS.map(p => text(data[f[p]]) && `${f[p]}: ${forAi(text(data[f[p]]))}`), facts.length && `${f.data}: ${facts.join("; ")}`, ...more, ...(lines.length ? lines : [sourceLink(to.link, undefined, who)])].filter(Boolean).join("\n");
}
/** Of a card as AI reads it, only the document's own sentences, each after its link (its first line says which document). */
export const onlyQuotes = (card: string): string => card.split("\n").filter((l, i) => !i || /(?:\]\]|\)) “/.test(l)).join("\n");
/** The page a sentence of a card stands on: where a click on it goes (null = it is not one of its sentences). */
export function pageOf(card: string, at: number): string | null {
  const line = card.slice(card.lastIndexOf("\n", at - 1) + 1).split("\n")[0], own = readLink(line) ?? readLink(card);
  return own && targetOf(own);
}

/** A link to a note right before a source, with what stands between them ("" = there is none). */
const cardBefore = (head: string) => { const m = /\[\[([^\]\n]+)\]\](?:，|,[ ]?)$/.exec(head); return m && !/\.pdf(?:[#|]|$)/i.test(m[1]) ? m[0] : ""; };
/** 「Smith 2022，第 7 页」 */
const PAGE = /^(.*?)(，|, )((?:第 [\d–]+ 页|pp?\. [\d–]+))$/;
const ONLY_PAGE = /^(?:第 [\d–]+ 页|pp?\. [\d–]+)$/;

/** AI's links to pages, held against what it was given: one it changed the words of gets them back, one that was not there goes, its words stay with a mark. */
export function realLinks(answer: string, given: string): string {
  if (!/\.pdf#page=|obsidian:\/\/tex-lantern-source/i.test(answer)) return answer;
  // (each sentence of a page has a link of its own: one that was mixed up goes to the page, never to another sentence)
  const had = new Map<string, Found[]>(), key = (f: Found) => `${f.link.toLowerCase()}#${f.page}`;
  for (const m of given.matchAll(SOURCE_LINKS())) { const f = foundLink(m), l = had.get(key(f)) ?? []; if (f.page && !l.some(x => x.spot === f.spot)) had.set(key(f), [...l, f]); }
  return answer.replace(SOURCE_LINKS(), (...a: unknown[]) => {
    const whole = a[0] as string, f = foundLink(a.slice(0, 9) as unknown as RegExpMatchArray);
    // (taken from two links in your note, 「Smith 2022」 and 「第 7 页」, without the first: whose page it is, is said again)
    if (f.page && ONLY_PAGE.test(f.words) && !cardBefore(answer.slice(0, a[9] as number))) {
      const named = [...given.matchAll(SOURCE_LINKS())].map(m => ({ f: foundLink(m), w: PAGE.exec(foundLink(m).words) })).find(x => x.w && x.f.link.toLowerCase() === f.link.toLowerCase())?.w;
      if (named && given.includes(whole)) return sourceLink(f.link, f.page, named[1] + named[2] + f.words, f.spot);
    }
    if (given.includes(whole) || (!f.page && !f.link.startsWith("obsidian:"))) return whole;
    const there = had.get(key(f)), one = there && (there.find(x => x.spot && x.spot === f.spot) ?? (there.length === 1 ? there[0] : { ...there[0], spot: "" }));
    return one ? sourceLink(one.link, one.page, one.words, one.spot) : `${f.words || f.link.split(/[?&]/)[0]}${noSource()}`;
  });
}

/** What stands where a source is missing: no "[出处?]", which Obsidian shows as a link that leads nowhere (user 12-27). */
const noSource = () => T("〔出处待查〕", "〔source unverified〕");
const PLACEHOLDER = /[ \t]*(?:[（(]\s*(?:出处|来源|sources?)\s*[:：]\s*)?(?:\[|【|〔|（|\()\s*(?:(?:需要|缺少?|补充?|待补)?(?:出处|来源|引用|文献)(?:待查|待补|未找到|缺失|未知|不明)?|(?:source|citation|reference|ref|cite)s?(?: (?:needed|missing|unknown|not found|unverified))?)\s*[?？]*\s*(?:\]|】|〕|）|\))(?![([:])(?:\s*[)）](?=[。.，,；;！!？?\s]|$))?/gi;
/** AI's own marks for a source it did not have, in our words; `yours` = your text, where such words are your own. */
export const tidyMarks = (answer: string, yours: string): string => answer.replace(PLACEHOLDER, m => (yours.includes(m.trim()) || !/[?？]|待|未|缺|补|需|不明|need|miss|unknown|not found|unverified/i.test(m) ? m : noSource()));

/** The beginning of what is said instead of an answer: no source goes in, so nothing goes into the note. */
const NO_SOURCE = () => T("没有找到能支持这句话的原文，", "No sentence that supports this was found, "), OPPOSITE = () => T("原文说的和这句话相反，", "The document says the opposite of this, "), LOST = () => T("原文里没找到这句话里的数，", "A number of this sentence was not found in the document, "), KEPT = () => T("笔记没有改。", "so the note stays as it was. ");
/** These words are no question of AI's: nothing waits for your reply. */
export const saysNoSource = (said: string) => /^(?:没有找到能支持这句话的原文，|原文说的和这句话相反，|原文里没找到这句话里的数，|A number of this sentence was not found in the document, |No sentence that supports this was found, |The document says the opposite of this, )/.test(said);
/** What is asked for is to put a source to the text you selected (not to change or take away one it has). */
export const wantsSource = (request: string) => asksSource(request) && /[加补找标添配给注附]|\b(?:add|find|give|put|insert|cite|needs?|supports?)\b/i.test(request) && !/去掉|删|改[成为写]|格式|\b(?:remove|delete|format|style)\b/i.test(request);
/** Why no source goes in: the first line for the note, the sentences found below it. `read` = what went along. */
export function whyNoSource(stands: readonly Stand[], read: readonly string[]): string {
  const names = [...new Set(read)].map(n => T(`《${n}》`, `“${n}”`)), against = stands.filter(s => s.is === "opposite"), why = against.map(s => s.why).filter(Boolean).join(T("；", "; ")), short = against.length ? [] : stands.filter(s => s.lost?.length), nums = [...new Set(short.flatMap(s => s.lost ?? []))].join(T("、", ", "));
  const first = against.length ? OPPOSITE() + KEPT() + why : short.length ? LOST() + KEPT() + T(`没找到的是 ${nums}。下面是说到这件事的原句：`, `Not found: ${nums}. These sentences are about it:`) : NO_SOURCE() + KEPT() + (names.length ? T(`找过：${names.join("、")}。`, `Looked in: ${names.join(", ")}.`)
    : T("这次没有带上资料，没法找出处：再问一次时，点一下要查的那几份。", "No document went along, so there was nothing to look in: ask again and click the ones to look in."));
  return [first, ...[...against, ...short].flatMap(s => s.quotes).map(q => `> “${q.text}” ${q.at}`)].join("\n\n");
}

/**
 * Two links for one source (user 12-28): 「（Smith 2022，第 7 页）」, the name goes to its card, the page to the document.
 * So the card's own backlinks list where you cite it, with or without this plugin. `nameOf` = the link text of the card
 * of a document ("" = it has none: one link stays). Sources that stand in `yours` are never touched.
 */
export function cardLinks(answer: string, yours: string, nameOf: (link: string) => string): string {
  return answer.split("\n").map(line => {
    if (/^\s*\|/.test(line)) return line;
    let out = "", done = 0;
    for (const m of line.matchAll(SOURCE_LINKS())) {
      const f = foundLink(m), w = PAGE.exec(f.words), before = line.slice(done, m.index);
      done = m.index + m[0].length;
      if (!w || !f.page || yours.includes(m[0])) { out += before + m[0]; continue; }
      const page = sourceLink(f.link, f.page, w[3], f.spot), card = nameOf(f.link), good = !!card && !/[[\]|#^]/.test(card), said = saidIn(out + before, w[1]);
      if (cardBefore(line.slice(0, m.index))) out += before + page;
      // 「Smith 2022 只说杯盖有用（Smith 2022，第 7 页）」: the name that stands there is the link, the page follows (user 12-29)
      else if (said) out = said[0] + (good ? `[[${card}|${w[1]}]]` : w[1]) + said[1] + page;
      else out += before + (good ? `[[${card}|${w[1]}]]${w[2]}${page}` : m[0]);
    }
    return out + line.slice(done);
  }).join("\n");
}
/** The text around a name that stands in the sentence it ends with, in plain words (null = it does not). Only right before a bracket: there the page can follow by itself. */
function saidIn(text: string, name: string): [string, string] | null {
  const from = Math.max(0, ...[...text.matchAll(/[。！？!?；;]|\.(?=\s+\p{Lu})/gu)].map(m => m.index + 1)), at = name && /[（(]$/.test(text) ? text.slice(from).search(new RegExp(`(?<![\\p{Script=Latin}\\p{N}|[])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{Script=Latin}\\p{N}\\]])`, "u")) : -1;
  if (at < 0) return null;
  const head = text.slice(0, from + at);
  // (inside another link it stays what it is)
  return head.lastIndexOf("[[") > head.lastIndexOf("]]") ? null : [head, text.slice(from + at + name.length)];
}

/** The question is about documents (which one says it, what this sentence rests on): your cards are looked in. */
const PAPERS = /论文|文献|资料|出处|来源|依据|引用|[哪那][一几两]?篇|\b(?:papers?|articles?|sources?|references?|citations?|cite|evidence|stud(?:y|ies))\b/gi;
export const aboutPapers = (question: string) => question.search(PAPERS) >= 0;
/** Several documents are asked for in so many words ("把 8 篇资料都带上", "哪几篇…"): it is said when none goes along. "写成论文的语气" asks for none. */
const SEVERAL = new RegExp("[哪那][一几两]?篇|(?:\\d+|[两二三四五六七八九十几])\\s*篇|(?:这些|那些|所有|全部|几份|几个|我的|已有的?|读过的?|整理(?:好|过)?的?|带上|根据|基于|对比|比较).{0,6}(?:论文|文献|资料)|(?:论文|文献|资料)(?:都|里|中|全部?|一起|卡片)"
  + "|\\b(?:which|these|those|all|my|the|\\d+|two|three|four|five|six|seven|eight|nine|ten)\\s+(?:\\w+\\s+)?(?:papers|articles|documents|references)\\b|\\bwhich (?:paper|article)\\b", "i");
export const wantsPapers = (question: string) => SEVERAL.test(question);
/** In a discussion that has a whole paper with it already: others are meant as well. */
export const wantsOthers = (question: string) => /[哪几两二三四五六七八九十\d]\s*[一几两]?\s*篇|(?:其他|其它|别的|另外|所有|全部|这些|那些|几份).{0,4}(?:论文|文献|资料|研究)|\b(?:other|all|these|those|which|two|three|four|five|six)\s+(?:\w+\s+)?(?:papers|articles|studies|documents)\b/i.test(question);
/** The words of the request itself: "这句话" stands on no card. */
const ASKING = /给?[这那](?:一?[句段个条]|些)(?:话|文字|观点|说法|结论)?|加(?:[上个]|(?=[一出来引文]))|[找补]一?[下个]/g;
/** One word in common ("测量") says little: such a card is shown, and goes along only when you click it. */
export function surelyNear(question: string, text: string): boolean {
  const want = questionTerms(question.replace(PAPERS, " ").replace(ASKING, " ")), hay = text.toLowerCase(), n = want.filter(t => hay.includes(t)).length;
  return n >= 2 || (n === 1 && want.length <= 2) || want.some(t => /^[a-z][a-z'-]{4,}$/.test(t) && hay.includes(t));
}
/** As many cards go along at most, and how near the best one the last of them has to be. */
const CARDS = 6, NEAR = 0.35;
/** The cards that say something of this question, the nearest first. A word every card has counts little. */
export function nearCards<C extends { text: string }>(question: string, cards: readonly C[]): C[] {
  const want = questionTerms(question.replace(PAPERS, " ").replace(ASKING, " ")), rows = cards.map(c => { const hay = c.text.toLowerCase(); return { c, has: want.filter(t => hay.includes(t)) }; });
  const weigh = (t: string) => Math.log(1 + cards.length / (1 + rows.filter(r => r.has.includes(t)).length)), by = new Map(want.map(t => [t, weigh(t)]));
  const scored = rows.filter(r => r.has.length).map(r => ({ c: r.c, n: r.has.reduce((a, t) => a + by.get(t)!, 0) })).sort((a, b) => b.n - a.n);
  return scored.filter(r => r.n >= NEAR * scored[0].n).slice(0, CARDS).map(r => r.c);
}
