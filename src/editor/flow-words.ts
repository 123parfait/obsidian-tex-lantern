// A line to type in over a part of a drawing (0.5.5 灯笺 ②⑨): Enter or a click elsewhere keeps the words, Esc does not.
// The field has as many lines as the words need, and grows with them. Words of a box keep their lines: Shift+Enter is
// one more line.
// On a phone or tablet the bar above the keyboard has the two buttons for it, and the part goes up until it is over it.
import type { EditorView } from "@codemirror/view";
import { type ArrowWords, setArrow } from "../core/flow-lines";
import { linesOf, setLabel } from "../core/flow";
import { T } from "../i18n";
import { type Drawn, type Hit, blockAt, writeCode } from "./flow-find";
import { imeKey } from "./ime";
import { keysTop, onKeys } from "./over-keys";
import { lendBar } from "./own-bar";
import { platform } from "../platform";

/** The line itself, over `el`; `keep` gets the new words (never the old ones, never none); many = they may have several lines. */
export function typeOver(view: EditorView, el: Element, old: string, label: string, keep: (words: string) => void, many = false): HTMLElement {
  // (its name as a placeholder: Obsidian shows an aria-label as a black tip over the drawing)
  const input = view.dom.createEl("textarea", { cls: "tl-flow-input", attr: { placeholder: label, rows: "1" } });
  input.value = old;
  const place = () => {
    const r = el.getBoundingClientRect(), o = view.dom.getBoundingClientRect(), w = Math.max(r.width, 120), least = Math.max(r.height, platform.touch ? 36 : 28);
    // its height with these words in it
    input.setCssProps({ "--tl-w": `${w}px`, "--tl-h": "0px" });
    const h = Math.max(least, input.scrollHeight + 4);
    const x = platform.touch ? Math.max(4, Math.min(r.left - o.left - (w - r.width) / 2, o.width - w - 4)) : r.left - o.left - (w - r.width) / 2;
    input.setCssProps({ "--tl-x": `${x}px`, "--tl-y": `${r.top - o.top - (h - r.height) / 2}px`, "--tl-w": `${w}px`, "--tl-h": `${h}px` });
  };
  place();
  let done = false;
  const end = (yes: boolean) => {
    if (done) return;
    done = true;
    const words = many ? input.value.trim() : input.value.trim().replace(/\s*\n\s*/g, " ");
    gone();
    input.remove();
    if (yes && words && words !== old) keep(words);
  };
  const gone = platform.touch ? overBar(view, el, place, end) : () => {};
  const field: HTMLElement = input;
  field.addEventListener("keydown", e => {
    e.stopPropagation();
    if (imeKey(e) || (e.key !== "Enter" && e.key !== "Escape") || (many && e.key === "Enter" && e.shiftKey)) return;
    e.preventDefault(); end(e.key === "Enter");
  });
  field.addEventListener("input", place);
  field.addEventListener("blur", () => end(true));
  input.focus({ preventScroll: true }); input.select();
  return input;
}

/** Its two buttons in the bar, and it stays over that bar while the keyboard comes up. Returns how to stop. */
function overBar(view: EditorView, el: Element, place: () => void, end: (yes: boolean) => void): () => void {
  const page = view.dom.ownerDocument, scroll = view.scrollDOM;
  const up = () => {
    const top = keysTop(page), by = top === null ? 0 : el.getBoundingClientRect().bottom - top + 16;
    if (by > 0) scroll.scrollTop += by;
    place();
  };
  const stop = onKeys(page.defaultView ?? window, up);
  scroll.addEventListener("scroll", place);
  lendBar(view, { words: "", acts: [{ kind: "quiet", text: T("不改了", "Leave it"), key: "Esc", run: () => end(false) }, { kind: "main", text: T("✓ 好", "✓ Done"), run: () => end(true) }] });
  return () => { stop(); scroll.removeEventListener("scroll", place); lendBar(view, null); };
}

export const typeWords = (view: EditorView, d: Drawn, box: Hit): HTMLElement =>
  typeOver(view, box.el, linesOf(d.flow.nodes.get(box.id)?.label ?? box.id), T("框里的字", "The words of this box"), words => {
    if (blockAt(view, Math.min(d.from, view.state.doc.length))?.code === d.code) writeCode(view, d.codeAt, d.code, setLabel(d.code, box.id, words));
  }, true);
export const typeArrow = (view: EditorView, d: Drawn, a: { el: Element; arrow: ArrowWords }): HTMLElement =>
  typeOver(view, a.el, a.arrow.words, T("线上的字", "The words on this line"), words => {
    if (blockAt(view, Math.min(d.from, view.state.doc.length))?.code === d.code) writeCode(view, d.codeAt, d.code, setArrow(d.code, a.arrow, words));
  });
