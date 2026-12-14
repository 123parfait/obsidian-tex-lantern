// Small editing helpers for formulas (pure functions, tested in tests/run.ts):
// Tab out of brackets, Backspace deletes an empty pair, the formula around the cursor, bracket colors.

/**
 * Tab inside a formula with a closing bracket right after the cursor: how far to move.
 * "}{" → into the next empty box; "}" ")" "]" "\right)" → just past it; "$" / "$$" → out of the formula.
 * Returns the number of characters to skip, or null when Tab should keep its normal job.
 */
export function tabOutSkip(after: string): number | null {
  const m = after.match(/^ *(\\right\s*(?:\\[{}|]|[)\]|.])|\\\}|[}\])])/); // " \right)" of the \left( template too
  if (m) {
    const n = m[0].length;
    return after[n] === "{" ? n + 1 : n; // \frac{a}|{} → straight into the second box
  }
  if (after.startsWith("$$")) return 2;
  if (after.startsWith("$")) return 1;
  return null;
}

/** Pairs Backspace removes together when nothing is between them. Longest first. */
const PAIRS: [string, string][] = [["$$", "$$"], ["**", "**"], ["==", "=="], ["~~", "~~"], ["%%", "%%"],
  ["$", "$"], ["{", "}"], ["(", ")"], ["[", "]"], ["`", "`"]];

/** Backspace with the cursor between an empty pair ("$|$", "{|}", "**|**"): length of each half, else 0. */
export function emptyPairAt(before: string, after: string): number {
  for (const [o, c] of PAIRS) {
    if (!before.endsWith(o) || !after.startsWith(c)) continue;
    // "\{" is an escaped brace (literal), and "x$" + "$y" is two formulas meeting — leave those alone
    if (o === "{" && before.endsWith("\\{")) continue;
    if (o === "$" && (before.endsWith("$$") || after.startsWith("$$"))) continue;
    return o.length;
  }
  return 0;
}

/** Where the formula containing the cursor ends (the position of its closing $ / $$, or the line / 2000 chars). */
export function formulaEnd(textAfter: string, display: boolean): number {
  if (display) { const i = textAfter.indexOf("$$"); return i < 0 ? Math.min(textAfter.length, 2000) : i; }
  const nl = textAfter.indexOf("\n");
  const line = nl < 0 ? textAfter : textAfter.slice(0, nl);
  let i = 0;
  while (i < line.length) {
    if (line[i] === "\\") { i += 2; continue; }
    if (line[i] === "$") return i;
    i++;
  }
  return line.length;
}

export interface BracketMark { from: number; to: number; depth: number; match: boolean }

/**
 * Brackets in a formula, with their nesting depth (for colors) and whether they are the pair around the cursor.
 * Escaped \{ \} count as brackets too (they are visible braces in the result).
 */
export function bracketMarks(tex: string, cursor: number): BracketMark[] {
  const marks: BracketMark[] = [];
  const stack: { at: number; len: number; ch: string; depth: number }[] = [];
  const close: Record<string, string> = { "}": "{", ")": "(", "]": "[" };
  let inner: [number, number] | null = null; // the innermost pair around the cursor
  for (let i = 0; i < tex.length; i++) {
    let ch = tex[i], len = 1;
    if (ch === "\\") {
      if (tex[i + 1] === "{" || tex[i + 1] === "}") { ch = tex[i + 1]; len = 2; } else { i++; continue; }
    }
    if (ch === "{" || ch === "(" || ch === "[") { stack.push({ at: i, len, ch, depth: stack.length }); i += len - 1; continue; }
    if (close[ch]) {
      const top = stack.length && stack[stack.length - 1].ch === close[ch] ? stack.pop()! : null;
      if (top) {
        marks.push({ from: top.at, to: top.at + top.len, depth: top.depth, match: false }, { from: i, to: i + len, depth: top.depth, match: false });
        if (top.at < cursor && cursor <= i && (!inner || top.at > inner[0])) inner = [top.at, i];
      }
      i += len - 1;
    }
  }
  if (inner) for (const m of marks) if (m.from === inner[0] || m.from === inner[1]) m.match = true;
  return marks.sort((a, b) => a.from - b.from);
}
