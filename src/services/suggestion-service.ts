// From the text around the cursor to the gray text shown: rules of every feature, words for structures, whole-formula
// guesses, what was learned from your notes, AI answers already in the cache, habit ranking, your notation, and
// finally what is shown for each (hint language, keys, faded hints). No Obsidian here, so tests can run the whole
// path (tests/suggestion-service.test.ts); the editor supplies the text and draws the result.
import type { EditorState } from "@codemirror/state";
import { MathCtx, Suggestion, bySure, byFit, enHint, mathContext, spaceTable, suggest } from "../core";
import { LEADS_TO_FORMULA, formulaByName, formulaGuesses, formulasNamedIn, guessContext, messySpan, rewriteSuggestion } from "../features/formula-guess";
import { intentRules } from "../features/intents";
import { askItems, askedOn, bareItems, bareOn, lineFormulaItems, lineSpokenItems, placeOf, tooLongItems, tooLongOn } from "./ask";
import type { Learner } from "../learning/learner";
import { Habits, contextKey } from "../learning/habits";
import { ownFor, ownItems } from "../learning/own-words";
import { applyStyle } from "../learning/style";
import { AiMemory, Remembered, intentOf } from "../learning/ai-memory";
import { QUICK_BEFORE } from "../context/prompts";
import { textBefore } from "../context/request";
import { kindOf, level, noteSeen, quietRule, sureNow } from "../learning/mastery";
import { LANG, T, withKeys } from "../i18n";
import { type TextAt, textAt } from "./text-at";
import type { CoachSettings } from "../settings/settings";

/** What is actually shown for a suggestion once settings are considered. */
export interface Shown { insert: string; hint: string; hintOnly: boolean }

type Guess = { tex: string; name: string } | null;

/** What the service needs from the app (all read fresh on every call). */
export interface SuggestionDeps {
  settings(): CoachSettings;
  learner(): Learner;
  habits(): Habits;
  /** AI may guess formulas by itself (setting on, user agreed, AI ready). */
  aiFormulaOn(): boolean;
  /** AI may be asked with Tab after ";;" (desktop, user agreed, mode allows the AI key). */
  aiAskOn?(): boolean;
  /** A cached AI formula for this key (undefined = not asked yet). */
  aiGuess(key: string): Guess | undefined;
  /** Rendered previews for the items (the editor does this; tests leave it out). */
  preview?(state: EditorState, items: Suggestion[], ctx: MathCtx): void;
  /** A hint-only suggestion was counted as seen: save a moment later. */
  seen(): void;
  /** AI answers taken before (kept in the habits). */
  memory(): AiMemory;
  /**
   * Requests typed in the note itself (";;…" + Tab, before 0.5.3). The plugin says no: a request is written in the
   * request box only (editor/ask-box.ts), and a ";;" line in a note is plain text. Left out = yes (older tests).
   */
  lineRequests?(): boolean;
}

/** Where a formula for these words can come from without asking AI (empty lists = nowhere). */
/** The part of the note a ";;" typed after `before` takes along (context/request.ts); off = where `before` starts in the note. */
const goesWith = (before: string, off: number) => (off ? before.slice(-QUICK_BEFORE) : textBefore({ length: before.length, sliceString: (a, b) => before.slice(a, b) }, before.length, QUICK_BEFORE));

export interface LocalFormula { own: { name: string; tex: string }[]; named: { name: string; tex: string }[]; learned: { tex: string }[]; kept: Remembered | null }

export class SuggestionService {
  private lastSeen = "";
  constructor(private d: SuggestionDeps) {}

  /** Gray text for the cursor of an editor state, best first, with previews. */
  compute(state: EditorState, scene = ""): Suggestion[] {
    const { items, ctx, fm } = this.run(textAt(state, scene));
    if (this.d.settings().showPreview && !fm) this.d.preview?.(state, items, ctx);
    return items;
  }

  /**
   * Run the whole pipeline once on a few typical lines, so the word lists, the formula list and the math reader are
   * built before your first keystroke instead of during it. Changes nothing (no habits, no counts).
   */
  warmUp() {
    for (const t of ["表格", "做个表格", "x的平方加一", "$x的平方除以2", "由勾股定理可得 $", ";;三阶矩阵", "**粗体", "- [ ] 待办", "a squared plus b squared"])
      this.candidates({ textBefore: t, lineBefore: t, lineAfter: "", nextLine: null, pos: t.length, scene: "" });
  }

