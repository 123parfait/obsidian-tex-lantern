// Draft editing in an AI answer (design baseline 1.0 "摘选和编辑是两种状态"): while picking, start typing (or F2,
// or a double click) and the lit sentence turns into text you can edit; Space and the arrows are plain editing keys
// there. Enter or Esc goes back to picking. An edited sentence goes into the note as you edited it; the answer itself
// never changes, so the original is always there (Ctrl+Z on an edited sentence while picking brings it back).
// Edits live while Obsidian runs, per discussion and answer, like what is kept.
import { type PickItem, joinPicked, pickItems } from "../tasks/pick";
import { imeKey } from "./ime";

const edits = new Map<number, Map<string, Map<number, string>>>();
const MAX_TALKS = 40;

export function editsOf(talk: number, answer: string): ReadonlyMap<number, string> {
  return edits.get(talk)?.get(answer) ?? new Map<number, string>();
}

/** Set (or with null / the original text, drop) the edit of one item. */
export function setEdit(talk: number, answer: string, k: number, text: string | null) {
  let of = edits.get(talk);
  if (!of) { if (edits.size >= MAX_TALKS) edits.delete(edits.keys().next().value as number); of = new Map(); edits.set(talk, of); }
  let m = of.get(answer);
  if (!m) { m = new Map(); of.set(answer, m); }
  if (text === null) m.delete(k); else m.set(k, text);
}

/** The items with your edits in place (the spaces and line breaks around each item stay as they were). */
export function withEdits(items: readonly PickItem[], e: ReadonlyMap<number, string>): readonly PickItem[] {
  if (!e.size) return items;
  return items.map((it, k) => {
    const t = e.get(k);
    if (t === undefined) return it;
    const lead = it.src.match(/^\s*/)?.[0] ?? "", tail = it.src.match(/\s*$/)?.[0] ?? "";
    return { ...it, src: lead + t + tail };
  });
}

export interface DraftCtx {
  a: HTMLElement; body: HTMLElement; talk: number; answer: string;
  /** The original text of each item. */
  items: readonly PickItem[];
  /** Draw one item again (rendered as the note would show it). */
  redraw(el: HTMLElement, md: string, whole: boolean): void;
}

/** Turn item k into an editable draft, the cursor at its end, with `first` (the key you typed) already in it. */
export function startDraft(c: DraftCtx, k: number, first = "") {
  const el = c.a.querySelector<HTMLElement>(`.tl-talk-s[data-k="${k}"]`), it = c.items[k];
  if (!el || !it || el.hasClass("is-editing")) return;
  const orig = it.src.trim(), now = editsOf(c.talk, c.answer).get(k) || orig;
  el.empty();
  el.setText(now + first);
  el.addClass("is-editing");
  el.setAttr("contenteditable", "true");
  el.setAttr("spellcheck", "false");
  el.focus({ preventScroll: true });
  const sel = el.ownerDocument.getSelection(), r = el.ownerDocument.createRange();
  r.selectNodeContents(el); r.collapse(false); sel?.removeAllRanges(); sel?.addRange(r);
  let done = false;
  const finish = (back: boolean) => {
    if (done) return;
    done = true;
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    setEdit(c.talk, c.answer, k, !text || text === orig ? null : text);
    el.removeAttribute("contenteditable");
    el.removeClass("is-editing");
    el.removeClass("is-ignored");
    el.toggleClass("is-edited", editsOf(c.talk, c.answer).has(k));
    el.empty();
    c.redraw(el, editsOf(c.talk, c.answer).get(k) || orig, it.whole);
    if (back) c.body.focus({ preventScroll: true });
    c.a.dispatchEvent(new CustomEvent("tl-pick", { bubbles: true, detail: { what: "edit", el } }));
  };
  el.addEventListener("keydown", e => {
    e.stopPropagation(); // plain editing here: picking keys are not taken
    if (imeKey(e)) return;
    if ((e.key === "Enter" && !e.shiftKey) || e.key === "Escape") { e.preventDefault(); finish(true); }
  });
  el.addEventListener("paste", e => { // plain text only
    e.preventDefault();
    const t = e.clipboardData?.getData("text/plain") ?? "";
    const sel = el.ownerDocument.getSelection(), r = sel?.rangeCount ? sel.getRangeAt(0) : null;
    if (!r || !el.contains(r.startContainer)) return;
    r.deleteContents();
    const node = el.ownerDocument.createTextNode(t.replace(/\s+/g, " "));
    r.insertNode(node); r.setStartAfter(node); r.collapse(true);
    sel?.removeAllRanges(); sel?.addRange(r);
  });
  el.addEventListener("blur", () => finish(false));
}

/** Ctrl+Z on an edited item while picking: its original text again. true = it was edited. */
export function restoreItem(c: DraftCtx, k: number): boolean {
  if (!editsOf(c.talk, c.answer).has(k)) return false;
  setEdit(c.talk, c.answer, k, null);
  const el = c.a.querySelector<HTMLElement>(`.tl-talk-s[data-k="${k}"]`), it = c.items[k];
  if (el && it) { el.removeClass("is-edited"); el.removeClass("is-ignored"); el.empty(); c.redraw(el, it.src.trim(), it.whole); }
  return true;
}

/** The items the mouse selection touches. */
function touchedIn(a: HTMLElement): number[] {
  const sel = a.ownerDocument.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return [];
  const range = sel.getRangeAt(0);
  return Array.from(a.querySelectorAll<HTMLElement>(".tl-talk-s")).filter(el => range.intersectsNode(el)).map(el => Number(el.dataset.k));
}
/** Every item the selection touches is ignored already. */
export const allIgnored = (a: HTMLElement, talk: number, answer: string) => { const t = touchedIn(a), e = editsOf(talk, answer); return t.length > 0 && t.every(k => e.get(k) === ""); };
/** Ignore the items the selection touches (on), or bring them back: in what goes into the note only. */
export function ignoreTouched(a: HTMLElement, talk: number, answer: string, on: boolean) {
  for (const k of touchedIn(a)) {
    const el = a.querySelector<HTMLElement>(`.tl-talk-s[data-k="${k}"]`);
    if (on) setEdit(talk, answer, k, ""); else if (editsOf(talk, answer).get(k) === "") setEdit(talk, answer, k, null);
    el?.toggleClass("is-ignored", on);
    el?.removeClass("is-edited");
  }
  a.removeClass("has-mouse");
  a.ownerDocument.getSelection()?.removeAllRanges();
}
/** The whole answer as it goes into the note when items of it were edited or ignored ("" = none were). */
export function draftOf(talk: number, answer: string): string {
  const e = editsOf(talk, answer);
  if (!e.size) return "";
  const items = withEdits(pickItems(answer), e);
  return joinPicked(items, items.map((_, k) => k));
}
