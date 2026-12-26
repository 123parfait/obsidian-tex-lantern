// Parts of an answer quoted into the next question (user, 12-18): how they are cut and put together. Plain text.
/** A quoted part is cut to about this many characters. */
export const QUOTE_MAX = 1000;
/** At most this many parts are quoted in one question (user, 12-18). */
export const QUOTES_MAX = 5;
/** Several quoted parts go to AI numbered, in the order they were added; one goes as it is. */
export const joinQuotes = (qs: readonly string[]): string => (qs.length > 1 ? qs.map((q, i) => `[${i + 1}] ${q}`).join("\n\n") : qs[0] ?? "");
export const clipQuote = (q: string) => { const t = q.trim(); return t.length > QUOTE_MAX ? t.slice(0, QUOTE_MAX) + " […]" : t; };
