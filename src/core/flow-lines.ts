// The words on the arrows of a flowchart (是 / 否), found by their place in the drawing and changed where they stand in
// the code (0.5.5, user 12-28). Only those characters change. No editor here.
import { linesOf, readFlow, shownLabel, written } from "./flow";

/** The words of one arrow: which one the drawing calls it (from, to, the how-manieth between those two), and where they stand. */
export interface ArrowWords { id: string; words: string; at: { from: number; to: number } }

export function arrowWords(code: string): ArrowWords[] {
  const f = readFlow(code), out: ArrowWords[] = [], count = new Map<string, number>();
  if (!f) return out;
  for (const s of f.statements) s.links.forEach((l, k) => {
    const raw = code.slice(l.from, l.to), m = /\|([^|\n]*)\|/.exec(raw) ?? /^\s*<?(?:--|==|-\.)\s+([^\n]*?)\s*(?:-{2,}[->ox]|={2,}[=>ox]|\.+->?)\s*$/.exec(raw), text = m?.[1] ?? "";
    const a = m && text.trim() ? l.from + m.index + m[0].indexOf(text) + (text.length - text.trimStart().length) : -1;
    for (const x of s.groups[k].ids) for (const y of s.groups[k + 1].ids) {
      const pair = `L_${x}_${y}`, n = count.get(pair) ?? 0;
      count.set(pair, n + 1);
      if (a >= 0) out.push({ id: `${pair}_${n}`, words: linesOf(text.trim().replace(/^"([\s\S]*)"$/, "$1")), at: { from: a, to: a + text.trim().length } });
    }
  });
  return out;
}
/** The arrow a drawn label belongs to: by its name in the drawing, else by its words when only one has them. */
export function arrowOf(code: string, id: string, shown: string): ArrowWords | null {
  const bare = (s: string) => shownLabel(s).replace(/\s+/g, ""), all = arrowWords(code), same = all.filter(a => bare(a.words) === bare(shown));
  return same.find(a => a.id === id) ?? (same.length === 1 ? same[0] : null);
}
export const setArrow = (code: string, a: ArrowWords, words: string): string => (words.trim() ? code.slice(0, a.at.from) + written(words) + code.slice(a.at.to) : code);
