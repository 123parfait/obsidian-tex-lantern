// 「给这句话加上出处」 (0.5.5, picture 3 and the user's word of 12-27): before Tab puts a source into your note you see the
// very sentence it rests on, out of the texts that went along, never from AI's word. Whether that sentence supports yours
// is for AI to say (papers/stand.ts); here only: is there one. None, and the source cannot be put in.
// Pure: nothing is sent.
import { T } from "../i18n";
import { type Found, SOURCE_LINKS, foundLink, targetOf } from "./link";

export interface Proof {
  /** The sentences behind the sources that were added, each with its page. */
  quotes: { at: string; text: string; /** The page, to look before Tab. */ link: string }[];
  /** Why the source may not go in ("" = it may). */
  lacks: string;
}

/** What is asked for is a source for the text you selected. */
export const asksSource = (request: string) => /出处|来源|引用|文献|\b(?:cite|citations?|sources?|references?)\b/i.test(request);

const linksIn = (text: string) => [...text.matchAll(SOURCE_LINKS())].map(m => ({ ...foundLink(m), from: m.index, to: m.index + m[0].length }));
const keyOf = (f: Pick<Found, "link" | "page" | "spot">) => `${f.link.toLowerCase()}#${f.page}#${f.spot}`;
const samePlace = (l: Found, want: Found) => (want.spot ? keyOf(l) === keyOf(want) : l.page === want.page && l.link.toLowerCase() === want.link.toLowerCase());
/** More than this is not read before Tab. */
const SHOWN = 3;

/** The sentences that stand behind this link in what went along: quoted on a card, or named by AI (`cited`) on that page. */
function behind(link: Found, sent: readonly string[], cited: readonly string[]): string[] {
  const out: string[] = [];
  for (const text of sent) {
    const all = linksIn(text);
    all.forEach((l, i) => {
      if (!samePlace(l, link)) return;
      const block = text.slice(l.to, all[i + 1]?.from ?? text.length), quote = /^\s*“([\s\S]*?)”\s*(?:\n|$)/.exec(block)?.[1], named = cited.filter(q => q && block.includes(q));
      out.push(...(quote ? [quote] : named));
    });
  }
  // The link goes to a page only (cards from before): of its sentences the ones AI named, not all that a card has of that page
  const all = [...new Set(out)], meant = all.filter(q => cited.some(c => c.length > 8 && (q.includes(c) || c.includes(q))));
  return meant.length ? meant : all;
}

/**
 * `old` → `neu`: what was changed in your text. `sent` = the texts that went along, `cited` = the sentences AI named.
 * null = no source was added.
 */
export function proofOf(old: string, neu: string, sent: readonly string[], cited: readonly string[] = []): Proof | null {
  const had = new Set(linksIn(old).map(keyOf)), added = linksIn(neu).filter(l => !had.has(keyOf(l)));
  if (!added.length) return null;
  const quotes: Proof["quotes"] = [];
  let lacks = "";
  for (const l of added) {
    const texts = behind(l, sent, cited);
    if (!texts.length) lacks = T("没找到能对上的原文句子，这个出处先不加", "No sentence of the document was found for it: this source is not put in");
    for (const text of texts) if (!quotes.some(q => q.text === text)) quotes.push({ at: l.page ? T(`第 ${l.page} 页`, `p. ${l.page}`) : l.words, text, link: targetOf(l) });
  }
  return { quotes: quotes.slice(0, SHOWN), lacks };
}
