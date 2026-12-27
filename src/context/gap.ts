// A sentence that lost its words with its tag (real Claude Code, 12-26: 「山雨那一段写的是：」, 「本次的记录是。」): AI had
// put the quoted words only inside <src>, and tags are never shown. The prompt asks for whole sentences (cite.ts); where
// one still stops short right at a tag, the quoted words are shown there. Pure.

/** It stops short: after a colon, after 是 or "is" with nothing behind it, or between empty quotation marks. */
const SHORT = /[：:]$|(?:^|[^不\s])是$|\b(?:is|are|was|were|says?|reads?|said)$/i, OPENED = /[「『“"]$/, CLOSES = /^[」』”"]/;
const ENDS = /^[ \t]*(?:[。．.；;，,！!？?）)]|\n|$)/, BLOCK = /^\s*(?:[-*+>|]|\d+[.)]|`{3}|~{3}|\$\$|!\[)/;
const letters = (s: string) => (s.match(/[\p{L}\p{N}]/gu) ?? []).join("").toLowerCase();

/** A table row or list item, as words in a sentence. */
function asWords(q: string): string {
  const s = q.replace(/\s*\n\s*/g, " ").trim();
  return s.startsWith("|") ? s.split("|").map(x => x.trim()).filter(Boolean).join(", ") : s.replace(/^(?:[-*+]|\d+[.)]|#{1,6}|>)\s+(?:\[.\]\s+)?/, "");
}

/**
 * What to show where a tag with the words `quoted` stood: "" = nothing is missing. before / after = the answer around it
 * without its tags; more = the answer is still being written, so its end says nothing yet.
 */
export function gapWords(before: string, after: string, quoted: readonly string[], more: boolean): string {
  // (**bold** around the tag says nothing)
  const bold = /[*_]+$/.exec(before)?.[0] ?? "", inBold = !!bold && after.startsWith(bold), line = (inBold ? before.slice(0, -bold.length) : before).trimEnd(), rest = inBold ? after.slice(bold.length) : after;
  const open = OPENED.test(line) && CLOSES.test(rest.trimStart()), q = quoted.map(asWords).filter(x => letters(x));
  if (!q.length || (!open && (!SHORT.test(line) || !ENDS.test(rest)))) return "";
  if (!open && (more && !rest.trim() || BLOCK.test(rest))) return "";
  // Said in this very sentence, or right on the next line after a colon: nothing was lost. (Somewhere else in the answer
  // is not enough: 「本次的记录是。」 stayed empty because the sentence before it had the same words, 12-26)
  const all = letters((line.split(/[。！？!?\n]/).pop() ?? "") + (/^\s*\n/.test(rest) ? rest.trimStart().split("\n")[0] : ""));
  if (q.every(x => all.includes(letters(x)))) return "";
  const stop = /^[ \t]*[。．.；;，,！!？?]/.test(rest) || open, text = q.map(x => (stop ? x.replace(/[。．.；;，,]+$/, "") : x));
  if (open) return text.join("；");
  const han = /[\p{Script=Han}：]$/u.test(line), row = quoted.some(x => x.trim().startsWith("|"));
  return (han || inBold || /\s$/.test(before) ? "" : " ") + (row ? text.join("; ") : text.map(x => (han ? `「${x}」` : `“${x}”`)).join(han ? "、" : ", "));
}
