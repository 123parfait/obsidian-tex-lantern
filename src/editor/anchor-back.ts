// An answer you cut and paste, or drag to another line, takes its place along (0.5.5, user 12-26: 剪切再粘贴), when that
// very text stands in the note once. (Deleted and undone: talk-anchors.ts anchorsToGiveBack, with the undo history.)
// Never by the text alone: a copy, or one of two that are the same, belongs to nobody until you say so. In one note only.
import { EditorState, type Extension, StateField, Transaction } from "@codemirror/state";
import { type TalkAnchor, anchorBack, takenOff, talkAnchors } from "./talk-anchors";

interface Gone { talk: number; text: string }
/** So many are remembered, none longer than this, none so short that it may stand anywhere. */
const MOST = 5, LONGEST = 60_000, SHORTEST = 8;

const anchorsOf = (state: EditorState) => state.field(talkAnchors, false) ?? [];
const goes = (a: TalkAnchor, tr: Transaction) => tr.changes.mapPos(a.to, -1) <= tr.changes.mapPos(a.from, 1);
/** The answers this step takes out of the note, by your own hand. */
function takenOut(tr: Transaction): Gone[] {
  if (!tr.docChanged || !tr.annotation(Transaction.userEvent)) return [];
  return anchorsOf(tr.startState).filter(a => a.to - a.from >= SHORTEST && a.to - a.from <= LONGEST && goes(a, tr)).map(a => ({ talk: a.talk, text: tr.startState.sliceDoc(a.from, a.to) }));
}

const goneTexts = StateField.define<readonly Gone[]>({
  create: () => [],
  update(list, tr) {
    if (!tr.docChanged) return list;
    if (!tr.annotation(Transaction.userEvent)) return list.length && tr.changes.newLength && !tr.changes.mapPos(tr.changes.length, -1) ? [] : list; // (another text altogether)
    const now = anchorsOf(tr.state), out = [...list, ...takenOut(tr)].filter(g => !now.some(a => a.talk === g.talk) && !tr.state.field(takenOff).includes(g.talk));
    return out.length || list.length ? out.slice(-MOST) : list;
  },
});

/** Where a text that had gone stands again after this step (null = it does not, or in more than one place). */
function backAt(tr: Transaction, g: Gone): TalkAnchor | null {
  let put = false;
  tr.changes.iterChanges((_a, _b, _c, _d, ins) => { put ||= ins.length >= g.text.length && ins.toString().includes(g.text); });
  if (!put) return null;
  const doc = tr.newDoc.toString(), at = doc.indexOf(g.text);
  return at >= 0 && doc.indexOf(g.text, at + 1) < 0 ? { talk: g.talk, from: at, to: at + g.text.length } : null;
}

export const movedText: Extension = [
  takenOff,
  goneTexts,
  EditorState.transactionExtender.of(tr => {
    if (!tr.docChanged || !tr.isUserEvent("input") && !tr.isUserEvent("move")) return null;
    const gone = [...(tr.startState.field(goneTexts, false) ?? []), ...takenOut(tr)];
    if (!gone.length) return null;
    const effects = gone.flatMap(g => { const a = backAt(tr, g); return a ? [anchorBack.of(a)] : []; });
    return effects.length ? { effects } : null;
  }),
];
