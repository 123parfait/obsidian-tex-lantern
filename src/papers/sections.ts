// Where a document says what (0.5.5 整理资料; user 12-27: found on this computer first, only the parts that are needed go):
// its beginning, how it was done, what came out, what it does not cover, its conclusion. Headings are looked for in the
// text of the pages; what has no heading is taken from where it usually stands. Pure, nothing is sent here.
import { aboutTokens } from "../context/attached";
import { clearOfTable, floatsIn } from "./floats";
import { type Page, REFS } from "./pdf-text";

export type Part = "front" | "method" | "results" | "limits" | "end";
/** What goes along of a document: parts of its pages, and which parts had no place of their own. */
export interface Picked { /** What AI is given, page by page, "[…]" where something was left out. */ send: Page[]; whole: boolean; /** Pages without text, where all the others go. */ blank?: number; none: Part[] }

const NUM = String.raw`(?:(?:\d+(?:\.\d+)*\.?|[IVX]+\s*\.|[A-H]\s*\.|第\s*[\d一二三四五六七八九十]+\s*[章节]|[一二三四五六七八九十]+\s*[、.])\s*)`;
const line = (numbered: string, always: string, zh: string) => new RegExp(String.raw`^[ \t]*(?:${NUM}(?:${numbered}|${always})|(?:${always})|${NUM}?(?:${zh}))[ \t]*(?:[.:：]?[ \t]*$|[—–]|[.:：][ \t]+(?=[A-Z\u4e00-\u9fff]))`, "gim");
/** A heading that needs its number to count ("3 Model"), one that counts alone ("Methods"), and in Chinese. */
const HEAD: Record<Exclude<Part, "front">, RegExp> = {
  method: line("(?:the )?(?:[a-z-]+ ){0,3}(?:models?|approach|framework|algorithms?|formulation|implementation|set-?up|design|experiments?|procedure|data|methods?|methodology)(?: and [a-z ]{3,30})?",
    "(?:(?:materials?|patients|subjects|participants|data|design|study design) and )?(?:methods?|methodology)(?: and [a-z ]{3,30})?|research methodology|experimental(?: (?:section|procedures?|details|methods?|set-?up))?|research design", "[\u4e00-\u9fff]{0,6}(?:方\\s*法|实\\s*验|模\\s*型|设\\s*计)[\u4e00-\u9fff]{0,6}"),
  results: line("(?:[a-z-]+ ){0,3}(?:results?|findings|evaluation|observations)(?: (?:and|of) [a-z ]{3,30})?", "(?:results?|findings)(?: and (?:discussions?|analysis))?|(?:main|experimental|numerical|simulation) results?", "[\u4e00-\u9fff]{0,6}(?:结\\s*果|分\\s*析)[\u4e00-\u9fff]{0,6}"),
  limits: line("(?:[a-z-]+ ){0,2}limitations?(?: (?:and|of) [a-z ]{3,40})?", "(?:strengths and )?limitations?(?: (?:and|of) [a-z ]{3,40})?", "[\u4e00-\u9fff]{0,6}(?:局\\s*限|不\\s*足)[\u4e00-\u9fff]{0,6}"),
  end: line("(?:summary|discussion|c ?onclu[a-z]+|outlook|perspectives?)(?: and [a-z ]{3,30})?", "discussion|c ?onclusions?(?: and [a-z ]{3,30})?|concluding remarks|(?:discussion|summary) and conclusions?|summary", "结\\s*论|结论与[\u4e00-\u9fff]{2,8}|总\\s*结|总结与[\u4e00-\u9fff]{2,8}|结\\s*语|结\\s*束\\s*语"),
};
/** Words that often stand where a study says what it does not cover: where to look, not whether it is so (that is for AI). */
export const LIMIT = /\blimitations?\b|\bcaveats?\b|\bshortcomings?\b|局限|不足之处/gi;
/** What comes after a document's own words: thanks, who paid, who did what. */
const AFTER = /^[ \t]*(?:\d+\.?\s*)?(?:acknowledge?ments?|funding(?: information)?|author contributions?|data availability(?: statement)?|ethics statement|supplementary (?:material|information|data)s?|(?:declaration of )?(?:conflicts? of|competing) interests?|致\s*谢|基金项目)[ \t]*[.:：]?[ \t]*$/gim;
/** How much of each part goes along, in characters. */
export const TAKE: Record<Part, number> = { front: 5500, method: 4000, results: 5000, limits: 900, end: 4000 };
/** A document this short goes whole. */
const SHORT = 14000;

/** So many pages are looked through at the beginning and at the end: a book is not read through for this. */
const FIRST = 60, LAST = 30;
export const lookAt = (count: number): number[] => Array.from({ length: count }, (_, i) => i + 1).filter(n => n <= FIRST || n > count - LAST);

/** Up to so many tokens a document goes whole with a question about it (user 12-28: the middle of a paper could not be asked). */
const WHOLE = 30000;
/** After the list of references its own words may go on. */
const ON = /^[ \t]*(?:appendi(?:x|ces)\b|supplement\w*|[A-H](?:\.\d+)*\.?[ \t]+[A-Z][a-z]|附[ \t]*录)/gim;
/** Every page of it but its list of references (null = too long: then its parts go, as for its card). */
export function wholeOf(pages: readonly Page[], most = WHOLE): Page[] | null {
  const starts: number[] = [];
  let all = "";
  for (const p of pages) { starts.push(all.length); all += p.text + "\n"; }
  const refs = [...all.matchAll(new RegExp(REFS.source, "gim"))].find(x => x.index > all.length * 0.3)?.index ?? all.length;
  ON.lastIndex = refs + 12;
  const on = refs < all.length ? ON.exec(all)?.index : undefined, own = [{ from: 0, to: refs }, ...(on ? [{ from: on, to: all.length }] : [])];
  const fits = (send: Page[]) => aboutTokens(send.map(p => p.text).join("\n")) <= most;
  // (a table or figure printed among the references is its own: it goes along with its caption, where there is room)
  const floats = floatsIn(all, refs, on ?? all.length), full = floats.length ? cut(pages, starts, [...own, ...floats]) : null;
  if (full && fits(full)) return full;
  const send = cut(pages, starts, own);
  return fits(send) ? send : null;
}

