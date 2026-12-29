// Where the answers you took stand in this editor, and which discussion each came from. A request typed on the line
// right below one (no empty line between) goes on with that discussion. The places follow your edits; deleting the
// answer takes its place away, bringing the text back brings it back (anchorBack; a cut that is pasted: anchor-back.ts).
import { Facet, StateEffect, StateField } from "@codemirror/state";
import type { EditorState, Text, Transaction } from "@codemirror/state";
import { type Compared, asPut } from "../discuss/to-note";
import { inBreaks } from "./table-range";
import { oneThing } from "./thing";

/** An answer that went into the note at [from, to), from discussion `talk`. */
export interface TalkAnchor { talk: number; from: number; to: number }

/** An answer was taken (or found again in a reopened note). */
export const anchorTalk = StateEffect.define<TalkAnchor>();
/** The discussion is gone: its answer is plain text now. */
export const unanchorTalk = StateEffect.define<number>();
/** The text this answer stood in is back (Ctrl+Z, or a cut that was pasted): it stands there again (never for a discussion deleted or taken off meanwhile). */
export const anchorBack = StateEffect.define<TalkAnchor>({
  map: (a, m) => { const from = m.mapPos(a.from, 1), to = m.mapPos(a.to, -1); return to > from ? { talk: a.talk, from, to } : undefined; },
});
/** Is this discussion still there (not deleted, not taken off its place)? */
export const talkLives = Facet.define<(talk: number) => boolean>();

/** Discussions you took off their text (取消关联, deleted): no undo of something else puts them back there. */
export const takenOff = StateField.define<readonly number[]>({
  create: () => [],
  update: (list, tr) => tr.effects.reduce((l, e) => (e.is(unanchorTalk) ? [...l.filter(t => t !== e.value), e.value] : e.is(anchorTalk) && l.includes(e.value.talk) ? l.filter(t => t !== e.value.talk) : l), list),
});

export const talkAnchors = StateField.define<readonly TalkAnchor[]>({
  create: () => [],
  update(list, tr) {
    let out = list;
    if (tr.docChanged && list.length) {
      const next: TalkAnchor[] = [];
      for (const a of list) {
        // Text typed right before or right after the answer is not part of it
        const from = tr.changes.mapPos(a.from, 1), to = tr.changes.mapPos(a.to, -1);
        if (to > from) next.push(from === a.from && to === a.to ? a : { talk: a.talk, from, to });
      }
      out = next;
    }
    for (const e of tr.effects) {
      if (e.is(anchorTalk)) {
        if (e.value.from < 0 || e.value.to > tr.state.doc.length || e.value.to <= e.value.from) continue;
        const [from, to] = inBreaks(tr.state.doc, e.value.from, e.value.to), a = { talk: e.value.talk, from, to };
        // One place per discussion: the answer taken last
        out = [...out.flatMap(x => (x.talk === a.talk ? [] : besideOf(tr.state.doc, x, a))), a].sort((x, y) => x.from - y.from);
      } else if (e.is(anchorBack)) {
        const a = e.value;
        if (a.to > tr.state.doc.length || tr.startState.field(takenOff, false)?.includes(a.talk) || !tr.startState.facet(talkLives).every(f => f(a.talk))) continue;
        // (linked to other text meanwhile: it stays there; another discussion stands there now: it keeps the place)
        if (out.some(x => (x.talk === a.talk ? x.from < a.from || x.to > a.to : x.from < a.to && a.from < x.to))) continue;
        out = [...out.filter(x => x.talk !== a.talk), a].sort((x, y) => x.from - y.from);
      } else if (e.is(unanchorTalk)) out = out.filter(x => x.talk !== e.value);
    }
    return out;
  },
});

/** What is left of `x` next to the new place `a`: all of it, or, where they overlap, the one table or drawing beside it (you made two out of one, and the other half got a discussion of its own). */
function besideOf(doc: Text, x: TalkAnchor, a: TalkAnchor): TalkAnchor[] {
  if (x.from >= a.to || a.from >= x.to) return [x];
  const parts = [[x.from, a.from - 1], [a.to + 1, x.to]].filter(([f, t]) => t > f);
  const own = parts.flatMap(([f, t]) => { const o = oneThing(doc, f, t); return o && o.from >= f && o.to <= t ? [{ talk: x.talk, from: o.from, to: o.to }] : []; });
  return own.length === 1 ? own : [];
}

/**
 * What an undo of this change has to put back: the answers whose text it deleted, cut short at an end or put
 * something else in the place of. The others come back by themselves with the text.
 */
export function anchorsToGiveBack(tr: Transaction): StateEffect<TalkAnchor>[] {
  const was = tr.docChanged ? tr.startState.field(talkAnchors, false) ?? [] : [];
  if (!was.length) return [];
  const now = tr.state.field(talkAnchors, false) ?? [], back = tr.changes.invertedDesc;
  return was.filter(a => { const b = now.find(x => x.talk === a.talk); return !b || back.mapPos(b.from, 1) !== a.from || back.mapPos(b.to, -1) !== a.to; }).map(a => anchorBack.of(a));
}

/**
 * Where discussion `talk`'s answer stands in the note, when it is still exactly an answer that was taken (you did not
 * change it): putting another round in then takes its place instead of going below it. Changed by you: null.
 */
export function untouchedAnswer(state: EditorState, talk: number, rounds: readonly (Compared & { taken: boolean })[]): TalkAnchor | null {
  const a = state.field(talkAnchors, false)?.find(x => x.talk === talk);
  if (!a) return null;
  const text = state.doc.sliceString(a.from, a.to);
  return rounds.some(r => r.taken && asPut(r) === text) ? a : null;
}
