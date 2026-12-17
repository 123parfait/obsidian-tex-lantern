// Where the answers you took stand in this editor, and which discussion each came from. A request typed on the line
// right below one (no empty line between) goes on with that discussion. The places follow your edits; deleting the
// answer takes its place away (the discussion is not reached from there any more).
import { StateEffect, StateField } from "@codemirror/state";

/** An answer that went into the note at [from, to), from discussion `talk`. */
export interface TalkAnchor { talk: number; from: number; to: number }

/** An answer was taken (or found again in a reopened note). */
export const anchorTalk = StateEffect.define<TalkAnchor>();
/** The discussion is gone: its answer is plain text now. */
export const unanchorTalk = StateEffect.define<number>();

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
        const a = e.value;
        if (a.from < 0 || a.to > tr.state.doc.length || a.to <= a.from) continue;
        // One place per discussion: the answer taken last
        out = [...out.filter(x => x.talk !== a.talk && !(x.from < a.to && a.from < x.to)), a].sort((x, y) => x.from - y.from);
      } else if (e.is(unanchorTalk)) out = out.filter(x => x.talk !== e.value);
    }
    return out;
  },
});