interface Span { from: number; to: number }
/** The start of the line or sentence at or before this place. */
const startOf = (t: string, at: number) => { const cut = Math.max(t.lastIndexOf("\n", at - 1), t.lastIndexOf(". ", at - 1) + 1, t.lastIndexOf("。", at - 1)); return Math.max(0, cut + 1); };
const endOf = (t: string, at: number) => { if (at >= t.length) return t.length; const m = /[.!?](?=\s)|[。！？]|\n/g; m.lastIndex = at; const e = m.exec(t); return e && e.index - at < 400 ? e.index + 1 : at; };

/** For its card a paper of usual length is read whole as well (user 12-28: 能读全文就读全文). false = only its parts, as before; what a batch takes is worked out anew by itself. */
export const CARD_WHOLE: boolean = true;
/** All that has text goes: is that every page of it? */
export const full = (pages: readonly Page[], count: number): Pick<Picked, "whole" | "blank"> => (pages.length === count ? { whole: true } : { whole: false, blank: count - pages.length });
/** What AI reads of a document for its card: all of it but its list of references, or the parts that matter where it is too long. */
export function forCard(pages: readonly Page[], count: number, every: boolean): Picked {
  const all = CARD_WHOLE && every ? wholeOf(pages) : null;
  return all ? { send: all, ...full(pages, count), none: [] } : pick(pages, count);
}

export function pick(pages: readonly Page[], count = pages.length): Picked {
  const starts: number[] = [];
  let all = "";
  for (const p of pages) { starts.push(all.length); all += p.text + "\n"; }
  // (the list of references is no part of it: many titles, none of them its own words)
  let end = all.length;
  for (const [what, least] of [[new RegExp(REFS.source, "gim"), 0.3], [AFTER, 0.6]] as const) { const m = [...all.slice(0, end).matchAll(what)].find(x => x.index > end * least); if (m) end = m.index; }
  if (end <= SHORT) return { send: cut(pages, starts, [{ from: 0, to: end }]), whole: count === pages.length, none: [] };
  const spans: Span[] = [], none: Part[] = [], take = (at: number, n: number) => { const from = clearOfTable(all, at, true, 0, end), to = clearOfTable(all, Math.min(end, endOf(all, at + n)), false, 0, end); if (to > from) spans.push({ from, to }); };
  const heads = (p: Exclude<Part, "front">) => [...all.slice(0, end).matchAll(HEAD[p])].map(m => m.index + m[0].length - m[0].trimStart().length);
  const abstract = /^[ \t]*(?:a\s*b\s*s\s*t\s*r\s*a\s*c\s*t|摘\s*要)/im.exec(all.slice(0, Math.min(end, 12000)));
  take(0, Math.max(TAKE.front, (abstract?.index ?? 0) + 2500));
  const front = spans[0].to, after = (l: number[]) => l.find(x => x > front - TAKE.front / 2);
  const last = heads("end").filter(x => x > end * 0.4).pop(), method = after(heads("method")), results = after(heads("results"));
  // No heading for it: a study usually says how it was done right after its introduction, and what came of it before the end
  if (method === undefined) { none.push("method"); take(front, TAKE.method); } else take(method, TAKE.method);
  if (results === undefined) none.push("results"); else take(results, TAKE.results);
  const limit = heads("limits").filter(x => x > front).pop();
  if (limit !== undefined) take(limit, TAKE.limits * 2);
  else {
    const said = [...all.slice(front, end).matchAll(LIMIT)].map(m => m.index + front).filter(x => x > end * 0.4).slice(-2);
    if (!said.length) none.push("limits");
    for (const x of said) take(startOf(all, Math.max(front, x - 200)), TAKE.limits);
  }
  if (last === undefined) { none.push("end"); take(startOf(all, end - TAKE.end), TAKE.end); } else take(last, TAKE.end);
  return { send: cut(pages, starts, spans), whole: false, none };
}

/** These places of the whole text, page by page again. */
function cut(pages: readonly Page[], starts: readonly number[], spans: Span[]): Page[] {
  const joined: Span[] = [];
  for (const s of [...spans].sort((a, b) => a.from - b.from)) { const l = joined[joined.length - 1]; if (l && s.from <= l.to + 200) l.to = Math.max(l.to, s.to); else joined.push({ ...s }); }
  return pages.flatMap((p, i) => {
    const parts = joined.flatMap(s => { const from = Math.max(0, s.from - starts[i]), to = Math.min(p.text.length, s.to - starts[i]); return to > from ? [{ from, to }] : []; });
    if (!parts.length) return [];
    const text = parts.map(x => p.text.slice(x.from, x.to).trim()).filter(Boolean).join("\n[…]\n");
    return text ? [{ n: p.n, text: `${parts[0].from > 0 ? "[…]\n" : ""}${text}${parts[parts.length - 1].to < p.text.length ? "\n[…]" : ""}` }] : [];
  });
}
