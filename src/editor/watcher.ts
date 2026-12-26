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
import { askBoxField } from "./ask-box";
import { lanternSays } from "./lantern";
import { LATE_MS, TIP, showsAtOnce } from "./ghost-field";
import { contextKey } from "../learning/habits";
import { composing, inSmallEditor } from "./guard";
import { talkAnchors } from "./talk-anchors";
import { taskMarks } from "./task-marks";
import { touchLook } from "./touch-look";
import { platform } from "../platform";
import { AutoAi, autoAiAllowed, wantsMath } from "./ai-gate";
import { askedOn } from "../context/request-line";
import type { Saved } from "../ai/usage";
import { aiMay } from "../settings/settings";

/** How far from the top the properties block is looked for. */
const PROPS_SCAN = 20000;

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

/** A question asked from this line, or an answer put in here. */
export function askedHere(state: EditorState, head: number): boolean {
  const line = state.doc.lineAt(head), at = (x: { from: number; to: number }) => x.from <= line.to && x.to >= line.from;
  return !!state.field(taskMarks, false)?.some(at) || !!state.field(talkAnchors, false)?.some(at);
}

type WatchCtx = GhostCtx & AiCtx & Pick<LearningCtx, "learning" | "trackEdit"> & Pick<PracticeCtx, "isPracticeFile">;

/** The single check for automatic AI at the cursor of this state (see services/ai-gate.ts). */
function mayAsk(plugin: WatchCtx, view: EditorView, kind: AutoAi): boolean {
  const st = view.state, head = st.selection.main.head;
  // The cheap questions first: with AI off or not allowed here, nothing of the note is read (long notes, user 12-19)
  if (!st.selection.main.empty || !aiMay(plugin.settings, kind === "prose" ? "prose" : "formula", plugin.ai.usage.autoToday()) || plugin.aiOffAt?.(st)) return false;
  // (only the start of the note matters for "inside the properties block")
  return autoAiAllowed(plugin.settings, kind, st.doc.sliceString(0, Math.min(head, PROPS_SCAN)), plugin.settings.aiBackend !== "off", plugin.ai.usage.autoToday(), contextAt(st.doc, head));
}

