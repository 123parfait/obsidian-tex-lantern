// A number in your sentence that the sentences found for it do not have (0.5.5, user 12-29: 「还是希望一抓就准」): then no
// source goes in, whatever AI judged, or the note would say that a document gives a number it does not give. Only a
// number written in digits, in any unit it can be turned into; what it means there is for AI to judge. Pure.
import { factsOf } from "../core/facts";
import { SOURCE_LINKS } from "./link";

/** So far around a quoted sentence its neighbours are read along: the condition often stands in the one before. */
const REACH = 600;
const END = /[.!?](?=\s+[\p{Lu}\d(“"])|[。！？]|\n\s*\n|\n?\[…\]\n?/gu;

/** The words at [from, to) with the sentence before and the one after, on the same page. */
export function withNeighbours(text: string, from: number, to: number): string {
  const link = [...text.matchAll(SOURCE_LINKS())], top = link.filter(m => m.index < from).pop(), end = link.find(m => m.index >= to)?.index ?? text.length;
  const start = Math.max(top ? top.index + top[0].length : 0, from - REACH), stop = Math.min(end, to + REACH);
  const ends = [...text.slice(start, from).trimEnd().matchAll(END)].map(m => start + m.index + m[0].length).filter(x => x < from - 2), a = ends.length > 1 ? ends[ends.length - 2] : ends.length && from - ends[0] > REACH / 2 ? ends[0] : start;
  const next = [...text.slice(to, stop).matchAll(END)].map(m => to + m.index + m[0].length).find(x => x > to + 2) ?? stop;
  return text.slice(a, next).replace(/([a-z])-\s*\n\s*(?=[a-z])/g, "$1").replace(/\s+/g, " ").trim();
}

/** Your words without what is no part of the statement: links, footnotes, the numbers of a list of references. */
const stated = (s: string) => s.replace(SOURCE_LINKS(), " ").replace(/!?\[\[[^\]\n]*\]\]|\[\^[^\]\n]+\]|\[\d+(?:\s*[-–,，、]\s*\d+)*\](?!\()|\]\([^)\s]*\)/g, " ");

/** The numbers of your statement that none of these texts has. */
export function lostNumbers(yours: string, texts: readonly string[]): string[] {
  return [...new Set(factsOf(stated(yours), texts).flatMap(f => f.gaps).filter(g => g.n ?? /^\d+\/\d+$/.test(g.text)).map(g => g.text.trim()))];
}
