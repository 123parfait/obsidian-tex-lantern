// A chart follows what it stands under (0.5.5 灯笺 ③④): change a number in the formula or a cell of the table, and its
// numbers change in the same step (one Ctrl+Z takes both back). Whether it follows is read from the numbers themselves
// (core/chart.ts); only while a formula is half written ("0.") is it remembered here which one the chart belongs to.
import { type ChangeDesc, EditorState, type Extension, StateEffect, StateField, type Text, Transaction } from "@codemirror/state";
import { followChart, readSource, sourceOf } from "../core/chart";
import { type ChartBlock, chartAround, chartAt, chartsBelow, codeChange, pieceAt, sourceAbove } from "./chart-place";

interface Wait { at: number; k: number }
const wait = StateEffect.define<{ at: number; k: number | null }>();
const waiting = StateField.define<Wait[]>({
  create: () => [],
  update(v, tr) {
    let w = tr.docChanged && v.length ? v.map(x => ({ ...x, at: tr.changes.mapPos(x.at, 1) })) : v;
    for (const e of tr.effects) if (e.is(wait)) { const { at, k } = e.value; w = w.filter(x => x.at !== at); if (k !== null) w = [...w, { at, k }]; }
    return w;
  },
});

/** The charts a change may move: the ones under the pieces it touches, and one whose own code it touches. */
function near(doc: Text, changes: ChangeDesc): ChartBlock[] {
  const out = new Map<number, ChartBlock>();
  changes.iterChangedRanges((from, to) => {
    for (const n of new Set([doc.lineAt(from).number, doc.lineAt(to).number])) {
      const own = chartAround(doc, n), piece = own ? null : pieceAt(doc, n);
      for (const c of own ? [own] : piece ? chartsBelow(doc, piece.last) : []) out.set(c.from, c);
    }
  });
  return [...out.values()];
}

const sameData = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

function follow(tr: Transaction, c: ChartBlock) {
  const old = tr.startState.doc, at = tr.changes.mapPos(c.from, 1), now = chartAt(tr.newDoc, tr.newDoc.lineAt(at).number);
  const src = sourceAbove(old, c.first), mem = tr.startState.field(waiting).find(w => w.at === c.from)?.k ?? null;
  const was = src === null ? null : readSource(src), k = (was && c.chart ? sourceOf(was, c.chart) : null) ?? mem;
  if (!was || k === null || !tr.newDoc.sliceString(at, at + 40).includes("```")) return null;
  const done = { edit: null, effect: mem === null ? null : wait.of({ at, k: null }) };
  if (now?.chart && c.chart && !sameData(now.chart.data, c.chart.data)) return done; // its numbers changed by hand: yours now
  const src2 = now && sourceAbove(tr.newDoc, now.first);
  if (now?.chart && src2 === src && !tr.changes.touchesRange(c.from, c.to)) return null;
  const f = now?.chart && src2 !== null && src2 !== undefined ? followChart(now.code, was, readSource(src2), k) : null;
  if (!f || !now) return { edit: null, effect: wait.of({ at, k }) };
  return { ...done, edit: codeChange(tr.newDoc, now, f.code) };
}

export function chartFollow(on: () => boolean): Extension {
  return [waiting, EditorState.transactionFilter.of(tr => {
    // undo brings the old numbers back by itself; what another device wrote is not answered here
    if (!tr.docChanged || !on() || tr.isUserEvent("undo") || tr.isUserEvent("redo") || tr.annotation(Transaction.remote)) return tr;
    const found = near(tr.startState.doc, tr.changes).map(c => follow(tr, c)).filter(x => !!x);
    const changes = found.map(x => x.edit).filter(x => !!x), effects = found.map(x => x.effect).filter(x => !!x);
    return changes.length || effects.length ? [tr, { changes, effects, sequential: true }] : tr;
  })];
}
