// Watches typing pauses: a light tip on an empty line, and (if turned on) asking AI by itself.
import { StateField } from "@codemirror/state";
import { EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { editorInfoField } from "obsidian";
import type { PluginContext } from "../plugin-context";
import { mathContext } from "../core";
import { LEADS_TO_FORMULA, guessContext, messySpan } from "../features/formula-guess";
import { T, withKeys } from "../i18n";
import { Ghost, setEffect, slotEffect, slotField, suggestOpen } from "./state";
import { leftoverItems } from "./slots";
import { contextKey } from "../learning/habits";
import { platform } from "../platform";
import { AutoAi, autoAiAllowed } from "../services/ai-gate";
import type { Saved } from "../ai/usage";

export function makeWatcher(plugin: PluginContext, field: StateField<Ghost | null>) {
  /** The single check for automatic AI at the cursor of this state (see services/ai-gate.ts). */
  const mayAsk = (view: EditorView, kind: AutoAi) => {
    const st = view.state, head = st.selection.main.head;
    return st.selection.main.empty && autoAiAllowed(plugin.settings, kind, st.doc.sliceString(0, head), platform.ai, plugin.ai.usage.autoToday());
  };
  // Ask AI by itself after a pause, only when the rules have nothing to say
  return [ViewPlugin.fromClass(class {
    timer: number | null = null;
    constructor(readonly view: EditorView) {}
    update(u: ViewUpdate) {
      // Obsidian's own popup (tags, links, slash commands) open: the gray text steps aside (styles.css)
      activeDocument.body?.classList.toggle("tl-popup-open", suggestOpen());
      if (u.docChanged || u.selectionSet) plugin.trackEdit(this.view, u.docChanged ? u.changes : null);
      if (u.docChanged) this.dropLeftoverItems(u);
      if (this.timer !== null) { window.clearTimeout(this.timer); this.timer = null; }
      if (!plugin.settings.enabled) return;
      // Resting on an empty line: a light tip about what can be typed here (fades once seen enough)
      const st = this.view.state;
      const head = st.selection.main.head;
      if ((u.docChanged || u.selectionSet) && st.selection.main.empty && st.doc.lineAt(head).text === "" && plugin.settings.showHints) {
        this.timer = window.setTimeout(() => {
          this.timer = null;
          const now = this.view.state;
          if (now.selection.main.head !== head || now.doc.lineAt(head).text !== "" || now.field(field, false) || suggestOpen()) return;
          if (mathContext(now.doc.sliceString(0, head)).zone !== "text") return; // not in formulas or code blocks
          if (plugin.isPracticeFile(now.field(editorInfoField, false)?.file)) return; // the level card says what to type there
          const tips = [
            T("空行可以直接写“表格”“待办”“公式”，按 Tab 就变出来", "On an empty line, just type “table”, “todo” or “formula” and press Tab"),
            T("打 # 写标题，打 - 列要点，打 $ 写公式", "Type # for a title, - for points, $ for a formula"),
            T("打 [[ 链到另一篇笔记，打 > 做提示框", "Type [[ to link a note, > for a callout box"),
          ];
          const n = plugin.settings.learned["idle-tip"] ?? 0;
          this.view.dispatch({ effects: setEffect.of({ items: [{ id: "idle-tip", from: head, pos: head, insert: "", replace: false, hint: withKeys(tips[n % tips.length]), math: false }], index: 0 }) });
        }, 1500);
        return;
      }
      if (u.docChanged && st.selection.main.empty && ((mayAsk(this.view, "formula") && this.formulaGuess(head)) || (mayAsk(this.view, "rewrite") && this.rewrite(head)))) return;
      // Phones: soft keyboards often send whole words through the input method, so key events say little;
      // look at the document after a short pause instead
      if (platform.touch && u.docChanged && st.selection.main.empty) {
        this.timer = window.setTimeout(() => {
          this.timer = null;
          const now = this.view.state;
          if (this.view.composing || now.doc !== st.doc || now.field(field, false) || suggestOpen()) return;
          const items = plugin.compute(now);
          const line = now.doc.lineAt(head);
          if (items.length) this.view.dispatch({ effects: setEffect.of({ items, index: 0, key: contextKey(line.text.slice(0, head - line.from)) }) });
        }, 350);
        return;
      }
      if (!u.docChanged || !mayAsk(this.view, "prose")) return;
      if (!u.transactions.some(t => t.isUserEvent("input.type"))) return;
      this.timer = window.setTimeout(() => {
        this.timer = null;
        if (this.view.state.field(field, false) || suggestOpen()) return;
        if (!mayAsk(this.view, "prose")) return; // checked again: AI turned off, or moved into code, while waiting
        void plugin.aiSuggest(this.view, true);
      }, Math.max(500, plugin.settings.aiDelay));
    }
    /**
     * AI guess of the whole formula. Right after $ / $$: ask (unless already cached) and show the answer if
     * nothing moved meanwhile. After "可得" / "公式为：" and a pause: ask early, so the guess is there when $ comes.
     * True when this took over the pause timer.
     */
    formulaGuess(head: number): boolean {
      const st = this.view.state;
      const line = st.doc.lineAt(head);
      const lineBefore = line.text.slice(0, head - line.from);
      const atDollar = lineBefore.endsWith("$");
      if (!atDollar && !LEADS_TO_FORMULA.test(lineBefore)) return false;
      const before = st.doc.sliceString(0, head);
      const ctx = mathContext(before);
      let key: string;
      const rest = line.text.slice(head - line.from);
      if (atDollar && ctx.zone === "math" && head === ctx.start && (!rest.trim() || rest.startsWith("$"))) key = guessContext(before, ctx.start, ctx.mode);
      else if (!atDollar && ctx.zone === "text") key = before.trimEnd().slice(-300);
      else return false;
      // No request when the answer is already here: asked before (cache), or known locally with confidence
      // (a well-known formula named there, one from your notes, an AI answer you took for similar words)
      if (plugin.formulaCache.get(key) !== undefined) { this.saved("cache", key); return false; }
      const sure = plugin.suggestions.sureLocally(key);
      if (sure) { this.saved(sure, key); return false; }
      this.timer = window.setTimeout(() => {
        this.timer = null;
        if (!mayAsk(this.view, "formula")) return; // checked again right before sending
        const doc = this.view.state.doc;
        void plugin.formulaCache.fetch(key).then(g => {
          if (!g || !atDollar) return; // pre-warm: just keep it for when $ is typed
          const now = this.view.state;
          if (now.doc !== doc || now.selection.main.head !== head || !now.selection.main.empty) return;
          if (!now.field(field, false) && !line.text.slice(head - line.from).startsWith("$")) return; // dismissed with Esc
          const items = plugin.compute(now);
          if (items.length) this.view.dispatch({ effects: setEffect.of({ items, index: 0, key: contextKey(lineBefore) }) });
        });
      }, atDollar ? 300 : 800);
      return true;
    }
    /** A request that was not needed, counted once per place (the same text keeps firing while you type on). */
    lastSaved = "";
    saved(why: Saved, key: string) {
      if (this.lastSaved === why + key) return;
      this.lastSaved = why + key;
      plugin.ai.usage.saved(why);
    }
    /** Enter in a list from a template: remove the template's empty items below, so no blank items stay behind. */
    dropLeftoverItems(u: ViewUpdate) {
      if (u.transactions.some(t => t.isUserEvent("input.complete"))) return; // our own template going in
      let newline = false;
      u.changes.iterChanges((_fa, _ta, _fb, _tb, ins) => { const t = ins.toString(); if (t.startsWith("\n") && t.length <= 12) newline = true; });
      const boxes = u.state.field(slotField, false);
      if (!newline || !boxes?.list.length) return;
      const head = u.state.selection.main.head;
      const cut = leftoverItems(u.state.doc.toString(), boxes.list, u.state.doc.lineAt(head).to);
      if (!cut.length) return;
      window.setTimeout(() => {
        if (this.view.state.doc !== u.state.doc) return;
        this.view.dispatch({ changes: cut, effects: slotEffect.of(null), userEvent: "delete" });
      }, 0);
    }
    /**
     * Long, messy plain-text math ("三十除以12，除以16乘以300=200") that the rules leave alone: after a pause, ask AI
     * once to write it as a formula, and show the answer if nothing moved meanwhile. True when this took the timer.
     */
    rewrite(head: number): boolean {
      const st = this.view.state;
      const line = st.doc.lineAt(head);
      const lineBefore = line.text.slice(0, head - line.from);
      const before = st.doc.sliceString(0, head);
      const span = messySpan(before, lineBefore, mathContext(before));
      if (!span) return false;
      if (plugin.formulaCache.get(span.key) !== undefined) { this.saved("cache", span.key); return false; }
      if (plugin.learning.memory.find("rewrite", span.text)) { this.saved("memory", span.key); return false; }
      this.timer = window.setTimeout(() => {
        this.timer = null;
        if (!mayAsk(this.view, "rewrite")) return; // checked again right before sending
        const doc = this.view.state.doc;
        void plugin.formulaCache.fetch(span.key).then(g => {
          const now = this.view.state;
          if (!g || now.doc !== doc || now.selection.main.head !== head || now.field(field, false) || suggestOpen()) return;
          const items = plugin.compute(now);
          if (items.length) this.view.dispatch({ effects: setEffect.of({ items, index: 0, key: contextKey(lineBefore) }) });
        });
      }, 900);
      return true;
    }
    destroy() { if (this.timer !== null) window.clearTimeout(this.timer); }
  }),
  // Input method finished a word (e.g. pinyin → 电机): now look for suggestions, once
  EditorView.domEventHandlers({
    compositionend: (_e, view) => {
      window.setTimeout(() => {
        if (!plugin.settings.enabled || !view.state.selection.main.empty || view.composing) return;
        const items = plugin.compute(view.state);
        const head = view.state.selection.main.head, line = view.state.doc.lineAt(head);
        if (items.length) view.dispatch({ effects: setEffect.of({ items, index: 0, key: contextKey(line.text.slice(0, head - line.from)) }) });
      }, 30); // after CodeMirror applies the final composed text
    },
  })];
}
