// A sentence out of a PDF, whose lines end where the page ends them, as one line to show and to keep. A word broken
// over two lines is put together again ("brush-\nless" → "brushless"); a hyphen that was there before the break
// ("air-\ngap") stays, where the same word stands unbroken with it somewhere else in the text (0.5.5). Pure.

const BROKEN = /([A-Za-z]+)-[^\S\n]*\n\s*([a-z]+)([^\s\p{L}\d-]*)([^\S\n]*\n?)/gu;

/** `whole` = the text it comes from. */
export function oneLine(s: string, whole = s): string {
  return joined(s, whole).replace(/([\u3400-\u9fff，。；：、])\n\s*(?=[\u3400-\u9fff，。；：、])/g, "$1").replace(/\s+/g, " ").replace(/\.(?: \.){2}(?! ?\.)/g, "…").trim();
}

/** A whole page with its lines as they are, only the words broken over two of them put together: the line ends after the word. */
export const mended = (s: string, whole = s): string => joined(s, whole, "\n");
function joined(s: string, whole: string, then?: string): string {
  const all = BROKEN.test(s) ? whole.toLowerCase() : "";
  BROKEN.lastIndex = 0;
  return s.replace(BROKEN, (_, a: string, b: string, end: string, gap: string) => a + (hyphened(all, `${a}-${b}`.toLowerCase()) ? "-" : "") + b + end + (gap && (then ?? gap)));
}

/** "air-gap" stands there as a word of its own, or as one with an ending ("air-gaps"). */
function hyphened(all: string, word: string): boolean {
  for (let i = all.indexOf(word); i >= 0; i = all.indexOf(word, i + 1)) if (!/[a-z-]/.test(all[i - 1] ?? "")) return true;
  return false;
}

/** Kept before 0.5.5 was finished with a space at the break ("brush- less"): as it is looked up. */
export const joinedAgain = (quote: string) => quote.replace(/([A-Za-z])- (?=[a-z])/g, "$1-");
