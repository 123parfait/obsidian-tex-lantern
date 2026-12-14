// Small editing helper for links in plain text (pure function, tested in markdown.test.ts).

/**
 * Tab right before the "]]" of a link or the "]" of a footnote being written ("[[name|]]", "[^1|]"): how far to
 * move to get out of it, or null when Tab should keep its normal job.
 */
export function linkTabOutSkip(lineBefore: string, after: string): number | null {
  if (after.startsWith("]]") && /\[\[[^\]]*$/.test(lineBefore)) return 2;
  if (after.startsWith("]") && /(?:\[\^|\^\[)[^\]]*$/.test(lineBefore)) return 1;
  return null;
}
