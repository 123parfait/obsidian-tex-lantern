// When you leave a line you just wrote: count the syntax you typed yourself (learning/mastery.ts), remember a
// formula you wrote after your own words (learning/own-words.ts), and if the
// line has a problem with a sure fix (features/fix/line-check.ts), underline it. Only lines typed this session:
// opening a note never underlines anything. Resting the cursor on an underlined line offers the fix (line-check.ts).
import { ChangeSet, StateEffect, StateField, Text } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import type { LearningCtx, SettingsCtx } from "../plugin-context";
import { contextAt } from "../core";
import { lineProblem } from "../features/fix";
import { noteTyped } from "../learning/mastery";

const mark = StateEffect.define<{ from: number; to: number } | null>();
const unmark = StateEffect.define<number>(); // a line start

const underline = Decoration.mark({ class: "tl-underline" });

/** At most this many lines in one change count as typed (more = pasted or put in by a command). */
const TYPED_LINES = 3;
/** The lines typed on that are remembered (the newest; the oldest goes first). */
const KEPT_LINES = 40;
/** The typed-on lines (line starts) after a change: moved along, the changed lines added unless pasted. */
export function trackTyped(edited: Set<number>, changes: ChangeSet, doc: Text, pasted: boolean): Set<number> {
  const moved = new Set<number>();
  for (const p of edited) moved.add(doc.lineAt(changes.mapPos(p)).from);
  if (!pasted) changes.iterChangedRanges((_a, _b, from, to) => {
    const first = doc.lineAt(from).number, last = doc.lineAt(to).number;
    if (last - first > TYPED_LINES) return;
    for (let l = first; l <= last; l++) { const at = doc.line(l).from; moved.delete(at); moved.add(at); }
  });
  return keepLast(moved);
}
function keepLast(set: Set<number>): Set<number> {
  if (set.size <= KEPT_LINES) return set;
  return new Set([...set].slice(set.size - KEPT_LINES));
}

/** Underlined spans, moved along with edits; a span goes as soon as its line is edited. */
export const underlineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(set, tr) {
    set = set.map(tr.changes);
    if (tr.docChanged) {
      const touched: [number, number][] = [];
      tr.changes.iterChangedRanges((_a, _b, from, to) => touched.push([tr.state.doc.lineAt(from).from, tr.state.doc.lineAt(to).to]));
      set = set.update({ filter: (from, to) => !touched.some(([a, b]) => from <= b && to >= a) });
    }
    for (const e of tr.effects) {
      if (e.is(mark) && e.value && e.value.to > e.value.from) set = set.update({ add: [underline.range(e.value.from, e.value.to)], sort: true });
      if (e.is(unmark)) set = set.update({ filter: from => tr.state.doc.lineAt(from).from !== e.value });
    }
    return set;
  },
  provide: f => EditorView.decorations.from(f),
});

export function makeLineLeave(plugin: SettingsCtx & Pick<LearningCtx, "habits">) {
  return [underlineField, ViewPlugin.fromClass(class {
    /** Lines changed in this session (line starts, kept up to date) and whether the gray text wrote on them. */
    edited = new Set<number>();
    fromGhost = new Set<number>();
    constructor(readonly view: EditorView) {}
    update(u: ViewUpdate) {
      if (u.docChanged) {
        // Only lines you typed on are kept, and only the last few: a pasted page (thousands of lines) is not yours
        // line by line, and walking all of them again on every keystroke made long notes slow (user 12-19)
        this.edited = trackTyped(this.edited, u.changes, u.state.doc, u.transactions.some(t => t.isUserEvent("input.paste") || t.isUserEvent("input.drop")));
        this.fromGhost = keepLast(new Set([...this.fromGhost].map(p => u.state.doc.lineAt(u.changes.mapPos(p)).from)));
        if (u.transactions.some(t => t.isUserEvent("input.complete"))) {
          const line = u.state.doc.lineAt(u.state.selection.main.head);
          this.fromGhost.add(line.from);
        }
      }
      if (!u.selectionSet) return;
      const before = u.startState.doc.lineAt(Math.min(u.startState.selection.main.head, u.startState.doc.length));
      const at = u.state.doc.lineAt(u.state.selection.main.head);
      const prevStart = u.docChanged ? u.changes.mapPos(before.from) : before.from;
      if (prevStart === at.from) return; // still on the same line
      if (!this.edited.has(prevStart) || prevStart > u.state.doc.length) return;
      const line = u.state.doc.lineAt(prevStart);
      this.edited.delete(line.from);
      if (!line.text.trim() || contextAt(u.state.doc, line.from).zone !== "text") return;
      const s = plugin.settings;
      // Typed it yourself (the gray text didn't write this line): counts toward knowing it
      if (!this.fromGhost.has(line.from)) { noteTyped(s.learned, line.text); plugin.saveSoon(); }
      this.fromGhost.delete(line.from);
      if (!s.enabled) return;
      // A formula after your own words ("三相功率 $…$"): written so on two lines, those words bring it back
      if (plugin.habits.learnLine(line.text)) plugin.saveSoon();
      if (!s.underlineProblems) return;
      const next = line.number < u.state.doc.lines ? u.state.doc.line(line.number + 1).text : null;
      const prev = line.number > 1 ? u.state.doc.line(line.number - 1).text : null;
      const p = lineProblem(line.text, line.from, next, prev);
      const effects = p ? [mark.of({ from: line.from, to: line.to })] : [unmark.of(line.from)];
      window.setTimeout(() => this.view.dispatch({ effects }), 0); // not inside an update
    }
  })];
}
