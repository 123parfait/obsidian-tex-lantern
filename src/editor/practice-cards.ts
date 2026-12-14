// The practice levels inside the practice note: the current level's heading is shown as the level card (goal, tip,
// feedback, buttons), passed levels as one green line, and after the last level a graduation card. On an empty
// line under the current level the answer shows as gray text ("type it, or just take it").
// The practice service (services/practice-service.ts) owns the progress and the checks; this only draws.
import { EditorSelection, EditorState, StateEffect, StateField, Transaction, TransactionSpec } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate, WidgetType } from "@codemirror/view";
import { editorInfoField } from "obsidian";
import type { TFile } from "obsidian";
import type { Suggestion } from "../core";
import type { Check, Level } from "../features/practice";
import { levelHeadings } from "../features/practice";
import { KEYS, LANG, T, withKeys } from "../i18n";
import { Ghost, setEffect } from "./state";

export type CardAction = "back" | "skip" | "later" | "ai" | "again" | "finish";
export interface CardState {
  levels: Level[];
  level: number;        // 1..N = that level, N+1 = all done
  done: string[];
  feedback: Check;
  passing: boolean;     // just got it right: the card turns green for a moment
  aiReady: boolean;
}
export interface CardHost {
  isPracticeFile(f: TFile | null | undefined): boolean;
  card(): CardState;
  act(a: CardAction): void;
}

const refresh = StateEffect.define<null>();
const views = new Set<EditorView>();
/** Redraw the cards in every open editor (the progress changed). */
export function refreshCards() { for (const v of views) v.dispatch({ effects: refresh.of(null) }); }

class Card extends WidgetType {
  constructor(readonly key: string, readonly build: (el: HTMLElement) => void, readonly cls: string) { super(); }
  eq(o: Card) { return o.key === this.key; }
  toDOM() { const el = createDiv({ cls: this.cls }); this.build(el); return el; }
  ignoreEvent() { return true; } // clicks on the buttons are ours, not the editor's
}

function button(row: HTMLElement, text: string, run: () => void, cta = false) {
  const b = row.createEl("button", { text, cls: cta ? "mod-cta" : "" });
  b.addEventListener("mousedown", e => e.preventDefault()); // keep the cursor where it is
  b.addEventListener("click", e => { e.preventDefault(); run(); });
  return b;
}

const zh = () => LANG === "zh";
const tx = (t: { zh: string; en: string }) => (zh() ? t.zh : t.en);

function levelCard(c: CardState, i: number, act: CardHost["act"]): Card {
  const L = c.levels[i], fb = c.passing ? { ok: true as const } : c.feedback;
  const key = ["card", i, LANG, fb ? (fb.ok ? "ok" : fb.fix) : "", c.aiReady, KEYS.ai].join("|");
  return new Card(key, el => {
    if (fb?.ok) el.addClass("is-passed");
    const stage = L.stage === "basic" ? T("基础", "Basics") : T("进阶", "Advanced");
    el.createDiv({ cls: "tl-card-kicker", text: T(`第 ${i + 1} 关 / 共 ${c.levels.length} 关 · `, `Level ${i + 1} of ${c.levels.length} · `) + stage + (L.optional ? T("（可选）", " (optional)") : "") });
    if (L.stage === "advanced" && c.levels[i - 1]?.stage === "basic")
      el.createDiv({ cls: "tl-card-note", text: T("🎉 基础关全部完成！后面是进阶关，不想玩可以点「以后再练」。", "🎉 Basics done! These are the advanced levels; press “Later” to stop here.") });
    el.createDiv({ cls: "tl-card-goal", text: "🎯 " + tx(L.goal) });
    el.createDiv({ cls: "tl-card-tip", text: withKeys(tx(L.tip).replace("AI 快捷键", KEYS.ai).replace("the AI hotkey", KEYS.ai)) });
    if (fb?.ok) el.createDiv({ cls: "tl-card-ok", text: T("✓ 做对了！", "✓ Well done!") });
    else if (fb) el.createDiv({ cls: "tl-card-fix", text: "💡 " + fb.fix });
    const row = el.createDiv({ cls: "tl-card-actions" });
    if (L.id === "ai" && !c.aiReady) button(row, T("打开 AI 引导", "Open AI setup"), () => act("ai"));
    const back = button(row, T("上一关", "Back"), () => act("back"));
    if (i === 0) back.disabled = true;
    button(row, T("跳过", "Skip"), () => act("skip"));
    button(row, T("以后再练", "Later"), () => act("later"));
  }, "tl-card");
}

