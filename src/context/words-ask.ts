// The words to look for in whole papers (0.5.5): a sentence in Chinese has to find the English one that says the same.
// AI is asked once for the ways the things in it are written; without an answer the words of the question itself are
// looked for (services/paper-search.ts). Only the question goes along, nothing of a paper. Pure.
import { questionTerms } from "./find-parts";

/** At most so many things, and ways to write each. */
const THINGS = 8, WAYS = 10;

export function wordsPrompt(a: { request: string; selected?: string; before?: string; /** Not every question has to do with papers: AI says so. */ any?: boolean }): string {
  return `A program will search the full text of the user's papers for sentences that bear on ${a.selected ? "a statement of theirs, for it or against it" : "their question"}. Give it the words to search for; do not answer anything.
Name the things ${a.selected ? "the statement" : "the question"} is about, at most ${THINGS}, the most telling first: what is studied, what is measured, what is changed, the condition. Leave out words nearly every paper has (result, method, study, increase).
For each thing give the ways a paper may write it, at most ${WAYS}: in English and in Chinese, synonyms, the usual abbreviation, its symbol or unit when that is telling, and the opposite where a paper may say it that way round. Single words or fixed phrases, as they stand in a text.
${a.any ? `No paper may have to do with the question: writing, translating or changing a text, a calculation with the user's own numbers, how to use a program, small talk. Only then reply {"things": []}, and nothing is searched. When a paper could say something about it, name the things.\n` : ""}Reply with only this JSON: {"things": [["...", "..."], ["..."]]}
${a.before ? `\nAsked before, to understand it: """${a.before}"""\n` : ""}${a.selected ? `\nThe statement: """${a.selected}"""` : `\nThe question: """${a.request}"""`}`;
}

/** AI's reply (null = it is not one). */
export function readThings(raw: string): string[][] | null {
  const from = raw.indexOf("{"), to = raw.lastIndexOf("}");
  let j: unknown;
  try { j = JSON.parse(raw.slice(from, to + 1)); } catch { return null; }
  const l = (j as { things?: unknown } | null)?.things;
  if (!Array.isArray(l)) return null;
  const out = l.slice(0, THINGS).map(x => [...new Set((Array.isArray(x) ? x : [x]).flatMap(w => (typeof w === "string" && w.trim().length > 1 && w.length <= 60 ? [w.trim()] : [])))].slice(0, WAYS + 2)).filter(x => x.length);
  return out.length ? out : null;
}

/** AI said that no paper has to do with it. */
export const saysNone = (raw: string): boolean => /\{\s*"things"\s*:\s*\[\s*\]\s*\}/.test(raw);

/** The numbers with a digit after the point or of three digits and more: a paper writes those the same way. */
const numbers = (s: string) => [...new Set((s.match(/\d+(?:\.\d+)?/g) ?? []).filter(n => n.replace(".", "").length >= 2))].slice(0, 4).map(n => [n]);
/** Two names of one thing among the keywords of a card: 「气隙 air gap; …」. */
const PAIR = /([\u4e00-\u9fff]{2,12}) ([A-Za-z][A-Za-z0-9 /-]{1,50}?)(?=;|\n|$)/g;
/** What is looked for: AI's words and the numbers of the text itself, or (no answer) its own words, those your cards have in both languages (`cards` = what they say) in both. */
export function thingsOf(said: string[][] | null, text: string, cards = ""): string[][] {
  if (said) return [...said, ...numbers(text)];
  const low = text.toLowerCase(), pairs = [...cards.matchAll(PAIR)].map(m => [m[1], m[2]]).filter(p => p.some(w => low.includes(w.toLowerCase())));
  return [...new Map(pairs.map(p => [p.join("|").toLowerCase(), p])).values(), ...questionTerms(text).slice(0, 24).filter(t => !pairs.some(p => p.some(w => w.toLowerCase().includes(t)))).map(t => [t])];
}
