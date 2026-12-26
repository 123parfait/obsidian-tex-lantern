// Anchors in an open note (spec v0.9 T3): pieces of text and places followed through every edit, and given back by
// undo. One field for all of them, so what AI wrote in (T5), what is being reviewed (T4) and where a discussion was
// asked all move the same way:
//   - an edit before a piece moves it; text typed inside a piece is not part of it (the piece splits around it), so
//     "you changed one word" takes only that word off it
//   - a piece whose text is all deleted goes; Ctrl+Z brings it back exactly as it was, Ctrl+Shift+Z takes it again
//   - adding or dropping an anchor is undone with the edit it came with (one undo for "AI wrote this in")
// Only drawn on screen by whoever uses it (decorations): nothing of it is in the .md.
import { type ChangeDesc, type EditorState, type Extension, StateEffect, StateField, type Transaction } from "@codemirror/state";
import { invertedEffects } from "@codemirror/commands";

/** One part of a piece: [from, to). A place is one part with from === to. */
export type Part = readonly [number, number];
export interface LiveAnchor { readonly id: string; readonly parts: readonly Part[] }

const mapParts = (parts: readonly Part[], ch: ChangeDesc): Part[] => parts.map(([a, b]) => [ch.mapPos(a, 1), ch.mapPos(b, -1)] as Part);
/**
 * A place kept for undo, after a later edit. The undo history counts it in the text as it will be after the undo, but
 * hands us the edit of the text as it is now: after a big deletion the place can lie past the end of that.
 */
const later = (pos: number, assoc: number, ch: ChangeDesc) => (pos <= ch.length ? ch.mapPos(pos, assoc) : pos + ch.newLength - ch.length);
/** Put anchors (new, or as they were before an edit that is undone). */
export const setAnchors = StateEffect.define<LiveAnchor[]>({ map: (v, ch) => v.map(x => ({ id: x.id, parts: x.parts.map(([a, b]) => [later(a, 1, ch), later(b, -1, ch)] as Part) })) });
/** Take anchors away. */
export const dropAnchors = StateEffect.define<string[]>();

/**
 * Where a piece is after `ch`: the parts it had, minus what was deleted, split around what was inserted inside it.
 * A place (one empty part) only moves; it stays before text typed at it.
 */
export function partsAfter(parts: readonly Part[], ch: ChangeDesc): Part[] {
  const out: Part[] = [];
  const keep = (a: number, b: number) => { const x = ch.mapPos(a, 1), y = ch.mapPos(b, -1); if (y > x) out.push([x, y]); };
  for (const [from, to] of parts) {
    if (from === to) { out.push([ch.mapPos(from, -1), ch.mapPos(from, -1)]); continue; }
    // the pieces of [from, to) no change touches
    let start = from;
    ch.iterChangedRanges((fA, tA) => {
      if (tA < start || fA > to) return;
      if (fA === tA && (fA <= start || fA >= to)) return; // typed right at its edge: not inside
      if (fA > start) keep(start, fA);
      start = Math.max(start, tA);
    });
    if (start < to) keep(start, to);
  }
  return out;
}

const sameParts = (a: readonly Part[], b: readonly Part[]) => a.length === b.length && a.every((p, i) => p[0] === b[i][0] && p[1] === b[i][1]);

export const anchorField = StateField.define<ReadonlyMap<string, LiveAnchor>>({
  create: () => new Map(),
  update(value, tr) {
    let next: Map<string, LiveAnchor> | null = null;
    const edit = () => (next ??= new Map(value));
    if (tr.docChanged) {
      for (const a of value.values()) {
        const parts = partsAfter(a.parts, tr.changes);
        if (!parts.length) edit().delete(a.id);
        else if (!sameParts(parts, a.parts)) edit().set(a.id, { id: a.id, parts });
      }
    }
    for (const e of tr.effects) {
      if (e.is(setAnchors)) for (const a of e.value) edit().set(a.id, a);
      else if (e.is(dropAnchors)) for (const id of e.value) edit().delete(id);
    }
    return next ?? value;
  },
});

/** What undo needs to give every anchor this transaction changed back as it was (other than plain moving). */
function inverse(tr: Transaction) {
  const before = tr.startState.field(anchorField, false), after = tr.state.field(anchorField, false);
  if (!before || !after) return [];
  const back: LiveAnchor[] = [], drop: string[] = [];
  for (const a of before.values()) {
    const now = after.get(a.id);
    // moved only (an edit before it): undo moves it back by itself
    if (now && tr.docChanged && sameParts(now.parts, mapParts(a.parts, tr.changes))) continue;
    if (now && !tr.docChanged && sameParts(now.parts, a.parts)) continue;
    back.push(a);
  }
  for (const id of after.keys()) if (!before.has(id)) drop.push(id);
  return [...(back.length ? [setAnchors.of(back)] : []), ...(drop.length ? [dropAnchors.of(drop)] : [])];
}

/** The field and its undo. */
export function anchors(): Extension { return [anchorField, invertedEffects.of(inverse)]; }

/** The anchors of a state (empty when the field is not there). */
export const anchorsIn = (state: EditorState): ReadonlyMap<string, LiveAnchor> => state.field(anchorField, false) ?? new Map();