  /** The same from plain text (no previews). */
  candidates(t: TextAt): Suggestion[] { return this.run(t).items; }

  private run(t: TextAt): { items: Suggestion[]; ctx: MathCtx; fm: boolean } {
    const r = this.find(t);
    // A table put on a line right under other text (or above it) gets the empty line Markdown needs between them
    const lineStart = t.pos - t.lineBefore.length, off = t.offset ?? 0;
    const before = t.textBefore.slice(0, lineStart - off);
    const prevLine = lineStart > 0 ? before.slice(before.lastIndexOf("\n", before.length - 2) + 1, -1) : null;
    for (const s of r.items) {
      if (!s.insert || s.math || t.textBefore.slice(lineStart - off, s.from - off).trim() || t.lineAfter.trim()) continue;
      const spaced = spaceTable(s.insert, prevLine, t.nextLine);
      if (spaced !== s.insert) Object.assign(s, { insert: spaced });
    }
    return r;
  }

  private find(t: TextAt): { items: Suggestion[]; ctx: MathCtx; fm: boolean } {
    const { textBefore, lineBefore, lineAfter, nextLine, pos } = t, off = t.offset ?? 0;
    const fm = off ? null : this.properties(textBefore, lineBefore, pos); // far below the top: never in the properties
    const ctx = t.ctx ?? mathContext(textBefore); // one scan of the text before the cursor per keystroke; reused below
    // ";;request": the editor as an input box (services/ask.ts) — nothing else on this line
    const lines = this.d.lineRequests?.() ?? true;
    const asked = lines && !fm && (ctx.zone === "text" || ctx.zone === "math") ? askedOn(lineBefore, this.d.settings().askTrigger) : null;
    if (asked) return { items: askItems(asked, pos - lineBefore.length + asked.start, pos, { words: this.d.settings().habits.words, memory: this.d.memory(), aiOn: this.d.aiAskOn?.() ?? false, ownLine: !lineBefore.slice(0, asked.start).trim() && !lineAfter.trim(), inMath: ctx.zone === "math", goesWith: () => goesWith(textBefore.slice(0, textBefore.length - lineBefore.length + asked.start), off) }), ctx, fm: false };
    // ";;" alone (nothing asked yet): one line says what it can do right here
    const bare = lines && !fm && (ctx.zone === "text" || ctx.zone === "math") ? bareOn(lineBefore, this.d.settings().askTrigger) : null;
    const long = lines && !asked && !bare && !fm && (ctx.zone === "text" || ctx.zone === "math") ? tooLongOn(lineBefore, this.d.settings().askTrigger) : null;
    if (long) return { items: tooLongItems(long, pos, pos), ctx, fm: false };
    if (bare) return { items: bareItems(bare.deep, placeOf(textBefore, lineBefore, bare.start, ctx.zone === "math"), pos - lineBefore.length + bare.start, pos, this.d.aiAskOn?.() ?? false), ctx, fm: false };
    // Code blocks, `inline code`, the ``` line: only what suggest() allows there, nothing learned or guessed
    if (!fm && ctx.zone !== "text" && ctx.zone !== "math") return { items: suggest(textBefore, lineBefore, lineAfter, nextLine, ctx, off), ctx, fm: false };
    const s = this.d.settings(), habits = this.d.habits();
    let raw = fm ?? this.withLearned(suggest(textBefore, lineBefore, lineAfter, nextLine, ctx, off), ctx, textBefore, lineBefore, lineAfter, pos, off);
    // Your own words: a shortcut you taught ("sxgl"), or your formula right after the words you write it after
    if (!fm) raw = [...ownItems({ lineBefore, lineAfter, pos, zone: ctx.zone === "math" ? "math" : "text", inFormula: ctx.mode !== "none",
      mine: habits.d.mine, short: habits.d.short, byName: n => formulaByName(n)?.tex ?? null }), ...raw];
    // No symbol typed yet: a short line that names a structure ("表格", "todo") → that structure
    // A line that is only a formula's name: that formula (your own formula for those words comes first)
    if (!fm && ctx.mode === "none" && !raw.some(x => x.id.startsWith("own"))) raw = [...lineFormulaItems(lineBefore, lineAfter, pos), ...raw];
    if (!fm && ctx.mode === "none")
      raw = [...intentRules(lineBefore, lineAfter, pos, this.d.settings().habits.words, textBefore.length === lineBefore.length), ...raw];
    // A line that is only math in words: that formula, when nothing else is offered
    if (!fm && ctx.mode === "none" && !raw.some(x => x.insert)) raw = [...lineSpokenItems(lineBefore, lineAfter, pos), ...raw];
    // Just opened $ / $$ with nothing inside: guess the whole formula (named formula, your notes, AI)
    const guesses = !fm && ctx.mode !== "none" && pos === ctx.start && (!lineAfter.trim() || lineAfter.startsWith("$")) ? this.guessWhole(guessContext(textBefore, ctx.start, ctx.mode, off), lineAfter, pos, ctx) : [];
    // Long, messy plain-text math the rules leave alone: the same math you took before (free), else AI's formula
    // for it once asked (see the watcher)
    const span = fm ? null : messySpan(textBefore, lineBefore, ctx, off);
    if (span) {
      const kept = this.d.memory().find("rewrite", span.text);
      const g = !kept && this.d.aiFormulaOn() ? this.d.aiGuess(span.key) : undefined;
      if (kept) raw = [{ ...rewriteSuggestion(span, kept.tex, pos, ctx.mode, lineAfter, true), learnAs: { kind: "rewrite", intent: kept.intent, tex: kept.tex, name: "" } }, ...raw];
      else if (g) raw = [{ ...rewriteSuggestion(span, g.tex, pos, ctx.mode, lineAfter), learnAs: { kind: "rewrite", intent: span.text, tex: g.tex, name: "" } }, ...raw];
    }
    const rank = (l: Suggestion[]) => habits.rank(l, contextKey(lineBefore), s.learned, s.learnFromVault ? this.d.learner().cmds : undefined, t.scene);
    // Seen again and again, almost never taken: stay quiet (learning/mastery.ts)
    // All candidates in one list, best first: how sure each one is (core/confidence.ts), moved by how often you take
    // that kind (mastery) and by what you chose after this same input / in this folder / next (Habits.boost, ±15);
    // the rest of your habits order the ones still equal. Only a $ so far: "write a formula" comes before a guessed whole formula unless
    // the words before say which one ("由勾股定理可得 $", or the words of an answer you took) or lead to one ("可得 $").
    // Formulas from your notes come once you have typed a little of one (learner.math)
    const leads = guesses.length > 0 && LEADS_TO_FORMULA.test(guessContext(textBefore, ctx.start, ctx.mode, off));
    const all = [...guesses.map(g => leads && (g.id === "ai-formula" || g.id === "learned-guess") ? { ...g, sure: g.id === "ai-formula" ? 85 : 80 } : g), ...raw];
    const key = contextKey(lineBefore);
    const items = byFit(bySure(this.yourWay(rank(all)), x => sureNow(x, s.learned) + habits.boost(x, key, t.scene))).filter(x => !quietRule(s.learned, x.id));
    return { items, ctx, fm: !!fm };
  }

