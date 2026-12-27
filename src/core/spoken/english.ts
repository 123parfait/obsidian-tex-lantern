// Letters side by side that are an English word, not a product: "If a = b", "We use a/b", "a cat". No list of words:
// it goes by what stands around them.
import { ATOM_KEYS, DIV_OPS, FUNC_KEYS, GREEK_KEYS, JOINER_KEYS, MUL_OPS, REL_KEYS, STOPS, SUM_OPS } from "./expr-words";
import { Reader } from "./text";

/** Words with a meaning of their own in an expression ("ab plus c", "Um sin x"): before them letters are still math. */
const KNOWN = [...Object.keys(SUM_OPS), ...Object.keys(MUL_OPS), ...DIV_OPS, ...REL_KEYS, ...JOINER_KEYS, ...STOPS, ...FUNC_KEYS, ...GREEK_KEYS, ...ATOM_KEYS].filter(w => /^[A-Za-z]/.test(w));
/** What may follow a letter in words (postfix in expr.ts). */
const SAID_AFTER = /^(?:squared|cubed|transpose|inverse|factorial|bar|dot|hat|prime|tilde|degrees|sub|choose)$/;
/** A name with its index (Um = U_m), a differential (dt). */
const INDEX = /^[A-Z][mdqsepnrc]$/, DIFF = /^d[a-z]$/;

/**
 * name = the letters that start at `at` in s. In a formula parts stand beside a space only as single letters, names
 * with an index (U_m I_m), functions, or a differential behind what it belongs to (L di/dt). Other letters beside a
 * space are English, and then nothing here is read as math.
 */
export function isEnglish(s: string, at: number, name: string): boolean {
  if (!INDEX.test(name) && !DIFF.test(name) && /(?:^|[^A-Za-z\\])[A-Za-z]\d* $/.test(s.slice(0, at))) return true;
  const after = s.slice(at + name.length), next = /^ ([A-Za-z]+|\d|\()/.exec(after)?.[1];
  if (!next || SAID_AFTER.test(next) || (DIFF.test(name) && DIFF.test(next))) return false;
  if (INDEX.test(name) && (/^(?:\(|[A-Z])$/.test(next) || INDEX.test(next))) return false;
  return new Reader(after).peekWord(KNOWN) === null;
}
