// Tab (accept / jump to next box), Ctrl+→ / ⌥→ (one word), Esc (dismiss), Alt+] / ⌃] (other candidates).
import { Prec, StateField } from "@codemirror/state";
import { effectiveKeys } from "../settings/keys";
import { tabOut } from "./math-assist";
import { isolateHistory } from "@codemirror/commands";
import { mayTakeKey } from "./guard";
import { platform } from "../platform";
import { EditorView, keymap } from "@codemirror/view";
import { Notice } from "obsidian";
import type TexLantern from "../main";
import type { Suggestion } from "../core";
import { intentOf } from "../features/intents";
import { contextKey } from "../learning/habits";
import { T } from "../i18n";
import { stopsAfter } from "./slots";
import { Ghost, clearEffect, cycleEffect, setEffect, slotEffect, slotField, suggestOpen } from "./state";

export function makeKeymap(plugin: TexLantern, field: StateField<Ghost | null>) {
  const current = (view: EditorView): Suggestion | null => {
    const g = view.state.field(field, false);
    return g ? g.items[g.index] : null;
  };
  const accept = (view: EditorView): boolean => {
    const g = view.state.field(field, false);
    const s = current(view);
    if (!s || !mayTakeKey(view) || view.state.selection.main.head !== s.pos) return false;
    if (suggestOpen()) return false; // let Obsidian's own popup (tags, links) keep Tab
    if (!plugin.shown(s).insert) return false;
    const caret = s.insert.indexOf("§");
    const text = s.insert.replace(/§/g, "");
    const at = caret < 0 ? text.length : caret;
    const replacedWord = view.state.doc.sliceString(s.from, s.pos);
    const boxes = stopsAfter(text, at).map(p => s.from + p);
    view.dispatch({
      changes: { from: s.from, to: s.to ?? s.pos, insert: text },
      selection: { anchor: s.from + at },
      effects: [clearEffect.of(null), slotEffect.of(boxes.length ? { list: boxes, from: s.from, to: s.from + text.length } : null)],
      userEvent: "input.complete",
      annotations: isolateHistory.of("full"), // Ctrl+Z undoes just the Tab: back to what you typed, gray text gone
      scrollIntoView: true,
    });
    plugin.settings.learned[s.id] = (plugin.settings.learned[s.id] ?? 0) + 1;
    plugin.habits.pick(g?.key ?? "", s.id, plugin.sceneOf(view.state));
    // A formula you might adjust right away: watch it, and learn your version if you change it
    if (text.length >= 3 && (s.math || text.includes("$"))) plugin.watchEdit(view, s.from, s.from + text.length, text);
    if (s.id === "ai") plugin.aiAcceptedAt = Date.now(); // the AI level checks this
    // AI understood a word for a structure: remember it so next time it works offline, instantly
    if (s.id === "ai" && s.replace) {
      const word = replacedWord.trim().toLowerCase();
      const kind = intentOf(s.insert);
      if (kind && word && word.length <= 16 && !/\s{2,}/.test(word)) plugin.settings.habits.words[word] = kind;
    }
    // Show the next step right away so Tab, Tab, Tab flows (not when boxes are waiting for Tab)
    if (!boxes.length && plugin.settings.enabled) {
      const next = plugin.compute(view.state).filter(n => n.insert && n.id !== s.id);
      const line = view.state.doc.lineAt(view.state.selection.main.head);
      if (next.length) view.dispatch({ effects: setEffect.of({ items: next, index: 0, key: contextKey(line.text.slice(0, view.state.selection.main.head - line.from)) }) });
    }
    void plugin.saveData(plugin.settings);
    return true;
  };
  plugin.acceptNow = accept;
  // Ctrl+→ takes just the next word of the gray text, like Copilot
  const acceptWord = (view: EditorView): boolean => {
    const s = current(view);
    if (!s || s.replace || !s.insert || !mayTakeKey(view) || view.state.selection.main.head !== s.pos || suggestOpen()) return false;
    if (!plugin.shown(s).insert) return false;
    const text = s.insert.replace(/§/g, "");
    const w = text.match(/^\s*(\\[a-zA-Z]+|[a-zA-Z0-9]+|[\u4e00-\u9fa5]|\S)/);
    if (!w || w[0].length >= text.length) return accept(view);
    const part = w[0];
    const rest = text.slice(part.length);
    const at = s.pos + part.length;
    view.dispatch({
      changes: { from: s.pos, insert: part },
      selection: { anchor: at },
      effects: setEffect.of({ items: [{ ...s, from: at, pos: at, insert: rest, preview: s.preview }], index: 0 }),
      userEvent: "input.complete",
    });
    return true;
  };
  const jump = (view: EditorView): boolean => {
    const v = view.state.field(slotField, false);
    if (!v || !v.list.length || !mayTakeKey(view) || suggestOpen()) return false;
    const [next, ...rest] = v.list;
    view.dispatch({ selection: { anchor: next }, effects: slotEffect.of(rest.length ? { ...v, list: rest } : null), scrollIntoView: true });
    return true;
  };
  const dismiss = (view: EditorView): boolean => {
    if (suggestOpen() || view.composing) return false; // Esc while composing cancels the input method, not us
    const g = view.state.field(field, false);
    if (!g) {
      if (!view.state.field(slotField, false)) return false;
      view.dispatch({ effects: slotEffect.of(null) });
      return true;
    }
    plugin.aiSeq++; // drop an AI answer still on its way
    const s = g.items[g.index];
    if (s && !s.id.startsWith("ai") && plugin.habits.skip(s.id, plugin.settings.muteAfter)) {
      new Notice(T(`以后不再提示：${s.label ?? s.hint.slice(0, 20)}（设置里可以恢复）`, `Won't suggest this again: ${s.label ?? s.hint.slice(0, 30)} (restore in settings)`), 6000);
    }
    void plugin.saveData(plugin.settings);
    view.dispatch({ effects: clearEffect.of(null) });
    return true;
  };

  const cycle = (dir: number) => (view: EditorView): boolean => {
    const g = view.state.field(field, false);
    if (!g || g.items.length < 2 || !mayTakeKey(view)) return false;
    view.dispatch({ effects: cycleEffect.of(dir) });
    return true;
  };

  // Keys from the settings (defaults per OS in settings/keys.ts). Each only acts while gray text or boxes are showing.
  const k = effectiveKeys(plugin.settings.keys);
  return Prec.highest(keymap.of([
    { key: k.accept, run: v => accept(v) || jump(v) || (k.accept === "Tab" && tabOut(plugin, v)) },
    { key: k.word, run: acceptWord },
    { key: k.dismiss, run: dismiss },
    { key: k.next, run: cycle(1) },
    { key: k.prev, run: cycle(-1) },
    // Ask AI at the cursor (desktop): TeX Lantern's own key, changeable in its settings (not an Obsidian hotkey)
    ...(platform.ai && k.ai ? [{ key: k.ai, run: (v: EditorView) => { if (!mayTakeKey(v)) return false; void plugin.aiSuggest(v); return true; } }] : []),
  ]));
}