  /** What is shown for a suggestion: hint in the right language with the user's keys, faded once learned. */
  shown(s: Suggestion): Shown {
    const st = this.d.settings();
    const insert = s.insert;
    let hint = (LANG === "en" ? enHint(s) : null) ?? s.hint;
    hint = withKeys(hint);
    const hintOnly = !insert;
    // The ";;" box and "AI is writing…" are not tips: never faded or counted (a faded wait looked like nothing happened)
    if (s.keepHint || s.id === "ai-wait") return { insert, hint, hintOnly };
    const learned = st.fadeAfter > 0 && (st.learned[s.id] ?? 0) >= st.fadeAfter * (hintOnly ? 3 : 1);
    // You type this syntax yourself all the time: the gray text may still help, the explanation is not needed
    const kind = kindOf(s.id, insert);
    if (!st.showHints || learned || (kind && level(st.learned, kind) === 2)) hint = "";
    if (hint || insert) this.countSeen(s, hintOnly && !!hint);
    return { insert, hint, hintOnly };
  }

  /** Count how often a suggestion was on screen (once per place): hint-only ones fade by it, others go quiet if never taken. */
  private countSeen(s: Suggestion, hintOnly: boolean) {
    const key = s.id + "@" + s.pos;
    if (key === this.lastSeen) return;
    this.lastSeen = key;
    const learned = this.d.settings().learned;
    if (hintOnly) learned[s.id] = (learned[s.id] ?? 0) + 1;
    else noteSeen(learned, s.id);
    this.d.seen();
  }

