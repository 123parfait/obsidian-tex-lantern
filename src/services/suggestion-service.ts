// From the text around the cursor to the gray text shown: rules of every feature, words for structures, whole-formula
// guesses, what was learned from your notes, AI answers already in the cache, habit ranking, your notation, and
// finally what is shown for each (hint language, keys, faded hints). No Obsidian here, so tests can run the whole
// path (tests/suggestion-service.test.ts); the editor supplies the text and draws the result.
import type { EditorState } from "@codemirror/state";
import { MathCtx, Suggestion, enHint, mathContext, suggest } from "../core";
import { formulaGuesses, formulasNamedIn, guessContext, messySpan, rewriteSuggestion } from "../features/formula-guess";
import { intentRules } from "../features/intents";
import type { Learner } from "../learning/learner";
import { Habits, contextKey } from "../learning/habits";
import { applyStyle } from "../learning/style";
import { LANG, T, withKeys } from "../i18n";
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
  /** A cached AI formula for this key (undefined = not asked yet). */
  aiGuess(key: string): Guess | undefined;
  /** Rendered previews for the items (the editor does this; tests leave it out). */
  preview?(state: EditorState, items: Suggestion[], ctx: MathCtx): void;
  /** A hint-only suggestion was counted as seen: save a moment later. */
  seen(): void;
}

/** The text around the cursor. scene = the note's folder (habits are also remembered per folder). */
export interface TextAt { textBefore: string; lineBefore: string; lineAfter: string; nextLine: string | null; pos: number; scene: string }

/** The text around the cursor of an editor state. */
export function textAt(state: EditorState, scene = ""): TextAt {
  const pos = state.selection.main.head;
  const line = state.doc.lineAt(pos);
  return {
    textBefore: state.doc.sliceString(0, pos),
    lineBefore: line.text.slice(0, pos - line.from),
    lineAfter: line.text.slice(pos - line.from),
    nextLine: line.number < state.doc.lines ? state.doc.line(line.number + 1).text : null,
    pos, scene,
  };
}

export class SuggestionService {
  private lastSeen = "";
  constructor(private d: SuggestionDeps) {}

  /** Gray text for the cursor of an editor state, best first, with previews. */
  compute(state: EditorState, scene = ""): Suggestion[] {
    const { items, ctx, fm } = this.run(textAt(state, scene));
    if (this.d.settings().showPreview && !fm) this.d.preview?.(state, items, ctx);
    return items;
  }

  /** The same from plain text (no previews). */
  candidates(t: TextAt): Suggestion[] { return this.run(t).items; }

  private run(t: TextAt): { items: Suggestion[]; ctx: MathCtx; fm: boolean } {
    const { textBefore, lineBefore, lineAfter, nextLine, pos } = t;
    const fm = this.properties(textBefore, lineBefore, pos);
    const ctx = mathContext(textBefore); // scans the text before the cursor once per keystroke; reused below
    // Code blocks, `inline code`, the ``` line: only what suggest() allows there, nothing learned or guessed
    if (!fm && ctx.zone !== "text" && ctx.zone !== "math") return { items: suggest(textBefore, lineBefore, lineAfter, nextLine, ctx), ctx, fm: false };
    let raw = fm ?? this.withLearned(suggest(textBefore, lineBefore, lineAfter, nextLine, ctx), ctx, textBefore, lineBefore, pos);
    // No symbol typed yet: a short line that names a structure ("表格", "todo") → that structure
    if (!fm && raw.every(r => r.id.startsWith("learned-")) && ctx.mode === "none")
      raw = [...intentRules(lineBefore, lineAfter, pos, this.d.settings().habits.words), ...raw];
    // Just opened $ / $$ with nothing inside: guess the whole formula (named formula, your notes, AI)
    const guesses = !fm && ctx.mode !== "none" && pos === ctx.start && (!lineAfter.trim() || lineAfter.startsWith("$")) ? this.guessWhole(textBefore, ctx, lineAfter, pos) : [];
    // Long, messy plain-text math the rules leave alone: AI's formula for it, once asked (see the watcher)
    if (!fm && this.d.aiFormulaOn()) {
      const span = messySpan(textBefore, lineBefore, ctx);
      const g = span ? this.d.aiGuess(span.key) : undefined;
      if (span && g) raw = [rewriteSuggestion(span, g.tex, pos, ctx.mode, lineAfter), ...raw];
    }
    const s = this.d.settings(), habits = this.d.habits();
    const rank = (l: Suggestion[]) => habits.rank(l, contextKey(lineBefore), s.learned, s.learnFromVault ? this.d.learner().cmds : undefined, t.scene);
    return { items: this.yourWay([...rank(guesses), ...rank(raw)]), ctx, fm: !!fm };
  }

  /** What is shown for a suggestion: hint in the right language with the user's keys, faded once learned. */
  shown(s: Suggestion): Shown {
    const st = this.d.settings();
    const insert = s.insert;
    let hint = (LANG === "en" ? enHint(s) : null) ?? s.hint;
    hint = withKeys(hint);
    const hintOnly = !insert;
    const learned = st.fadeAfter > 0 && (st.learned[s.id] ?? 0) >= st.fadeAfter * (hintOnly ? 3 : 1);
    if (!st.showHints || learned) hint = "";
    if (hintOnly && hint) this.countSeen(s);
    return { insert, hint, hintOnly };
  }

  /** Hint-only suggestions are never "accepted", so count how often they were seen instead. */
  private countSeen(s: Suggestion) {
    const key = s.id + "@" + s.pos;
    if (key === this.lastSeen) return;
    this.lastSeen = key;
    const learned = this.d.settings().learned;
    learned[s.id] = (learned[s.id] ?? 0) + 1;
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

  private withLearned(items: Suggestion[], ctx: MathCtx, textBefore: string, lineBefore: string, pos: number): Suggestion[] {
    if (!this.d.settings().learnFromVault) return items;
    const learner = this.d.learner();
    if (ctx.mode !== "none") {
      const learned = learner.math(textBefore.slice(ctx.start), pos);
      // A "close the formula" nudge is less useful than a formula you wrote before
      if (items.length === 1 && items[0].id === "close-inline") return [...learned, ...items];
      return [...items, ...learned];
    }
    return items.length ? items : [...learner.phrase(lineBefore, pos), ...learner.word(lineBefore, pos)];
  }

  private guessWhole(textBefore: string, ctx: MathCtx, lineAfter: string, pos: number): Suggestion[] {
    const key = guessContext(textBefore, ctx.start, ctx.mode);
    return formulaGuesses(pos, ctx.mode, lineAfter, {
      named: formulasNamedIn(key),
      learned: this.d.settings().learnFromVault ? this.d.learner().guess(key) : [],
      ai: this.d.aiFormulaOn() ? this.d.aiGuess(key) ?? null : null,
    });
  }
}