/** Asks AI by itself after a pause, only when the rules have nothing to say. */
class Watch {
  timer: number | null = null;
  constructor(readonly view: EditorView, private plugin: WatchCtx, private field: StateField<Ghost | null>) {}
  update(u: ViewUpdate) {
    const { plugin, field } = this;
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
    // Resting on an empty line: a light tip about what can be typed here (until you took something that way, or saw it enough)
    const st = this.view.state;
    const head = st.selection.main.head;
    if ((u.docChanged || u.selectionSet) && st.selection.main.empty && st.doc.lineAt(head).text === "" && plugin.settings.showHints && !plugin.settings.learned["accepted-any"]) {
      this.idleTip(head);
      return;
    }
    if (u.docChanged && st.selection.main.empty && ((mayAsk(plugin, this.view, "formula") && this.formulaGuess(head)) || (mayAsk(plugin, this.view, "rewrite") && this.rewrite(head)))) return;
    if (platform.touch) return; // phones: editor/touch-look.ts looks after a pause
    if (!u.docChanged || !st.selection.main.empty) return;
    // A ";;" request is sent only by Tab (user, 0.5.0): a pause may be you still thinking, never a send
    if (askedOn(st.doc.sliceString(st.doc.lineAt(head).from, head), plugin.settings.askTrigger)) return;
    if (!u.transactions.some(t => t.isUserEvent("input.type"))) return;
    // Nothing local to say: in "smart" any pause may ask; in "balanced" only words that ask for math, after a longer one
    const lineBefore = st.doc.sliceString(st.doc.lineAt(head).from, head);
    const gate = mayAsk(plugin, this.view, "prose") ? "prose" : mayAsk(plugin, this.view, "formula") && wantsMath(lineBefore) ? "formula" : null;
    if (!gate) return;
    this.timer = window.setTimeout(() => {
      this.timer = null;
      if (this.view.state.field(field, false) || suggestOpen()) return;
      if (!mayAsk(plugin, this.view, gate)) return; // checked again: AI turned off, or moved into code, while waiting
      void plugin.aiSuggest(this.view, true, gate);
    }, gate === "prose" ? Math.max(500, plugin.settings.aiDelay) : Math.max(1500, plugin.settings.aiDelay * 1.5));
  }
  /** The light tip on an empty line, after resting there for a moment. */
  idleTip(head: number) {
    const { plugin, field } = this;
    this.timer = window.setTimeout(() => {
      this.timer = null;
      const now = this.view.state;
      if (now.selection.main.head !== head || now.doc.lineAt(head).text !== "" || now.field(field, false) || suggestOpen()) return;
      if (contextAt(now.doc, head).zone !== "text" || inSmallEditor(this.view)) return; // not in formulas, code blocks or an empty table cell
      if (now.field(askBoxField, false) || askedHere(now, head)) return; // a question stands here: its lantern or box says how it is
      if (lanternSays(now)) return; // one tip at a time: the lantern's first-time line, until it was used once
      if (plugin.isPracticeFile(now.field(editorInfoField, false)?.file)) return; // the level card says what to type there
      const tips = [
        platform.touch ? T("空行可以直接写“表格”“待办”“公式”，点 ✓ 就变出来", "On an empty line, just type “table”, “todo” or “formula” and tap ✓")
          : T("空行可以直接写“表格”“待办”“公式”，按 Tab 就变出来", "On an empty line, just type “table”, “todo” or “formula” and press Tab"),
        T("打 # 写标题，打 - 列要点，打 $ 写公式", "Type # for a title, - for points, $ for a formula"),
        T("打 [[ 链到另一篇笔记，打 > 做提示框", "Type [[ to link a note, > for a callout box"),
      ];
      const n = plugin.settings.learned["idle-tip"] ?? 0;
      this.view.dispatch({ effects: setEffect.of({ items: [{ id: TIP, from: head, pos: head, insert: "", replace: false, hint: withKeys(tips[n % tips.length]), math: false }], index: 0 }) });
    }, 1500);
  }
  late: number | null = null;
  /** After a short pause in typing: the suggestions for where the cursor is now, if nothing else showed meanwhile. */
  showLater() {
    const { plugin, field } = this;
    const doc = this.view.state.doc, head = this.view.state.selection.main.head;
    this.late = window.setTimeout(() => {
      this.late = null;
      const now = this.view.state;
      if (this.dead || composing(this.view) || now.doc !== doc || now.selection.main.head !== head || now.field(field, false) || suggestOpen()) return;
      const items = plugin.compute(now);
      const line = now.doc.lineAt(head);
      if (items.length) this.view.dispatch({ effects: setEffect.of({ items, index: 0, key: contextKey(line.text.slice(0, head - line.from)) }) });
    }, LATE_MS);
  }
  /**
   * AI guess of the whole formula. Right after $ / $$: ask (unless already cached) and show the answer if
   * nothing moved meanwhile. After "可得" / "公式为：" and a pause: ask early, so the guess is there when $ comes.
   * True when this took over the pause timer.
   */
  formulaGuess(head: number): boolean {
    const { plugin, field } = this;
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
      if (!mayAsk(plugin, this.view, "formula")) return; // checked again right before sending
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
    this.plugin.ai.usage.saved(why);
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
    const { plugin, field } = this;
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
      if (!mayAsk(plugin, this.view, "rewrite")) return; // checked again right before sending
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
}

export function makeWatcher(plugin: WatchCtx, field: StateField<Ghost | null>) {
  return [ViewPlugin.define(view => new Watch(view, plugin, field)), ...(platform.touch ? [touchLook(plugin, field)] : []),
  // Input method finished a word (e.g. pinyin → 笔记): now look for suggestions, once
  EditorView.domEventHandlers({
    compositionend: (_e, view) => {
      window.setTimeout(() => {
        if (!plugin.settings.enabled || !view.state.selection.main.empty || composing(view)) return;
        const items = plugin.compute(view.state);
        const head = view.state.selection.main.head, line = view.state.doc.lineAt(head), doc = view.state.doc;
        const show = () => { if (items.length) view.dispatch({ effects: setEffect.of({ items, index: 0, key: contextKey(line.text.slice(0, head - line.from)) }) }); };
        if (showsAtOnce(items)) return show();
        // Not sure enough ("表格" may be the start of "表格里的数据不对"): only if you stop there for a moment
        window.setTimeout(() => { if (!composing(view) && view.state.doc === doc && view.state.selection.main.head === head && !view.state.field(field, false)) show(); }, LATE_MS);
      }, 30); // after CodeMirror applies the final composed text
    },
  })];
}
