// The quiet second line of the hint box (no Obsidian here, so tests can call it).
import { KEYS, T } from "../i18n";
import type { Ghost } from "./state";

const WHOLE = /^(formula-guess|remembered|ai-formula|learned-guess)$/;

/** Accepted gray text this many times before other options are mentioned at all (one thing at a time). */
export const MORE_AFTER = 5;
/** Once the other-options key was used this many times, it is known: stop mentioning it. */
export const MORE_KNOWN = 3;

/**
 * The quiet second line: other options exist. Only after a few accepted suggestions, in plain words, and gone
 * once the key has been used a few times. While looking through them, which one this is.
 */
export function moreNote(g: Ghost, learned: Record<string, number>): string {
  const n = g.items.length;
  if (n < 2) return "";
  if (g.index > 0) return T(`第 ${g.index + 1} 个写法，共 ${n} 个`, `Option ${g.index + 1} of ${n}`);
  // A whole formula guessed after $: the empty formula is one key away, and that is worth saying from the start
  // (you may only want the $ … $ and to write something else). Quiet once the key is known.
  if (WHOLE.test(g.items[0].id) && g.items.some(x => /^open-(inline|display)$/.test(x.id)) && (learned["cycle"] ?? 0) < MORE_KNOWN)
    return T(`只要空公式？按 ${KEYS.next}`, `Just an empty formula? Press ${KEYS.next}`);
  if ((learned["accepted-any"] ?? 0) < MORE_AFTER || (learned["cycle"] ?? 0) >= MORE_KNOWN) return "";
  return T(`还有 ${n - 1} 个写法，按 ${KEYS.next} 看看`, `${n - 1} more — press ${KEYS.next} to see`);
}
