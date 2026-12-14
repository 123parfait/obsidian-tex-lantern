// Watches typing pauses: a light tip on an empty line, and (if turned on) asking AI by itself.
import { type EditorState, StateField } from "@codemirror/state";
import { EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { editorInfoField } from "obsidian";
import type { AiCtx, GhostCtx, LearningCtx, PracticeCtx } from "../plugin-context";
import { contextAt } from "../core";
import { LEADS_TO_FORMULA, guessContext, messySpan } from "../features/formula-guess";
import { T, withKeys } from "../i18n";
import { Ghost, clearEffect, setEffect, slotEffect, slotField, suggestOpen } from "./state";
import { leftoverItems } from "./slots";
import { LATE_MS, showsAtOnce } from "./ghost-field";
import { contextKey } from "../learning/habits";
import { platform } from "../platform";
import { AutoAi, autoAiAllowed, wantsMath } from "../services/ai-gate";
import { askedOn } from "../services/ask";
import type { Saved } from "../ai/usage";

/**
 * Is a ";;" request being written here? The trigger at the start of the line or after a space / Chinese text, in
 * running text or a formula; never in code (for (;;) {…} is not a request), so no AI program starts for it.
 */
export function asksHere(state: EditorState, trigger: string): boolean {
  const head = state.selection.main.head, line = state.doc.lineAt(head);
  const before = line.text.slice(0, head - line.from);
  const t = (trigger || ";;").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!new RegExp(`(?:^|[\\s\u4e00-\u9fff，。：；、])(?:${t};?|；；；?)[^;；]*$`).test(before)) return false;
  const zone = contextAt(state.doc, head).zone;
  return zone === "text" || zone === "math";
}

/** Pause on a ";;" line before AI is asked by itself (Tab asks at once). */
export const ASK_PAUSE = 2000;

