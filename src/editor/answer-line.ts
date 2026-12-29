// What stands behind an answer of AI in the note: Tab takes it, Esc leaves it, and in orange what is wrong with it
// (a number found nowhere, a note changed since). Nothing wrong: nothing said (user 12-27). Drawn on screen only.
// Behind a sentence it is on the same line, so nothing below moves; under a table or a formula it is a line of its own.
import { type EditorView, WidgetType } from "@codemirror/view";
import type { Source, SourcesHost } from "../core/source";
import { platform } from "../platform";
import { T, withKeys } from "../i18n";
import { pressLast, pressMenu } from "./press";
import { noteChanged, watchNow } from "./source-rows";

export interface LineWords { warn: string[]; plain: string[]; /** Only words: there is nothing to take. */ still?: true; /** 「用 88 ℃」: takes what the text has. */ fixes?: { label: string; run: () => void }[]; /** A rewrite: the change the arrows went to, is it put back? */ on?: "new" | "back"; /** The sentences a source rests on, each with its page (papers/proof.ts). */ quotes?: readonly { at: string; text: string; link?: string }[] }
export interface LineActs { take: (v: EditorView) => void; leave: (v: EditorView) => void; /** Opens the page a quoted sentence stands on. */ go?: (link: string) => unknown }
/** The sentences it rests on: said when one of them was changed since. */
export interface LineRests { from?: SourcesHost; list: readonly Source[] }

/** On phones the keys are buttons above the keyboard (editor/touch-bar.ts): only the words show here. */
export const saysAnything = (w: LineWords, rests?: LineRests) => (!platform.touch && !w.still) || w.warn.length + w.plain.length + (w.quotes?.length ?? 0) > 0 || !!rests?.list.length;

export function answerLine(view: EditorView, w: LineWords, acts: LineActs, rests?: LineRests): HTMLElement {
  const el = createSpan({ cls: "tl-ans-line" }), keys = createSpan({ cls: "tl-ans-keys" });
  const key = (name: string, word: string, run?: (v: EditorView) => void) => {
    const b = keys.createSpan({ cls: "tl-ans-key" + (run ? " is-button" : ""), ...(run ? { attr: { role: "button" } } : {}) });
    b.createEl("kbd", { text: withKeys(name) });
    b.appendText(word);
    if (run) b.addEventListener("mousedown", e => { e.preventDefault(); e.stopPropagation(); run(view); view.focus(); });
  };
  if (!platform.touch && !w.still) {
    el.append(keys);
    key("Tab", T("用", "use it"), acts.take);
    key("Esc", T("不要", "leave it"), acts.leave);
    if (w.on) key("Enter", w.on === "back" ? T("这处用新的", "the new words here") : T("这处换回原文", "my words here"));
  }
  const old = el.createSpan({ cls: "tl-ans-say is-warn" }), from = rests?.from, list = rests?.list ?? [];
  for (const text of w.warn) el.createSpan({ cls: "tl-ans-say is-warn", text });
  for (const f of w.fixes ?? []) pressLast(el.createSpan({ cls: "tl-src-fix", text: f.label, attr: { role: "button" } }), f.run);
  for (const text of w.plain) el.createSpan({ cls: "tl-ans-say", text });
  if (w.quotes?.length) {
    const box = el.createSpan({ cls: "tl-ans-quotes" });
    el.addClass("has-quotes");
    for (const q of w.quotes) {
      const p = box.createSpan({ cls: "tl-ans-quote" }), { link } = q, { go } = acts;
      p.createSpan({ cls: "tl-ans-at", text: q.at });
      p.appendText(q.text);
      // Looked at before Tab (user 12-29): the note keeps its place, and what is shown here is still here when you come back
      if (link && go) { p.addClass("is-link"); p.setAttribute("role", "button"); pressMenu(p, () => { go(link); }); }
    }
  }
  if (from && list.length) {
    // Changed since: what you do about it is asked when it goes in (services/fresh-gate.ts)
    const look = () => old.setText(noteChanged(from, list) ? T("原文改过了，和这个答案对不上", "The note was changed since: this answer rests on the old text") : "");
    look();
    watchNow(el, from, list, look);
  }
  return el;
}

/** A click on a drawing or a table that is only shown so far does nothing yet: say what to do first (user 12-28 took it for broken). */
export function notYet(el: HTMLElement, line: () => Element | null) {
  el.addEventListener("click", e => {
    const at = line();
    if (!at || at.querySelector(".is-not-yet") || !(e.target as Element).closest("svg, table, img")) return;
    at.createSpan({ cls: "tl-ans-say is-not-yet", text: platform.touch ? T("先放进笔记，就能改", "Put it in the note first, then you can change it") : T("先按 Tab 放进去，就能改", "Press Tab to put it in first, then you can change it") });
  });
}

/** The cursor is elsewhere (editor/stays.ts): the keys are not shown, their room stays. */
export const setAway = (line: Element | null, away: boolean) => { line?.classList.toggle("is-away", away); };

/** That line behind the text. */
export class AnswerKeys extends WidgetType {
  constructor(readonly w: LineWords, readonly acts: LineActs, readonly rests?: LineRests, readonly away = false) { super(); }
  private get sig() { return JSON.stringify([this.w, this.rests?.list]); }
  eq(o: AnswerKeys) { return o.away === this.away && o.sig === this.sig; }
  toDOM(view: EditorView) { const el = answerLine(view, this.w, this.acts, this.rests); setAway(el, this.away); return el; }
  updateDOM(dom: HTMLElement, _view: EditorView, from: AnswerKeys) { if (from.sig !== this.sig) return false; setAway(dom, this.away); return true; }
  ignoreEvent() { return true; }
}
