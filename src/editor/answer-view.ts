// AI's answer at its request, in the light color of gray text, right where it goes (user 12-27: no bubble any more, it
// lay over the text and said the answer twice). What you see is what Tab puts in. The suggestions made without AI keep
// their small box (editor/widget.ts); a rewrite of selected text shows as changes in that text (editor/review.ts), a changed table or drawing over the one there (change-review.ts).
//   words              behind the cursor, on the same line, their keys behind them
//   a table, a list,   under the line, drawn once and shown when it is drawn whole; so the text below moves one time
//   a formula
// While AI writes only its lantern is lit. Going elsewhere leaves the answer standing there (editor/stays.ts); writing on in
// its line, or Esc, puts it into its lantern. A click on the lantern shows it again, and a click while it shows opens the discussion.
import type { EditorState, Extension, Range, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import type { Preview, Suggestion } from "../core";
import type { SourcesHost } from "../core/source";
import { fixesOf } from "./number-says";
import type { GhostCtx } from "../plugin-context";
import { AnswerKeys, type LineActs, type LineRests, type LineWords, answerLine, notYet, saysAnything, setAway } from "./answer-line";
import { reveal } from "./box-place";
import { type Rests, paintNote } from "./source-marks";
import type { Ghost } from "./state";
import { type Stay, backTo } from "./stays";
import { canRenderPreview, renderPreviewInto } from "./widget";

/** The start of something that needs lines of its own. */
const OWN_LINES = /^\s*(?:[|>]|#{1,6}\s|[-*+]\s|\d+[.)]\s|`{3}|~{3}|\$\$|!\[)/;
/** Drawn, it looks different from its text. */
const DRAWN = /[$\\]|\*\*|==|~~|`|\[\[/;

/** The part that goes on where the cursor is, and the part under the line. */
export function inParts(insert: string): { line: string; under: string } {
  const text = insert.replace(/§/g, ""), end = text.trimEnd().indexOf("\n"), first = end < 0 ? text : text.slice(0, end);
  return !first.trim() || OWN_LINES.test(first) ? { line: "", under: text.trim() } : { line: first, under: end < 0 ? "" : text.slice(end).trim() };
}

/** A click on an answer that stays while you are elsewhere goes back to it; with the cursor there it does nothing. */
const clickBack = (el: HTMLElement, view: EditorView, task?: number) => el.addEventListener("mousedown", e => { if (e.button === 0 && backTo(view, task)) { e.preventDefault(); e.stopPropagation(); } });

/** Words behind the cursor. */
class Words extends WidgetType {
  constructor(readonly text: string, readonly drawn: boolean, readonly rests?: Rests, readonly task?: number, readonly host?: SourcesHost) { super(); }
  eq(o: Words) { return o.task === this.task && o.text === this.text && o.drawn === this.drawn && o.rests?.marks?.length === this.rests?.marks?.length; }
  toDOM(view: EditorView) {
    const el = createSpan({ cls: "tl-ans" }), paint = () => { if (this.rests) paintNote(el, this.rests, this.host); };
    if (this.drawn && DRAWN.test(this.text)) { el.addClass("is-drawn"); void renderPreviewInto(el, { md: this.text })?.then(paint); } else el.setText(this.text);
    paint();
    clickBack(el, view, this.task);
    return el;
  }
  ignoreEvent() { return true; }
}

/** What each editor moved up for last: drawn again (you scrolled away and back), the note does not move once more. */
const shownFor = new WeakMap<EditorView, string>();

/** What needs lines of its own, with its keys under it. */
class Under extends WidgetType {
  constructor(readonly what: Preview | string, readonly name: string, readonly w: LineWords, readonly acts: LineActs, readonly rests?: Rests, readonly from?: LineRests, readonly task?: number, readonly away = false, readonly host?: SourcesHost) { super(); }
  private get sig() { return JSON.stringify([this.what, this.name, this.w, this.rests?.marks?.length]); }
  eq(o: Under) { return o.away === this.away && o.sig === this.sig; }
  /** Only the cursor came or went: what is drawn stays drawn. */
  updateDOM(dom: HTMLElement, _view: EditorView, from: Under) { if (from.sig !== this.sig) return false; setAway(dom.querySelector(".tl-ans-line"), this.away); return true; }
  toDOM(view: EditorView) {
    const el = createDiv({ cls: "tl-ans-under" }), body = el.createDiv({ cls: "tl-ans" });
    const ready = () => {
      el.removeClass("is-drawing");
      if (this.rests) paintNote(body, this.rests, this.host);
      view.requestMeasure();
      if (shownFor.get(view) !== this.name) { shownFor.set(view, this.name); reveal(view, el); }
    };
    if (typeof this.what === "string") { body.addClass("is-text"); body.setText(this.what); }
    else {
      const done = renderPreviewInto(body, this.what);
      if (done) { el.addClass("is-drawing"); void done.then(ready, ready); }
    }
    if (saysAnything(this.w, this.from)) el.append(answerLine(view, this.w, this.acts, this.from));
    setAway(el.querySelector(".tl-ans-line"), this.away);
    if (!this.w.still) notYet(body, () => el.querySelector(".tl-ans-line"));
    clickBack(el, view, this.task);
    if (!el.hasClass("is-drawing")) ready();
    return el;
  }
  ignoreEvent() { return true; }
}

type Host = Pick<GhostCtx, "acceptNow" | "dismissNow" | "settings">;

function draw(plugin: Host, state: EditorState, s: Suggestion, away: boolean): Range<Decoration>[] {
  const out: Range<Decoration>[] = [], end = state.doc.lineAt(s.pos).to, rests = s.taskUi?.rests, drawn = plugin.settings.showPreview && canRenderPreview();
  const acts: LineActs = { take: v => { plugin.acceptNow(v); }, leave: v => { plugin.dismissNow(v); }, go: s.taskUi?.from?.go };
  const host = s.taskUi?.from, all = rests?.marks, fixes = all && host?.use ? fixesOf(rests).map(f => ({ label: f.label, run: () => host.use?.(all, f.these) })) : [];
  const words: LineWords = { warn: s.taskUi?.warns ?? [], plain: [...(s.hint ? [s.hint] : []), ...(s.taskUi?.says ?? [])], ...(fixes.length ? { fixes } : {}), ...(s.insert ? {} : { still: true as const }), quotes: s.taskUi?.quotes };
  const from: LineRests | undefined = s.taskUi?.from && rests?.sources?.length ? { from: s.taskUi.from, list: rests.sources } : undefined;
  // In a formula: the whole formula as it will be
  const { line, under } = s.preview && drawn ? { line: "", under: "" } : inParts(s.insert);
  if (s.to !== undefined && s.to > s.pos && s.insert) out.push(Decoration.mark({ class: "tl-will-replace" }).range(s.pos, s.to));
  if (line) out.push(Decoration.widget({ widget: new Words(line, drawn, rests, s.task, host), side: 1 }).range(s.pos));
  const what = s.preview && drawn ? s.preview : under ? (drawn ? { md: under } : under) : null;
  if (what) out.push(Decoration.widget({ widget: new Under(what, `${s.task}|${s.taskUi?.versions?.[0] ?? 1}|${s.pos}`, words, acts, rests, from, s.task, away, host), block: true, side: 3 }).range(end));
  else if (saysAnything(words, from)) out.push(Decoration.widget({ widget: new AnswerKeys(words, acts, from, away), side: 3 }).range(end));
  return out;
}

export const answers = (plugin: Host, field: StateField<Ghost | null>, stays: StateField<readonly Stay[]>): Extension =>
  EditorView.decorations.compute([field, stays], state => {
    const g = state.field(field), s = g?.items[g.index], out = s && s.task !== undefined && !s.changes && !s.thing ? draw(plugin, state, s, false) : [];
    for (const x of state.field(stays)) if (!x.s.changes && !x.s.thing) out.push(...draw(plugin, state, x.s, true));
    return out.length ? Decoration.set(out, true) : Decoration.none;
  });