export function makeWatcher(plugin: GhostCtx & AiCtx & Pick<LearningCtx, "learning" | "trackEdit"> & Pick<PracticeCtx, "isPracticeFile">, field: StateField<Ghost | null>) {
  /** The single check for automatic AI at the cursor of this state (see services/ai-gate.ts). */
  const mayAsk = (view: EditorView, kind: AutoAi) => {
    const st = view.state, head = st.selection.main.head;
    return st.selection.main.empty && autoAiAllowed(plugin.settings, kind, st.doc.sliceString(0, head), platform.ai, plugin.ai.usage.autoToday(), contextAt(st.doc, head));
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
      // Only typing, moving or Esc (gray text cleared) cancels a pause timer: gray text appearing (e.g. after the input
      // method finished a word) is not a new keystroke, so a request waiting for the pause still goes out
      if (!u.docChanged && !u.selectionSet && !u.transactions.some(t => t.effects.some(e => e.is(clearEffect)))) return;
      if (this.timer !== null) { window.clearTimeout(this.timer); this.timer = null; }
      if (this.late !== null) { window.clearTimeout(this.late); this.late = null; }
      if (!plugin.settings.enabled) return;
      // Typed on and the gray text was held back as not sure enough (ghost-field.ts): show it after a short pause
      if (!platform.touch && u.transactions.some(t => t.isUserEvent("input.type")) && !this.view.state.field(field, false)) this.showLater();
      // ";;" typed: have AI ready while you write the request (starting it sends nothing; at most every 30 s)
      if (u.docChanged && asksHere(u.state, plugin.settings.askTrigger)) plugin.aiWarm();
      // Resting on an empty line: a light tip about what can be typed here (fades once seen enough)
      const st = this.view.state;
      const head = st.selection.main.head;
      if ((u.docChanged || u.selectionSet) && st.selection.main.empty && st.doc.lineAt(head).text === "" && plugin.settings.showHints) {
        this.timer = window.setTimeout(() => {
          this.timer = null;
          const now = this.view.state;
          if (now.selection.main.head !== head || now.doc.lineAt(head).text !== "" || now.field(field, false) || suggestOpen()) return;
          if (contextAt(now.doc, head).zone !== "text") return; // not in formulas or code blocks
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
      if (!u.docChanged || !st.selection.main.empty) return;
      if (this.askAfterPause(head)) return;
      if (!u.transactions.some(t => t.isUserEvent("input.type"))) return;
      // Nothing local to say: in "smart" any pause may ask; in "balanced" only words that ask for math, after a longer one
      const lineBefore = st.doc.sliceString(st.doc.lineAt(head).from, head);
      const gate = mayAsk(this.view, "prose") ? "prose" : mayAsk(this.view, "formula") && wantsMath(lineBefore) ? "formula" : null;
      if (!gate) return;
      this.timer = window.setTimeout(() => {
        this.timer = null;
        if (this.view.state.field(field, false) || suggestOpen()) return;
        if (!mayAsk(this.view, gate)) return; // checked again: AI turned off, or moved into code, while waiting
        void plugin.aiSuggest(this.view, true, gate);
      }, gate === "prose" ? Math.max(500, plugin.settings.aiDelay) : Math.max(1500, plugin.settings.aiDelay * 1.5));
    }
    late: number | null = null;
    /** After a short pause in typing: the suggestions for where the cursor is now, if nothing else showed meanwhile. */
    showLater() {
      const doc = this.view.state.doc, head = this.view.state.selection.main.head;
      this.late = window.setTimeout(() => {
        this.late = null;
        const now = this.view.state;
        if (this.dead || this.view.composing || now.doc !== doc || now.selection.main.head !== head || now.field(field, false) || suggestOpen()) return;
        const items = plugin.compute(now);
        const line = now.doc.lineAt(head);
        if (items.length) this.view.dispatch({ effects: setEffect.of({ items, index: 0, key: contextKey(line.text.slice(0, head - line.from)) }) });
      }, LATE_MS);
    }
    /** The last ";;" request sent by itself (the same words are not sent again on every pause). */
    lastAsked = "";
    /**
     * A ";;" line that nothing local can answer (its gray text says "Tab lets AI write it"): after a pause, ask AI
     * without waiting for Tab — you wrote ";;" to ask. Once per request text. True when this took the timer.
     */
    askAfterPause(head: number): boolean {
      const st = this.view.state, line = st.doc.lineAt(head);
      const asked = askedOn(line.text.slice(0, head - line.from), plugin.settings.askTrigger);
      if (!asked || asked.request.length < 2) return false;
      this.timer = window.setTimeout(() => {
        this.timer = null;
        const now = this.view.state;
        if (this.dead || now.doc !== st.doc || now.selection.main.head !== head || this.view.composing) return;
        if (now.field(field, false)?.items[0]?.id !== "ask" || this.lastAsked === asked.request) return; // answered locally, dismissed, or sent
        this.lastAsked = asked.request;
        void plugin.aiAsk(this.view, line.from + asked.start, asked.request, true);
      }, ASK_PAUSE);
      return true;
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
      const ctx = contextAt(st.doc, head);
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
          if (!g || !atDollar || this.dead) return; // pre-warm: just keep it for when $ is typed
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
      const span = messySpan(before, lineBefore, contextAt(st.doc, head));
      if (!span) return false;
      if (plugin.formulaCache.get(span.key) !== undefined) { this.saved("cache", span.key); return false; }
      if (plugin.learning.memory.find("rewrite", span.text)) { this.saved("memory", span.key); return false; }
      this.timer = window.setTimeout(() => {
        this.timer = null;
        if (!mayAsk(this.view, "rewrite")) return; // checked again right before sending
        const doc = this.view.state.doc;
        void plugin.formulaCache.fetch(span.key).then(g => {
          const now = this.view.state;
          if (!g || this.dead || now.doc !== doc || now.selection.main.head !== head || now.field(field, false) || suggestOpen()) return;
          const items = plugin.compute(now);
          if (items.length) this.view.dispatch({ effects: setEffect.of({ items, index: 0, key: contextKey(lineBefore) }) });
        });
      }, 900);
      return true;
    }
    /** The editor closed (or the plugin turned off): an AI answer arriving later is not shown. */
    dead = false;
    destroy() { this.dead = true; if (this.timer !== null) window.clearTimeout(this.timer); if (this.late !== null) window.clearTimeout(this.late); }
  }),
  // Input method finished a word (e.g. pinyin → 电机): now look for suggestions, once
  EditorView.domEventHandlers({
    compositionend: (_e, view) => {
      window.setTimeout(() => {
        if (!plugin.settings.enabled || !view.state.selection.main.empty || view.composing) return;
        const items = plugin.compute(view.state);
        const head = view.state.selection.main.head, line = view.state.doc.lineAt(head), doc = view.state.doc;
        const show = () => { if (items.length) view.dispatch({ effects: setEffect.of({ items, index: 0, key: contextKey(line.text.slice(0, head - line.from)) }) }); };
        if (showsAtOnce(items)) return show();
        // Not sure enough ("表格" may be the start of "表格里的数据不对"): only if you stop there for a moment
        window.setTimeout(() => { if (!view.composing && view.state.doc === doc && view.state.selection.main.head === head && !view.state.field(field, false)) show(); }, LATE_MS);
      }, 30); // after CodeMirror applies the final composed text
    },
  })];
}