function doneLine(c: CardState, i: number): Card {
  const L = c.levels[i], ok = c.done.includes(L.id);
  return new Card(["done", i, LANG, ok].join("|"), el => {
    el.setText(ok ? T(`✓ 第 ${i + 1} 关完成：${L.skill.zh}`, `✓ Level ${i + 1} done: ${L.skill.en}`) : T(`第 ${i + 1} 关跳过了：${L.skill.zh}`, `Level ${i + 1} skipped: ${L.skill.en}`));
  }, "tl-card-done" + (ok ? "" : " is-skipped"));
}

function graduation(c: CardState, act: CardHost["act"]): Card {
  return new Card(["grad", LANG, c.done.join(",")].join("|"), el => {
    el.addClass("is-passed");
    el.createDiv({ cls: "tl-card-kicker", text: T("通关！", "All levels done!") });
    el.createDiv({ cls: "tl-card-goal", text: T("🎓 你已经会用 Markdown 了", "🎓 You can use Markdown now") });
    const ul = el.createEl("ul", { cls: "tl-skills" });
    for (const L of c.levels) { const ok = c.done.includes(L.id); ul.createEl("li", { text: (ok ? "✓ " : "○ ") + tx(L.skill), cls: ok ? "is-done" : "" }); }
    el.createDiv({ cls: "tl-card-tip", text: T("以后在任何笔记里都会这样提示，用熟了的提示会慢慢变少。想再练：在命令面板搜「闯关」。", "It helps like this in every note, and hints you have mastered fade away. To practice again, search “levels” in the command palette.") });
    const row = el.createDiv({ cls: "tl-card-actions" });
    button(row, T("再来一遍", "Play again"), () => act("again"));
    button(row, T("完成", "Done"), () => act("finish"), true);
  }, "tl-card");
}

/** The cards for a state (exported for the tests). */
export function cards(state: EditorState, host: CardHost): DecorationSet {
  if (!host.isPracticeFile(state.field(editorInfoField, false)?.file)) return Decoration.none;
  const c = host.card(), cur = c.level - 1, doc = state.doc;
  const out = [];
  for (const h of levelHeadings(doc.toString())) {
    if (h.level >= c.levels.length || h.level > cur) continue; // levels you have not reached: left as they are
    const line = doc.line(h.line + 1);
    const w = h.level === cur ? levelCard(c, h.level, a => host.act(a)) : doneLine(c, h.level);
    out.push(Decoration.replace({ widget: w, block: true }).range(line.from, line.to));
  }
  if (cur >= c.levels.length) out.push(Decoration.widget({ widget: graduation(c, a => host.act(a)), block: true, side: 1 }).range(doc.length));
  return Decoration.set(out, true);
}

/** The gray answer on an empty line under the current level, while nothing is written there yet. */
export function targetAt(state: EditorState, host: CardHost): Suggestion | null {
  if (!host.isPracticeFile(state.field(editorInfoField, false)?.file)) return null;
  const c = host.card(), cur = c.level - 1, sel = state.selection.main;
  if (cur < 0 || cur >= c.levels.length || c.passing || !sel.empty) return null;
  const doc = state.doc, at = doc.lineAt(sel.head);
  if (at.text.trim()) return null;
  const heads = levelHeadings(doc.toString());
  const h = heads.find(x => x.level === cur);
  if (!h) return null;
  const next = heads.find(x => x.line > h.line);
  const first = h.line + 2, last = next ? next.line : doc.lines; // 1-based lines of the area
  if (at.number < first || at.number > last) return null;
  for (let n = first; n <= last; n++) if (doc.line(n).text.trim()) return null; // something written already
  return { id: "practice-target", from: sel.head, pos: sel.head, insert: tx(c.levels[cur].target), replace: false, hint: T("照着灰字打，或者直接用它", "Type the gray text, or just take it"), math: false };
}

