// A slash between two names is as often "or" as a fraction: "and/or", "TCP/IP", "km/h", "I/O".

/** What stands for one quantity: a letter, a letter with its index (Um), a differential (dt). */
const QUANTITY = /^(?:[A-Za-z]|[A-Z][mdqsepnrc]|d[a-z])$/;

/** Nothing but names around a slash (a number may stand in front: "5 km/h"), and not both of them quantities. */
export function namesWithSlash(text: string): boolean {
  const m = /^(?:\d+(?:\.\d+)? ?)?([A-Za-z]+)\/([A-Za-z]+)$/.exec(text.trim());
  return !!m && !(QUANTITY.test(m[1]) && QUANTITY.test(m[2]));
}

/**
 * Two capitals with a slash at the end of words ("检查 I/O", "an A/B"): an abbreviation or a fraction, nobody can
 * tell. "等于U/R" and a line with nothing else on it are math.
 */
export function capitalsInSentence(text: string): boolean {
  const m = /^(.*(?:[一-龥]|[A-Za-z]\s))\s*[A-Z]\/[A-Z]$/.exec(text);
  return !!m && !/(?:等于|除以|乘以|加上|减去)$/.test(m[1].trimEnd());
}
