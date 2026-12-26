// A matrix just put in on a phone or tablet is filled in as cells: its brackets and boxes are drawn over the LaTeX, one
// box per place, while the cursor goes from cell to cell. The note holds the plain LaTeX all the time and the cursor
// stays in the note, so the keyboard never closes. Gone as soon as the matrix is left: then Obsidian draws it.
import { EditorState, type Extension, type Range, type TransactionSpec } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { stepSpec } from "./places";
import { type Place, slotField } from "./state";

export interface MatrixRow { from: number; to: number; cells: Place[] }
/** The lines of the matrix being filled in: its rows with their cells, and the lines around them (LaTeX to hide). */
export interface MatrixView { rows: MatrixRow[]; hidden: { from: number; to: number }[]; kind: string }

const OPEN = /^\s*\\begin\{([bpvBV]?)matrix\}\s*$/, CLOSE = /^\s*\\end\{[bpvBV]?matrix\}\s*$/;

/** The matrix the template places belong to, when it is written one row a line (null = none, or one drawn otherwise). */
export function matrixAt(state: EditorState): MatrixView | null {
  const v = state.field(slotField, false);
  if (!v?.all) return null;
  const doc = state.doc, first = doc.lineAt(v.from).number, last = Math.min(doc.lines, doc.lineAt(v.to).number + 1);
  let open = 0, kind = "";
  const rows: MatrixRow[] = [], hidden: { from: number; to: number }[] = [];
  for (let n = first; n <= last; n++) {
    const line = doc.line(n), m = OPEN.exec(line.text);
    if (m && !open) { open = n; kind = m[1]; hidden.push({ from: line.from, to: line.to }); continue; }
    if (!open) continue;
    if (CLOSE.test(line.text)) {
      hidden.push({ from: line.from, to: line.to });
      // The $$ lines right around it belong to it
      for (const k of [open - 1, n + 1]) if (k >= 1 && k <= doc.lines && doc.line(k).text.trim() === "$$") hidden.push({ from: doc.line(k).from, to: doc.line(k).to });
      hidden.sort((x, y) => x.from - y.from);
      return rows.length && rows.every(r => r.cells.length) ? { rows, hidden, kind } : null;
    }
    rows.push({ from: line.from, to: line.to, cells: v.all.filter(p => p.a >= line.from && p.b <= line.to) });
  }
  return null;
}

/** Half of an empty cell: the cursor stands between the two halves, in the middle of the box. */
class HalfCell extends WidgetType {
  constructor(readonly right: boolean, readonly now: boolean, readonly width: number) { super(); }
  eq(o: HalfCell) { return o.right === this.right && o.now === this.now && o.width === this.width; }
  toDOM() {
    const el = createSpan({ cls: `tl-cell-half ${this.right ? "is-right" : "is-left"}${this.now ? " is-now" : ""}` });
    el.setCssProps({ "--tl-cell": `${this.width}px` });
    return el;
  }
  ignoreEvent() { return false; }
}

const HIDE = Decoration.replace({});
/** The LaTeX between the cells of a row: "& " and "\\". */
const between = (r: MatrixRow): { from: number; to: number }[] => {
  const ends = [r.from, ...r.cells.map(c => c.b)], starts = [...r.cells.map(c => c.a), r.to];
  return ends.map((from, i) => ({ from, to: starts[i] })).filter(x => x.to > x.from);
};

/** Room between two boxes, and between the last one and the bracket (px); how wide a sign is about. */
const GAP = 8, EDGE = 10, SIGN = 10.5;
/** How wide each column is: what its longest cell needs, all rows alike. */
export function columnWidths(rows: readonly { cells: readonly Place[] }[]): number[] {
  const n = Math.max(...rows.map(r => r.cells.length)), least = n > 5 ? 38 : 54;
  return Array.from({ length: n }, (_, j) => Math.max(least, ...rows.map(r => { const c = r.cells[j]; return c ? Math.round((c.b - c.a) * SIGN + 18) : 0; })));
}

function draw(state: EditorState): DecorationSet {
  const m = matrixAt(state);
  if (!m) return Decoration.none;
  const head = state.selection.main.head, out: Range<Decoration>[] = [];
  m.hidden.forEach((h, i) => {
    out.push(Decoration.line({ class: "tl-mx-hidden" + (i === m.hidden.length - 1 ? " tl-mx-end" : "") }).range(h.from));
    if (h.to > h.from) out.push(HIDE.range(h.from, h.to));
  });
  const width = columnWidths(m.rows), half = Math.round(width.reduce((x, w) => x + w + GAP, 0) / 2 + EDGE);
  m.rows.forEach((r, i) => {
    out.push(Decoration.line({ attributes: { style: `--tl-mx-half: ${half}px` }, class: `tl-mx-row is-${m.kind || "none"}${i ? "" : " is-first"}${i < m.rows.length - 1 ? "" : " is-last"}` }).range(r.from));
    for (const x of between(r)) out.push(HIDE.range(x.from, x.to));
    r.cells.forEach((c, j) => {
      const now = head >= c.a && head <= c.b;
      if (c.b > c.a) out.push(Decoration.mark({ class: "tl-cell" + (now ? " is-now" : ""), attributes: { style: `--tl-cell: ${width[j]}px` } }).range(c.a, c.b));
      else out.push(Decoration.widget({ widget: new HalfCell(false, now, width[j]), side: -1 }).range(c.a), Decoration.widget({ widget: new HalfCell(true, now, width[j]), side: 1 }).range(c.a));
    });
  });
  return Decoration.set(out, true);
}

/**
 * Typing in the cells keeps the matrix whole: Enter goes to the next cell, Backspace in an empty cell (it would eat
 * the "&" you cannot see) to the one before. Null = an ordinary change.
 */
export function keepMatrix(state: EditorState, change: { from: number; to: number; text: string }, deleting: boolean): TransactionSpec | null {
  const m = matrixAt(state);
  if (!m) return null;
  const inCell = (p: number) => m.rows.some(r => r.cells.some(c => p >= c.a && p <= c.b));
  if (!deleting && /^\n\s*$/.test(change.text) && inCell(change.from)) return stepSpec(state, 1);
  const head = state.selection.main.head;
  if (!deleting || change.text || !inCell(head) || inCellWhole(m, change)) return null;
  return change.to === head ? stepSpec(state, -1) : change.from === head ? {} : null;
}
const inCellWhole = (m: MatrixView, ch: { from: number; to: number }) => m.rows.some(r => r.cells.some(c => ch.from >= c.a && ch.to <= c.b));

/** Only for phones and tablets (editor-setup.ts). */
export const matrixCells: Extension = [
  EditorView.decorations.compute([slotField, "selection", "doc"], draw),
  EditorState.transactionFilter.of(tr => {
    if (!tr.docChanged || !tr.startState.selection.main.empty) return tr;
    const typing = tr.isUserEvent("input") && !tr.isUserEvent("input.complete"), deleting = tr.isUserEvent("delete");
    if (!typing && !deleting) return tr;
    let n = 0, ch = { from: 0, to: 0, text: "" };
    tr.changes.iterChanges((from, to, _f, _t, text) => { n++; ch = { from, to, text: text.toString() }; });
    return (n === 1 && keepMatrix(tr.startState, ch, deleting)) || tr;
  }),
];
