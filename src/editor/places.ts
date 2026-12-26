// The places of a template on a phone or tablet (no Tab there): the bar above the keyboard goes to the next one, back to
// the one before, and out of the template. Going to a place puts the cursor behind what is written in it. The rules
// are here, without a page; the bar itself is editor/touch-bar.ts.
import type { EditorState, TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { contextAt } from "../core";
import { detectSlots } from "./slots";
import { type Place, type Slots, slotEffect, slotField } from "./state";

/** Every place of a template just put in at `from`: where the cursor goes, then its empty boxes, in reading order. */
export function placesOf(text: string, caret: number, from: number): Place[] {
  return [...new Set([caret, ...detectSlots(text)])].sort((x, y) => x - y).map(p => ({ a: from + p, b: from + p }));
}

/** The place the cursor is in (-1 = before the first one). */
export function placeNow(all: readonly Place[], head: number): number {
  let at = -1;
  all.forEach((p, i) => { if (p.a <= head) at = i; });
  return at;
}

/** Where the bar stands: this place, how many, and whether the template has more than one line. Null = not in one. */
export function placeState(state: EditorState): { at: number; n: number; lines: boolean } | null {
  const v = state.field(slotField, false);
  if (!v?.all?.length || !state.selection.main.empty) return null;
  return { at: Math.max(0, placeNow(v.all, state.selection.main.head)), n: v.all.length, lines: manyLines(state, v) };
}
const manyLines = (state: EditorState, v: Slots) => state.doc.lineAt(v.from).number < state.doc.lineAt(v.to).number;

/** The next place (by = 1) or the one before (-1); after the last one, out of the template. */
export function stepSpec(state: EditorState, by: 1 | -1): TransactionSpec | null {
  const v = state.field(slotField, false);
  if (!v?.all?.length) return null;
  const to = placeNow(v.all, state.selection.main.head) + by;
  if (to >= v.all.length) return leaveSpec(state);
  const p = v.all[Math.max(0, to)];
  return { selection: { anchor: p.b }, effects: slotEffect.of({ ...v, list: v.list.filter(x => x !== p.a) }), scrollIntoView: true };
}

/** The end of the template with the formula around it ($$ under a matrix belongs to it). */
function endOf(state: EditorState, to: number): number {
  const mode = contextAt(state.doc, to).mode;
  if (mode === "none") return to;
  const sign = mode === "display" ? "$$" : "$", i = state.doc.sliceString(to, Math.min(state.doc.length, to + 2000)).indexOf(sign);
  return i < 0 ? to : to + i + sign.length;
}

/**
 * Out of the template: behind it when it stands in a line, else on a line of its own under it. Under a list, a table
 * or a quote one line stays free between (the text would go on in it); lines that are free already are used.
 */
export function leaveSpec(state: EditorState): TransactionSpec | null {
  const v = state.field(slotField, false);
  if (!v) return null;
  const doc = state.doc, end = endOf(state, v.to), last = doc.lineAt(end);
  if (!manyLines(state, v)) return { selection: { anchor: end }, effects: slotEffect.of(null), scrollIntoView: true };
  const gap = /^\s*([-*+>|]|\d+[.)])/.test(last.text) ? 2 : 1;
  let free = 0;
  while (free <= gap && last.number + free < doc.lines && !doc.line(last.number + free + 1).text.trim()) free++;
  const more = last.number + free < doc.lines, add = "\n".repeat(Math.max(0, gap + (more ? 1 : 0) - free));
  return { ...(add ? { changes: { from: last.to, insert: add } } : {}), selection: { anchor: add ? last.to + gap : doc.line(last.number + gap).from }, effects: slotEffect.of(null), userEvent: "input", scrollIntoView: true };
}

const run = (view: EditorView, spec: TransactionSpec | null) => { if (spec) view.dispatch(spec); return !!spec; };
export const stepPlace = (view: EditorView, by: 1 | -1) => run(view, stepSpec(view.state, by));
export const leavePlaces = (view: EditorView) => run(view, leaveSpec(view.state));
