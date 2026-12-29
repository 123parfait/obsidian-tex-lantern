// The page numbers a journal printed on its pages (0.5.5): page 1 of the file may be page 149 of the volume, and that is the
// one a citation needs. It is told only where the pages say so themselves: a number at an end of their first or last lines
// that goes up by one from page to page. Not sure = nothing is said. Pure.
import type { TextPiece } from "./pdf-text";

/** Lines looked at, from the top and from the bottom of a page. */
const EDGE = 2, LEAST = 3;

/** The numbers at either end of the first and last lines of a page. */
function numbersAt(items: readonly TextPiece[]): Set<number> {
  const lines = new Map<number, { x: number; s: string }[]>();
  for (const p of items) {
    const t = p.transform ?? [];
    if (!p.str?.trim() || t.length < 6 || Math.abs(t[1]) > Math.abs(t[0])) continue; // (words up the side of the page are no line)
    const y = Math.round(t[5] / 3), at = [y, y - 1, y + 1].find(k => lines.has(k)) ?? y;
    lines.set(at, [...(lines.get(at) ?? []), { x: t[4], s: p.str }]);
  }
  const all = [...lines].sort((a, b) => b[0] - a[0]).map(l => l[1].sort((a, b) => a.x - b.x).map(p => p.s).join(" ").trim());
  return new Set([...all.slice(0, EDGE), ...all.slice(-EDGE)].flatMap(l => [/^\d{1,5}(?=\s|$)/.exec(l)?.[0], /(?:^|\s)(\d{1,5})$/.exec(l)?.[1]]).filter((x): x is string => !!x).map(Number));
}

/** What to add to a page of the file for the number printed on it (0 = the same, or not sure). */
export function printedShift(pages: readonly { n: number; items: readonly TextPiece[] }[]): number {
  const votes = new Map<number, number>();
  for (const p of pages) for (const k of numbersAt(p.items)) votes.set(k - p.n, (votes.get(k - p.n) ?? 0) + 1);
  const [best, next] = [...votes].sort((a, b) => b[1] - a[1]);
  return best && best[1] >= Math.max(LEAST, 0.6 * pages.length) && best[1] > (next?.[1] ?? 0) ? best[0] : 0;
}
