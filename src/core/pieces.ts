// The material of a second look cut into numbered pieces (services/review-request.ts, the short form): AI names the
// number of the piece that decides instead of copying its words, and the plugin takes the passage out itself. A piece
// is a sentence, or a few short lines of a table. Pure.
import { type Span, lineEnds, sentenceEnds } from "./review";

/** Shorter ones go together with what follows; a longer one is cut (a passage is never shown longer than this). */
const LEAST = 25, MOST = 300;

/** The pieces of text[from, to), one after the other, without the space around them. Nothing but space is left out. */
export function piecesOf(text: string, from = 0, to = text.length): Span[] {
  const part = text.slice(from, to), breaks = lineEnds(part), out: Span[] = [];
  let a = 0;
  const put = (b: number) => {
    const s = part.slice(a, b), lead = s.length - s.trimStart().length, words = s.trim();
    if (words) out.push({ from: from + a + lead, to: from + a + lead + words.length });
    a = b;
  };
  for (let i = 0; i < part.length; i++) {
    if (i + 1 - a >= MOST) {
      const cut = Math.max(part.lastIndexOf("\n", i), part.lastIndexOf(" ", i));
      put(cut > a + MOST / 2 ? cut : i + 1);
    } else if (breaks(i) && !/\d/.test(part.slice(a, i))) put(i + 1); // (a heading is no part of the sentence under it)
    else if (i + 1 - a >= LEAST && (sentenceEnds(part, i) || breaks(i)) && part.slice(a, i + 1).trim().length >= LEAST) put(i + 1);
  }
  put(part.length);
  return out;
}