/** The heading lines drawn as cards (current and passed levels): typed into by accident, their text would vanish. */
function cardLines(state: EditorState, host: CardHost): { from: number; to: number }[] {
  if (!host.isPracticeFile(state.field(editorInfoField, false)?.file)) return [];
  const c = host.card();
  return levelHeadings(state.doc.toString()).filter(h => h.level < c.levels.length && h.level < c.level)
    .map(h => { const l = state.doc.line(h.line + 1); return { from: l.from, to: l.to }; });
}

/**
 * Keeps the card headings safe: typing, Backspace or Delete with the cursor next to a card does not touch its
 * hidden heading line, and the cursor steps over the card instead of stopping on that line. An edit of a
 * selection is left alone (selecting the whole note and deleting it still works).
 */
export function guardCards(tr: Transaction, host: CardHost): Transaction | TransactionSpec {
  const typed = ["input.type", "input.paste", "input.drop", "delete", "move"].some(e => tr.isUserEvent(e));
  if (!typed && !tr.isUserEvent("select")) return tr;
  const start = tr.startState;
  if (tr.docChanged && !start.selection.main.empty) return tr;
  const lines = cardLines(start, host);
  if (!lines.length) return tr;
  if (tr.docChanged) {
    let hit = false;
    tr.changes.iterChangedRanges((from, to) => { if (lines.some(r => from <= r.to && to >= r.from)) hit = true; });
    return hit ? { selection: start.selection } : tr; // nothing changes; the cursor stays
  }
  const sel = tr.newSelection.main;
  const r = sel.empty ? lines.find(x => sel.head >= x.from && sel.head <= x.to) : undefined;
  if (!r) return tr;
  const up = sel.head < start.selection.main.head;
  const len = tr.newDoc.length;
  const to = up ? (r.from > 0 ? r.from - 1 : Math.min(len, r.to + 1)) : (r.to < len ? r.to + 1 : Math.max(0, r.from - 1));
  return { selection: EditorSelection.cursor(to), scrollIntoView: tr.scrollIntoView };
}

export function makePracticeCards(host: CardHost, ghost: StateField<Ghost | null>, on: () => boolean) {
  const field = StateField.define<DecorationSet>({
    create: s => cards(s, host),
    update: (set, tr) => tr.docChanged || tr.effects.some(e => e.is(refresh)) ? cards(tr.state, host) : set,
    provide: f => EditorView.decorations.from(f),
  });
  return [field, EditorView.atomicRanges.of(v => v.state.field(field)), EditorState.transactionFilter.of(tr => guardCards(tr, host)), ViewPlugin.fromClass(class {
    timer: number | null = null;
    constructor(readonly view: EditorView) {
      views.add(view);
      // The note's name may come a moment after the editor: draw again once it is there
      window.setTimeout(() => { if (views.has(view) && host.isPracticeFile(view.state.field(editorInfoField, false)?.file)) view.dispatch({ effects: refresh.of(null) }); }, 0);
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.transactions.some(t => t.effects.some(e => e.is(refresh)))) this.offer();
    }
    offer() {
      if (this.timer !== null) window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        this.timer = null;
        const st = this.view.state, t = on() ? targetAt(st, host) : null;
        if (t && !st.field(ghost, false)) this.view.dispatch({ effects: setEffect.of({ items: [t], index: 0 }) });
      }, 120);
    }
    destroy() { views.delete(this.view); if (this.timer !== null) window.clearTimeout(this.timer); }
  })];
}
