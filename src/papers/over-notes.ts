// A sentence with footnotes in the middle of it: it breaks off at the end of a column, the notes below that column come
// next in the text of the page, and only then it goes on. AI copies it as one sentence, which is right. So a sentence
// that is not found is looked for once more with such lines left out: a few of them, the first beginning with the number
// of its note, and only where the sentence runs over exactly that cut. Every letter still has to be there. Pure.
import { findQuote } from "../core/quote-check";

/** Notes longer than this are none, and a quote is no longer than what is looked at on each side. */
const LINES = 24, SIDE = 900;

/** The page around the sentence, without the notes in it, and where in that it stands (null = not there so either). */
export function overNotes(text: string, quote: string): { text: string; from: number; to: number } | null {
  const starts = [0, ...[...text.matchAll(/\n/g)].map(m => m.index + 1)];
  for (const [i, a] of starts.entries()) {
    if (!i || !/^\s*\d{1,2}\s*[\p{L}\d“"(]/u.test(text.slice(a, a + 8)) || /[.。!?！？]\s*$/.test(text.slice(0, a))) continue;
    for (const b of starts.slice(i + 1, i + 1 + LINES)) {
      const before = text.slice(Math.max(0, a - SIDE), a), both = before + text.slice(b, b + SIDE), at = findQuote({ text: both }, quote).find(x => x.from < before.trimEnd().length && x.to > before.length);
      if (at) return { text: both, from: at.from, to: at.to };
    }
  }
  return null;
}
