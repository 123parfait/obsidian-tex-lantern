// Where the Markdown table around a position starts and ends (pure, for "delete the whole table").

/** The table lines around pos: from the start of the first line to the end of the last (with its line break). */
export function tableRange(text: string, pos: number): { from: number; to: number; empty: boolean } | null {
  const lines = text.split("\n");
  const starts: number[] = [];
  let off = 0;
  for (const l of lines) { starts.push(off); off += l.length + 1; }
  let i = starts.findIndex((s, k) => pos >= s && pos <= s + lines[k].length);
  if (i < 0) return null;
  const isRow = (k: number) => k >= 0 && k < lines.length && /^\s*\|.*\|\s*$/.test(lines[k]);
  if (!isRow(i)) { if (isRow(i + 1)) i++; else if (isRow(i - 1)) i--; else return null; } // a widget may sit just before/after
  let a = i, b = i;
  while (isRow(a - 1)) a--;
  while (isRow(b + 1)) b++;
  if (b - a < 1 || !/^\s*\|?\s*:?-{3,}/.test(lines[a + 1])) return null; // needs the | --- | line
  const rows = lines.slice(a, b + 1).filter((_, k) => k !== 1);
  // A stray "| --- | --- |" row (drawn as lines inside the cells) is not something written either
  const empty = rows.every(l => l.split("|").every(c => /^[\s:]*-*[\s:]*$/.test(c)));
  const to = b + 1 < lines.length ? starts[b + 1] : starts[b] + lines[b].length;
  const from = b + 1 < lines.length || a === 0 ? starts[a] : starts[a] - 1; // last thing in the note: take the line break before it
  return { from: Math.max(0, from), to, empty };
}
