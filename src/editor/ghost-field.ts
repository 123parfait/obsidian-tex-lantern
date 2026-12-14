// Holds the current suggestions and draws them.
import { StateField } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView } from "@codemirror/view";
import type { PluginContext } from "../plugin-context";
import { contextKey } from "../learning/habits";
import { Ghost, clearEffect, cycleEffect, setEffect } from "./state";
import { GhostWidget } from "./widget";
import { moreNote } from "./more-note";
import { normalEditor } from "./guard";
import { askedOn } from "../services/ask";

export function makeGhostField(plugin: PluginContext) {
  return StateField.define<Ghost | null>({
    create: () => null,
    update(value, tr) {
      if (tr.effects.some(e => e.is(clearEffect))) return null;
      if (!plugin.settings.enabled || !normalEditor(tr.state)) return null;
      for (const e of tr.effects) if (e.is(setEffect)) return e.value;
      // While an input method is still composing (pinyin), stay out of the way; watcher.ts computes on compositionend
      if (tr.isUserEvent("input.type.compose")) return null;
      // Typing, or Backspace (changed your mind: "$123$" back to "$" gets the same hint as typing "$"), or any delete
      // inside a ";;request" (it changed, so say again what Tab does now)
      const head = tr.state.selection.main.head, lineAt = tr.state.doc.lineAt(head);
      const askEdit = tr.isUserEvent("delete") && !!askedOn(lineAt.text.slice(0, head - lineAt.from), plugin.settings.askTrigger);
      if (tr.docChanged && (tr.isUserEvent("input.type") || tr.isUserEvent("delete.backward") || askEdit) && tr.state.selection.main.empty) {
        const items = plugin.compute(tr.state);
        const line = tr.state.doc.lineAt(tr.state.selection.main.head);
        return items.length ? { items, index: 0, key: contextKey(line.text.slice(0, tr.state.selection.main.head - line.from)) } : null;
      }
      if (tr.docChanged || tr.selection) return null;
      for (const e of tr.effects)
        if (e.is(cycleEffect) && value)
          value = { ...value, index: (value.index + e.value + value.items.length) % value.items.length };
      return value;
    },
    provide: f => EditorView.decorations.from(f, (g): DecorationSet => {
      if (!g) return Decoration.none;
      const s = g.items[g.index];
      const shown = plugin.shown(s);
      if (!shown.insert && !shown.hint && !(plugin.settings.showPreview && s.preview && shown.insert)) return Decoration.none;
      // Text after the cursor that Tab will replace (e.g. "sqrt3" after a new $) is struck through
      const replaced = s.to && s.to > s.pos ? [Decoration.mark({ class: "tl-will-replace" }).range(s.pos, s.to)] : [];
      return Decoration.set([...replaced, Decoration.widget({ widget: new GhostWidget(shown.insert, s.replace, shown.hint, moreNote(g, plugin.settings.learned),
        plugin.settings.showPreview ? s.preview : undefined, v => plugin.acceptNow(v)), side: 1 }).range(s.pos)], true);
    }),
  });
}

