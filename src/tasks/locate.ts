// Finding a task's request again in a note that was closed and opened again (its place in the editor is gone then).
// The request text itself is the anchor. When it is not there any more, or it is not clear which copy it was, the
// task has no place: its answer is never put somewhere by guessing. No Obsidian, no editor.

export interface Place { from: number; to: number }
/** The text right before a request (before its selected text, if any) and right after it, when it was last seen. */
export interface Around { left: string; right: string }
/** How many characters on each side are kept and checked. */
export const AROUND = 16;

/** A full-width sign (；) read as its plain twin (;), so both count as the same trigger sign. */
const plain = (c: string) => {
  const n = c.charCodeAt(0);
  return n >= 0xff01 && n <= 0xff5e ? String.fromCharCode(n - 0xfee0) : c;
};

/**
 * Where `source` (the request as typed, e.g. ";;三阶矩阵") stands in `doc`. With several copies, the one nearest to
 * where it was last seen, unless two are equally near. `taken` = places other tasks already hold.
 * - A request that writes something new must end its line, and must not be the tail of a longer trigger
 *   (";;介绍" inside ";;;介绍" is another request).
 * - A request about `selected` text may stand mid-line: that text must stand right before it, unchanged.
 * - With `around` (the text on both sides when it was last seen), that text must be there unchanged too: a request
 *   changed while the note was closed (";;润色" → ";;润色并翻译"), or the same request in another paragraph, is not it.
 */
export function locate(doc: string, source: string, last: number, taken: Place[] = [], selected?: string, around?: Around): Place | null {
  if (!source) return null;
  let best: Place | null = null, bestGap = Infinity, tie = false;
  for (let i = doc.indexOf(source); i >= 0; i = doc.indexOf(source, i + 1)) {
    const end = i + source.length;
    if (selected !== undefined) {
      if (i < selected.length || doc.slice(i - selected.length, i) !== selected) continue;
    } else {
      const next = doc.charAt(end);
      if (next && next !== "\n" && next !== "\r") continue; // something was written after it: not the same request line
      if (i > 0 && plain(doc.charAt(i - 1)) === plain(source.charAt(0))) continue; // one more trigger sign before it
    }
    if (around) {
      const start = i - (selected?.length ?? 0);
      if (start < around.left.length || doc.slice(start - around.left.length, start) !== around.left) continue;
      if (doc.slice(end, end + around.right.length) !== around.right) continue;
    }
    if (taken.some(p => p.from < end && i < p.to)) continue;
    const gap = Math.abs(i - last);
    if (gap < bestGap) { best = { from: i, to: end }; bestGap = gap; tie = false; }
    else if (gap === bestGap) tie = true;
  }
  return tie ? null : best;
}

/**
 * Where a request from the request box stood (it was never in the text): the one place where the text on its left
 * and on its right are as they were when last seen. Several such places: the nearest, unless two are equally near.
 * Not found (the text around it was changed while the note was closed): null, never a guess.
 */
export function locatePoint(doc: string, around: Around | undefined, last: number, taken: Place[] = [], middle = ""): number | null {
  if (!around || (!around.left && !around.right && !middle)) return null;
  let best: number | null = null, bestGap = Infinity, tie = false;
  // `middle`: the selected text a request is about, between the left text and the place
  const key = around.left + middle + around.right;
  for (let i = doc.indexOf(key); i >= 0; i = doc.indexOf(key, i + 1)) {
    const at = i + around.left.length + middle.length;
    // the left text must reach the start of the note when it was shorter than it could be, and the same for the right
    if (around.left.length < AROUND && i !== 0) continue;
    if (around.right.length < AROUND && at + around.right.length !== doc.length) continue;
    if (taken.some(p => p.from === at && p.to === at)) continue;
    const gap = Math.abs(at - last);
    if (gap < bestGap) { best = at; bestGap = gap; tie = false; } else if (gap === bestGap) tie = true;
  }
  return tie ? null : best;
}
