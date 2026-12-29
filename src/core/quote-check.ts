// Is this sentence really there, word for word? The one check behind every quotation on screen (user 12-24: a quoted
// sentence must be true): AI says which sentence it means, this looks for it in the text that was sent. It takes plain
// text and where the pages begin, nothing about notes, so a PDF or a web page is checked the same way
// (context/plain-note.ts makes a note plain first).
// Not counted as a difference: spaces and line breaks, a hyphen inside a word (also one that breaks it over two
// lines), ligatures, full-width or half-width forms, straight or curly quotes, the length of a dash. Everything else
// is: one other letter, one other digit, and it is not there. Pure.

/** A text to look in. pages[k] = where page k+1 begins (left out = it has no pages). */
export interface PlainText { text: string; pages?: readonly number[] }

/** A place it was found: [from, to) in the text, and the page it is on (pageEnd when it runs over to the next). */
export interface QuoteAt { from: number; to: number; page?: number; pageEnd?: number }

const SAME: Record<string, string> = {
  "。": ".", "｡": ".", "、": "、", "“": '"', "”": '"', "„": '"', "«": '"', "»": '"', "‘": "'", "’": "'", "‚": "'", "′": "'", "—": "-", "–": "-", "‒": "-", "―": "-", "−": "-", "‐": "-", "‑": "-", "〜": "~", "～": "~",
  "…": "...", "⋯": "...", "℃": "°C", "℉": "°F", "ﬀ": "ff", "ﬁ": "fi", "ﬂ": "fl", "ﬃ": "ffi", "ﬄ": "ffl", "ﬅ": "st", "ﬆ": "st", "µ": "μ", "Ω": "Ω",
};
const word = (c: string | undefined) => !!c && /[A-Za-z\u00c0-\u024f\u0370-\u03ff\u0400-\u04ff]/.test(c), digit = (c: string | undefined) => !!c && c >= "0" && c <= "9";

/** A text as it is compared: `at[i]` = where character i of it stands in the text given. */
export interface Folded { s: string; at: number[] }

export function fold(text: string): Folded {
  const out: string[] = [], at: number[] = [];
  let gap = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], code = c.charCodeAt(0);
    if (/\s/.test(c)) { gap = true; continue; }
    if (code === 0xad || code === 0xfeff || (code >= 0x200b && code <= 0x200d)) continue; // written, never seen
    const as = code >= 0xff01 && code <= 0xff5e && !SAME[c] ? String.fromCharCode(code - 0xfee0) : SAME[c] ?? c, last = out[out.length - 1];
    // A hyphen inside a word goes, with the line break after it: "extrac-\ntion" is "extraction" (AI writes "extrac- tion"; not "Abstract- This")
    if (as === "-" && !gap && word(last)) {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j])) j++;
      if (word(text[j]) && (j === i + 1 || /\n/.test(text.slice(i, j)) || /[a-z]/.test(text[j]))) { i = j - 1; continue; }
    }
    // A space is kept only where leaving it out would make one word or one number of two
    if (gap && ((word(last) && word(as[0])) || (digit(last) && digit(as[0])))) { out.push(" "); at.push(i); }
    gap = false;
    for (const x of as) { out.push(x); at.push(i); }
  }
  return { s: out.join(""), at };
}

/** A capital made small, or the other way round: AI begins with one where it quotes from the middle of a sentence. */
const turned = (key: string) => { const c = key[0], up = c.toUpperCase(); return (c === up ? c.toLowerCase() : up) + key.slice(1); };
/** The end marks of a sentence are not part of what is compared: AI leaves them out, or puts its own. */
const TAIL = /[.,;:'"]+$/;

/** Every place this sentence stands in the text (none = it is not there as given). */
export function findQuote(t: PlainText, quote: string, folded: Folded = fold(t.text)): QuoteAt[] {
  const cut = /[A-Za-z][-‐]\s*$/.test(quote), key = fold(quote).s.replace(cut ? /-$/ : TAIL, "");
  if (!key) return [];
  const out = placesOf(t, key, folded, cut);
  return out.length || !word(key[0]) ? out : placesOf(t, turned(key), folded, cut);
}
/** cut = it ends with a hyphen: the line ended there, inside a word. */
function placesOf(t: PlainText, key: string, { s, at }: Folded, cut: boolean): QuoteAt[] {
  const out: QuoteAt[] = [], broken = (i: number) => at[i] > at[i - 1] + 1 && /[-‐]\s*\n/.test(t.text.slice(at[i - 1] + 1, at[i]));
  for (let i = s.indexOf(key); i >= 0; i = s.indexOf(key, i + key.length)) {
    const end = i + key.length, before = s[i - 1], after = s[end];
    // Never from the middle of a number or a word: "20.1 %" is not in "120.1 %", nor in "20.15 %"
    // (but from where a line breaks inside a word: AI copies line by line)
    if ((digit(key[0]) && (digit(before) || (before === "." && digit(s[i - 2])))) || (word(key[0]) && word(before) && !broken(i))) continue;
    const last = key[key.length - 1];
    // ("ref. 18." and a line that begins with "0 20" are no 18.0)
    if ((digit(last) && (digit(after) || (after === "." && digit(s[end + 1]) && at[end + 1] === at[end] + 1))) || (word(last) && word(after) && !(cut && broken(end)))) continue;
    out.push({ from: at[i], to: at[end - 1] + 1, ...pageOf(t.pages, at[i], at[end - 1]) });
  }
  return out;
}

function pageOf(pages: readonly number[] | undefined, from: number, last: number): { page?: number; pageEnd?: number } {
  if (!pages?.length) return {};
  const of = (pos: number) => { let k = 0; while (k + 1 < pages.length && pages[k + 1] <= pos) k++; return k + 1; };
  const a = of(from), b = of(last);
  return { page: a, ...(b > a ? { pageEnd: b } : {}) };
}

/**
 * Long enough to say something by itself: 8 Chinese characters or 4 words (a number counts as a word). Shorter ones
 * stand everywhere; they count only as a whole line of their own (`line`: a row of a table, an item, a formula).
 */
export function saysEnough(quote: string, line = false): boolean {
  if (line) return /[\p{L}\p{N}]/u.test(quote);
  const wide = (quote.match(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g) ?? []).length;
  return wide + 2 * (quote.match(/[A-Za-z\u00c0-\u024f\u0370-\u03ff]+|\d+(?:[.,]\d+)*/g) ?? []).length >= 8;
}
