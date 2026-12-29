// The bar above the keyboard (editor/touch-bar.ts) lent to something that is no gray text and no template: words of a
// drawing being typed over. Whoever shows it takes it away again. Only on phones and tablets: elsewhere nothing listens.
import { type EditorState, StateEffect, StateField } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { BarModel } from "./touch-acts";

const lend = StateEffect.define<BarModel | null>();
export const ownBarField = StateField.define<BarModel | null>({
  create: () => null,
  update(v, tr) { for (const e of tr.effects) if (e.is(lend)) v = e.value; return v; },
});
export const ownBar = (state: EditorState) => state.field(ownBarField, false) ?? null;
export function lendBar(view: EditorView, bar: BarModel | null) {
  if (view.state.field(ownBarField, false) !== undefined && ownBar(view.state) !== bar) view.dispatch({ effects: lend.of(bar) });
}
