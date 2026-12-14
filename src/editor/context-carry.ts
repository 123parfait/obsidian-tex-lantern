// Long notes: on each edit, hand the line states remembered for the old text to the new one (core carryContext), so
// "am I in a formula / code block?" is worked out from the last remembered line before the cursor, not from the top.
// First among the editor parts, so the gray text computed on the same keystroke already benefits.
import { StateField } from "@codemirror/state";
import { carryContext } from "../core";

export const contextCarry = StateField.define<null>({
  create: () => null,
  update(v, tr) {
    if (!tr.docChanged) return v;
    let first = -1;
    tr.changes.iterChangedRanges(fromA => { if (first < 0) first = fromA; }); // in order: the first is the earliest
    if (first >= 0) carryContext(tr.startState.doc, tr.state.doc, first);
    return v;
  },
});
