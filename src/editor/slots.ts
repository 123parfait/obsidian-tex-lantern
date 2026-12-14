// Empty boxes left in a template ({} [] table cells, list items…): Tab jumps to the next one.

/** Offsets of the empty boxes in an inserted template (cursor marker already removed). */
export function detectSlots(t: string): number[] {
  const out = new Set<number>();
  let m: RegExpExecArray | null;
  const braces = /\{\}|\[\]/g;
  while ((m = braces.exec(t))) out.add(m.index + 1);
  const to = /\\to (?=\})/g;                                // \lim_{x \to } → where x goes
  while ((m = to.exec(t))) out.add(m.index + 4);
  const cond = /\\text\{if (?=\})/g;                        // cases: the condition after "if"
  while ((m = cond.exec(t))) out.add(m.index + 9);
  const cells = /\| (?= \|)/g;                              // "|  |" table cell
  while ((m = cells.exec(t))) out.add(m.index + 2);
  const amp = /&=? (?=\\\\|$)/gm;                            // matrix / aligned cells
  while ((m = amp.exec(t))) out.add(m.index + m[0].length);
  let off = 0;
  t.split("\n").forEach((line, i) => {
    if (i > 0) {
      if (/^\s*([-*+] (\[ \] )?|\d+[.)] |> )$/.test(line) || /^[\w-]+: $/.test(line)) out.add(off + line.length);
      if (/^ ?&/.test(line)) out.add(off);
    }
    off += line.length + 1;
  });
  return [...out].sort((a, b) => a - b);
}

/** Order to visit: boxes after the cursor first, then any before it. */
export function slotOrder(slots: number[], caret: number): number[] {
  const rest = slots.filter(p => p !== caret);
  return [...rest.filter(p => p > caret), ...rest.filter(p => p < caret)];
}

/**
 * Where Tab goes after a template is taken: its empty boxes, then past a short closing part right after the cursor
 * ("[[|]]", "[^|]", "$|$"), so Tab leaves a link or footnote the same way it leaves a formula.
 */
export function stopsAfter(text: string, caret: number): number[] {
  const order = slotOrder(detectSlots(text), caret);
  const rest = text.slice(caret);
  if (rest && rest.length <= 3 && !/[\n\w\s]/.test(rest) && !order.includes(text.length)) order.push(text.length);
  return order;
}

const EMPTY_ITEM = /^\s*(?:[-*+] (?:\[[ xX]\] )?|\d+[.)] )$/;

/**
 * Enter pressed in a list made from a template ("1. 接线|" + Enter → Obsidian adds "2. "): the template's own empty
 * items further down ("2. ", "3. ") would stay behind as blank items. Returns the ranges to remove (each with the line
 * break before it). text = the whole note, boxes = the template's remaining boxes, lineEnd = end of the cursor's line.
 */
export function leftoverItems(text: string, boxes: number[], lineEnd: number): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (const p of [...new Set(boxes)].sort((a, b) => a - b)) {
    if (p <= lineEnd) continue;
    const start = text.lastIndexOf("\n", p - 1) + 1;
    const nl = text.indexOf("\n", p);
    const end = nl < 0 ? text.length : nl;
    if (p !== end || !EMPTY_ITEM.test(text.slice(start, end))) continue;
    if (!out.some(r => r.from === start - 1)) out.push({ from: start - 1, to: end });
  }
  return out;
}
