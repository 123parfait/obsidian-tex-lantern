// The statements of an answer that a second look goes through (core/review.ts): the same items you can light up and
// keep in its box (pick.ts), without those that state nothing (a heading, a rule, program code, a formula on its own
// lines). No Obsidian and no editor here.
import { pickItems } from "./pick";

export interface Stated { /** Its number in the request, from 1. */ k: number; /** Which item of the answer (pick.ts). */ item: number; from: number; to: number; text: string }

/** So many go into one request; of a longer answer the first ones, and it is said how many were left. */
export const STATED_MAX = 40;

const NOTHING = /^\s*(?:#{1,6}\s|(?:`{3,}|~{3,})|\$\$|([-*_])(?:\s*\1){2,}\s*$)/;

/** `only` = just these items (what you selected or kept). more = how many were left out because there are too many. */
export function statedOf(answer: string, only?: ReadonlySet<number>): { list: Stated[]; more: number } {
  const list: Stated[] = [];
  let at = 0, more = 0;
  pickItems(answer).forEach((it, item) => {
    const from = at + it.src.length - it.src.trimStart().length, text = it.src.trim();
    at += it.src.length;
    if (!text || (only && !only.has(item)) || NOTHING.test(text) || !/[\p{L}\p{N}]/u.test(text)) return;
    if (list.length >= STATED_MAX) { more++; return; }
    list.push({ k: list.length + 1, item, from, to: from + text.length, text });
  });
  return { list, more };
}