  /** Suggestions written your way: versions you changed them to before, then your notation (\dfrac, \mathrm{d}x…). */
  private yourWay(items: Suggestion[]): Suggestion[] {
    const edited = this.d.habits().applyEdits(items);
    const s = this.d.settings();
    if (!s.styleRewrite || !s.learnFromVault) return edited;
    const style = this.d.learner().style();
    if (!style.length) return edited;
    return edited.map(x => {
      if (!x.math && !x.insert.includes("$")) return x;
      const insert = applyStyle(x.insert, style);
      return insert === x.insert ? x : { ...x, insert, preview: x.preview?.tex ? { ...x.preview, tex: applyStyle(x.preview.tex, style) } : x.preview };
    });
  }

  /** Inside the properties block at the top of the note: complete property names and tags. Null = not there. */
  private properties(textBefore: string, lineBefore: string, pos: number): Suggestion[] | null {
    if (!textBefore.startsWith("---\n") || /\n---\s*\n/.test(textBefore.slice(3))) return null;
    if (textBefore.split("\n").length < 2 || lineBefore === "---") return null;
    const learner = this.d.learner();
    let m = lineBefore.match(/^([\w-]+)$/);
    if (m) return learner.propertyKey(m[1], pos).map(s => ({ ...s, hint: T("你在别的笔记里用过这个属性", "A property you used in other notes") }));
    const lines = textBefore.split("\n");
    const prev = lines.slice(0, -1).reverse().find(l => /^[\w-]+:/.test(l)) ?? "";
    const inTags = /^tags:/i.test(lineBefore) || (/^\s*-\s*/.test(lineBefore) && /^tags:/i.test(prev));
    m = lineBefore.match(/(?:^tags:\s*\[?|,\s*|^\s*-\s*)#?([\p{L}\p{N}_/-]+)$/u);
    if (inTags && m) return !this.d.settings().learnFromVault ? [] : learner.tag(m[1], pos).map(s => ({ ...s, hint: T("你用过的标签", "A tag you used before") }));
    return [];
  }

  private withLearned(items: Suggestion[], ctx: MathCtx, textBefore: string, lineBefore: string, lineAfter: string, pos: number, off = 0): Suggestion[] {
    if (!this.d.settings().learnFromVault) return items;
    const learner = this.d.learner();
    if (ctx.mode !== "none") {
      // Changing something inside a formula that goes on after the cursor ("\frac{3}{2│}\,p…"): the rest of a formula
      // written before would be put in the middle of it, a second time. Only at its end (closing brackets and $ may follow)
      if (/[^\s)\]}$]/.test(lineAfter)) return items;
      return [...items, ...learner.math(textBefore.slice(ctx.start - off), pos)]; // after the rules, before "close the $" (confidence.ts)
    }
    return items.length ? items : [...learner.phrase(lineBefore, pos), ...learner.word(lineBefore, pos)];
  }

  /**
   * A formula for the words before a $ without AI: a well-known one named there, one you wrote after similar
   * words, or an AI answer you took before for similar words. key = the text before the $ (guessContext).
   */
  localFormula(key: string): LocalFormula {
    return {
      own: ownFor(this.d.habits().d.mine, key),
      named: formulasNamedIn(key),
      learned: this.d.settings().learnFromVault ? this.d.learner().guess(key) : [],
      kept: this.d.memory().find("formula", key),
    };
  }

  /** Is the local answer good enough that AI need not be asked? "memory" / "local" = yes (and why), null = ask. */
  sureLocally(key: string): "memory" | "local" | null {
    const l = this.localFormula(key);
    return l.kept ? "memory" : l.own.length || l.named.length || l.learned.length ? "local" : null;
  }

  private guessWhole(key: string, lineAfter: string, pos: number, ctx: MathCtx): Suggestion[] {
    const local = this.localFormula(key);
    const ai = this.d.aiFormulaOn() ? this.d.aiGuess(key) ?? null : null;
    const intent = intentOf(key);
    return formulaGuesses(pos, ctx.mode, lineAfter, { ...local, ai }).map(g =>
      g.id === "ai-formula" && ai ? { ...g, learnAs: { kind: "formula", intent, tex: ai.tex, name: ai.name } }
      : g.id === "remembered" && local.kept ? { ...g, learnAs: { kind: "formula", intent: local.kept.intent, tex: local.kept.tex, name: local.kept.name } }
      : g);
  }
}
