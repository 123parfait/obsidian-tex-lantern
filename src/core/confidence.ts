// How sure TeX Lantern is that a suggestion is what you want (0–100), so the best one shows first whichever part of
// the plugin found it, instead of whichever part was asked first. A suggestion may say it itself (Suggestion.sure);
// otherwise its kind decides here. What you actually take moves these (services/suggestion-service.ts).
import { Suggestion } from "./types";

export const DEFAULT_SURE = 50;

const BASE: [RegExp, number][] = [
  [/^remembered/, 98],                        // the same words you took an answer for before
  [/^own-guess$/, 95],                        // your own formula, written after these words at least twice
  [/^spoken-math$/, 95],                      // math you said in words, every word of it read
  [/^formula-guess$/, 90],                    // a formula named right before the $ ("由勾股定理可得 $")
  [/^learned-math$/, 45],                     // the rest of a formula you wrote before (after the syntax rules)
  [/^learned-(word|phrase)$/, 35],            // the rest of a word or phrase from your notes: a guess at what comes next
  [/^(open|close)-(inline|display)$/, 20],    // only the $ sign
  [/^(ai-formula|learned-guess)$/, 15],       // a whole-formula guess with nothing in the words saying which one
];

/** How sure a suggestion is, before your own habits. */
export function baseSure(s: Suggestion): number {
  if (s.sure != null) return s.sure;
  for (const [re, v] of BASE) if (re.test(s.id)) return v;
  return DEFAULT_SURE;
}

/** Surest first; equal ones keep their order (the order your habits gave them). */
export function bySure(items: Suggestion[], sure: (s: Suggestion) => number = baseSure): Suggestion[] {
  return items.map((s, i) => ({ s, i, v: sure(s) })).sort((a, b) => b.v - a.v || a.i - b.i).map(x => x.s);
}
