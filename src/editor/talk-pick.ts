// Lantern picking: taking parts of an answer with the keyboard alone. In the answers of an open discussion box one
// item is lit at a time (a sentence, or a whole formula, table, code block, list item, quote or heading):
//   ← → the item before / after     ↑ ↓ by paragraph     Enter keep it, on to the next     Shift+Enter skip it
//   Space keep it or let it go      Shift+← → keep a stretch     Ctrl+A keep all / none     Ctrl+F find words
//   Tab puts what is kept into the note, in the order of the answer (nothing kept: the lit item alone)
//   Esc leaves picking; what is kept waits at the place it goes to (talk-pending.ts) until Tab there or Esc again
// (spec v0.9 「候选与采纳」: one set of keys for picking from an answer and for reviewing a rewrite)
//   typing (or F2, or a double click) edits the lit sentence as a draft (talk-draft.ts); Enter / Esc back to picking
// The light and what is kept are two things: moving never loses what you kept, and both are remembered when you
// leave and come back. Every key acts at once: nothing waits for an animation. What is drawn here is only classes
// on the items; the rules themselves are in tasks/pick.ts.
import { T } from "../i18n";
import { platform } from "../platform";
import { PickDir, PickItem, Picking, litOf, joinPicked, pickAll, pickExtend, pickFind, pickItems, pickMove, pickStep, pickTake, pickTo, pickToggle, pickedText } from "../tasks/pick";
import { imeKey, isHelp } from "./ime";
import { keptWords, pickHint } from "./talk-pick-keys";
import { basket } from "./talk-pick-basket";
import { type DraftCtx, editsOf, restoreItem, startDraft, withEdits } from "./talk-draft";
import { canRenderPreview, renderPreviewInto } from "./widget";

const DONE = Promise.resolve();
/** The items each drawn answer was cut into. */
const itemsOf = new WeakMap<HTMLElement, readonly PickItem[]>();
/** Where the light is and what is kept: per discussion, per answer (by its text: an answer never changes). */
const kept = new Map<number, Map<string, Picking>>();
const MAX_TALKS = 40;

export function pickingOf(talk: number, answer: string): Picking {
  const s = kept.get(talk)?.get(answer);
  if (s) return s;
  return { at: Math.max(0, pickItems(answer).length - 1), picked: new Set() };
}
/** Told when what is kept in a discussion changes (the discussions kept on this device remember it). */
let pickWatch: ((talk: number) => void) | null = null;
export const watchPicking = (fn: ((talk: number) => void) | null) => { pickWatch = fn; };
/** What is kept in each answer of a discussion (answer text → kept items). */
export const keptIn = (talk: number): [string, number[]][] => [...(kept.get(talk)?.entries() ?? [])].filter(([, s]) => s.picked.size).map(([a, s]) => [a, [...s.picked]]);
export function setPicking(talk: number, answer: string, s: Picking) {
  const was = kept.get(talk)?.get(answer)?.picked;
  let of = kept.get(talk);
  if (!of) { if (kept.size >= MAX_TALKS) kept.delete(kept.keys().next().value as number); of = new Map(); kept.set(talk, of); }
  of.set(answer, s);
  if (pickWatch && (was?.size ?? 0) + s.picked.size && (!was || was.size !== s.picked.size || [...s.picked].some(i => !was.has(i)))) pickWatch(talk);
}
/** The order you gave what is kept (待插入 preview: ⠿ dragged or Alt+↑↓), per answer; none = the answer's order. */
const orders = new Map<number, Map<string, number[]>>();
export const pickOrder = (talk: number, answer: string): number[] | undefined => orders.get(talk)?.get(answer);
export function setPickOrder(talk: number, answer: string, order: number[]) { let of = orders.get(talk); if (!of) { of = new Map(); orders.set(talk, of); } of.set(answer, order); }
/** How many items of this answer are kept. */
export const keptCount = (talk: number, answer: string) => kept.get(talk)?.get(answer)?.picked.size ?? 0;
/** What was kept went into the note: nothing is kept any more (the light stays where it was). */
export function clearKept(talk: number, answer: string) { const s = kept.get(talk)?.get(answer); orders.get(talk)?.delete(answer); if (s) setPicking(talk, answer, { at: s.at, picked: new Set() }); }

/** A sentence drawn alone must not turn into a list, a heading or a quote because of how it happens to begin ("3. Then…"). */
export const plainStart = (md: string) => md.replace(/^(\d{1,9})([.)])(\s)/, "$1\\$2$3").replace(/^([-+*>]|#{1,6})(\s)/, "\\$1$2");

/** An answer, item by item, each rendered as the note would show it (`drawn`: done when math that was still loading is there too). Sentences of one paragraph run on in one line. */
export function drawItems(a: HTMLElement, answer: string, talk: number) {
  const items = pickItems(answer);
  itemsOf.set(a, items);
  let p: HTMLElement | null = null, para = -1;
  const edited = editsOf(talk, answer), drawn: Promise<unknown>[] = [];
  items.forEach((it, k) => {
    if (!p || it.para !== para) { p = a.createDiv({ cls: "tl-talk-p" }); para = it.para; }
    const el = it.whole ? p.createDiv({ cls: "tl-talk-s is-whole" + (/^\s*([-*+]|\d+[.)])\s/.test(it.src) ? " is-list" : "") }) : p.createSpan({ cls: "tl-talk-s" });
    el.dataset.k = String(k);
    // an ignored item (edited down to nothing) stays there, faint and struck through, so it can be brought back
    el.toggleClass("is-ignored", edited.get(k) === "");
    el.toggleClass("is-edited", !!edited.get(k));
    drawn.push(drawItem(el, edited.get(k) || it.src.trim(), it.whole) ?? DONE);
    if (!it.whole && /\s$/.test(it.src) && items[k + 1]?.para === para) p.appendText(" ");
    // a double click edits it (the way in for the mouse; two quick taps on a diagram only keep it and let it go again)
    el.addEventListener("dblclick", e => { e.preventDefault(); if (!platform.touch || !it.whole) startDraft(draftCtx(a, talk, answer), k); });
  });
  showPicking(a, pickingOf(talk, answer));
  return { items, drawn: Promise.all(drawn) };
}

/** One item, rendered as the note would show it (a sentence alone never turns into a list or a heading). */
export function drawItem(el: HTMLElement, md: string, whole: boolean): Promise<unknown> | undefined {
  const parent = el.parentElement;
  if (!canRenderPreview()) { el.setText(md); return undefined; }
  const drawn = renderPreviewInto(el, { md: whole ? md : plainStart(md) });
  if (parent && el.parentElement !== parent) { parent.appendChild(el); el.setText(md); }
  return drawn;
}

const draftCtx = (a: HTMLElement, talk: number, answer: string): DraftCtx =>
  ({ a, body: a.closest<HTMLElement>(".tl-talk-body") ?? a, talk, answer, items: itemsOf.get(a) ?? pickItems(answer), redraw: (el, md, whole) => void drawItem(el, md, whole) });
/** The items of a drawn answer with your edits in place: what goes into the note. */
export const editedItems = (a: HTMLElement, talk: number, answer: string) => withEdits(itemsOf.get(a) ?? [], editsOf(talk, answer));

/** The light and the kept marks, as classes on the items. */
export function showPicking(a: HTMLElement, s: Picking, body?: HTMLElement) {
  let lit: HTMLElement | null = null;
  const items = itemsOf.get(a), on = new Set(items ? litOf(items, s) : [s.at]);
  a.querySelectorAll<HTMLElement>(".tl-talk-s").forEach(el => {
    const k = Number(el.dataset.k);
    el.toggleClass("is-lit", on.has(k));
    el.toggleClass("is-kept", s.picked.has(k));
    if (k === s.at) lit = el;
  });
  if (!body || !lit) return;
  // It comes to you: with about two lines of room above and below (the keys line never covers it), and when it is
  // out of that room the conversation puts it in its upper third. Only if the box itself is out of sight does the
  // note move, the least it can: the cursor never moves
  const el = lit as HTMLElement, b = body.getBoundingClientRect(), r = el.getBoundingClientRect();
  const room = Math.min(2 * (parseFloat(getComputedStyle(body).lineHeight) || 24), b.height / 4);
  if (r.top < b.top + room || r.bottom > b.bottom - room) body.scrollTop += r.top - (b.top + Math.min(b.height / 3, Math.max(room, b.height - r.height - room)));
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/** The part of this answer selected with the mouse, as its Markdown: the words themselves when they stand so in one item, else the whole items touched. */
export function selectedIn(a: HTMLElement): string {
  const sel = a.ownerDocument.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return "";
  const range = sel.getRangeAt(0), text = sel.toString().trim(), items = itemsOf.get(a);
  if (!text || !items || !range.intersectsNode(a)) return "";
  const touched = Array.from(a.querySelectorAll<HTMLElement>(".tl-talk-s")).filter(el => range.intersectsNode(el)).map(el => Number(el.dataset.k));
  if (!touched.length) return "";
  if (touched.length === 1 && items[touched[0]].src.includes(text)) return text;
  return joinPicked(items, touched);
}

/**
 * Mouse and keys are one way of picking (user, 12-18): only one thing shows as chosen. While you drag, the system's
 * own colour shows what you take; when you let go it turns into the lantern's colour and the key light gives way to
 * it, and the bunny goes there. The first arrow after that starts right there: ↑/↓ light that sentence, ←/→ its
 * paragraph. The selection itself stays (only its colour changes), so copying works as always.
 */
export function mousePicked(a: HTMLElement, talk: number, answer: string) {
  a.removeClass("is-dragging");
  const sel = a.ownerDocument.getSelection(), on = !!selectedIn(a);
  a.toggleClass("has-mouse", on);
  if (platform.touch) return; // a long press only selects words; a tap keeps a sentence (talk-pick-tap.ts)
  if (!on || !sel?.focusNode) return;
  const node = sel.focusNode, el = (node.nodeType === Node.ELEMENT_NODE ? node as HTMLElement : node.parentElement)?.closest<HTMLElement>(".tl-talk-s")
    ?? Array.from(a.querySelectorAll<HTMLElement>(".tl-talk-s")).filter(x => sel.getRangeAt(0).intersectsNode(x)).pop();
  if (!el) return;
  const s = pickingOf(talk, answer), at = Number(el.dataset.k);
  setPicking(talk, answer, { at, picked: s.picked });
  showPicking(a, { at, picked: s.picked });
  a.dispatchEvent(new CustomEvent("tl-pick", { bubbles: true, detail: { what: "jump", el } }));
}

/** The mouse selection gives way to the keys: it goes, and the light is where it was. */
function dropMouse(a: HTMLElement) {
  a.removeClass("has-mouse");
  a.ownerDocument.getSelection()?.removeAllRanges();
}

/** What the buttons under an answer and the keys act on: the mouse selection first, then what is kept (""= neither). */
export function chosenPart(a: HTMLElement, talk: number, answer: string): string {
  const sel = selectedIn(a);
  if (sel) return sel;
  const s = kept.get(talk)?.get(answer), items = itemsOf.get(a);
  return s?.picked.size && items ? joinPicked(withEdits(items, editsOf(talk, answer)), s.picked) : "";
}

/** The items the mouse selection touches, else the ones you kept ([] = neither): what 「复核选中」 looks at. */
export function chosenItems(a: HTMLElement, talk: number, answer: string): number[] {
  const sel = a.ownerDocument.getSelection(), range = sel && !sel.isCollapsed && sel.rangeCount && selectedIn(a) ? sel.getRangeAt(0) : null;
  const touched = range ? Array.from(a.querySelectorAll<HTMLElement>(".tl-talk-s")).filter(el => range.intersectsNode(el)).map(el => Number(el.dataset.k)) : [];
  return touched.length ? touched : [...kept.get(talk)?.get(answer)?.picked ?? []];
}

export interface PickCtx {
  dom: HTMLElement; body: HTMLElement; a: HTMLElement; talk: number; answer: string;
  /** Where what is kept goes, in words (「公式下方」). */
  where?: string;
  insert(text: string): void; quote(text: string): void; copy(text: string): void; say(text: string): void;
}

/** The key line for this answer: the keys, or once something is kept the 「已选 … 插入到 … 预览」 line. */
export function showHint(c: PickCtx) {
  const keys = c.dom.querySelector<HTMLElement>(".tl-talk-roundkeys"), items = itemsOf.get(c.a);
  if (!keys || !items) return;
  const s = pickingOf(c.talk, c.answer);
  pickHint(keys, s.picked.size, { words: keptWords(items, s.picked), where: c.where ?? T("提问处", "the question"), look: () => basket(c, true) });
}

/** "/": a small field in the key line; the light jumps to the next item with these words as you type. */
function find(c: PickCtx, keys: HTMLElement, items: readonly PickItem[]) {
  keys.empty();
  keys.removeClass("is-all");
  const field = keys.createEl("input", { cls: "tl-talk-find", attr: { type: "text", placeholder: T("查找…（Enter 下一处，Esc 关掉）", "Find… (Enter: next, Esc: close)") } });
  const go = (from: number, back = false) => {
    const s = pickingOf(c.talk, c.answer), k = pickFind(items, field.value, from, back);
    field.toggleClass("is-none", !!field.value.trim() && k < 0);
    if (k >= 0 && k !== s.at) { const to = pickTo(s, k); setPicking(c.talk, c.answer, to); showPicking(c.a, to, c.body); c.a.dispatchEvent(new CustomEvent("tl-pick", { bubbles: true, detail: { what: "jump" } })); }
  };
  const close = () => { field.remove(); showHint(c); };
  field.addEventListener("input", () => go(pickingOf(c.talk, c.answer).at));
  field.addEventListener("keydown", e => {
    if (imeKey(e)) return; // an input method is still choosing: its keys are not ours
    if (e.key === "Enter") { const at = pickingOf(c.talk, c.answer).at; go(at + (e.shiftKey ? -1 : 1), e.shiftKey); }
    else if (e.key === "Escape") { c.body.focus({ preventScroll: true }); close(); }
    else { e.stopPropagation(); return; }
    e.preventDefault(); e.stopPropagation();
  });
  field.addEventListener("blur", () => window.setTimeout(() => { if (field.isConnected && field.ownerDocument.activeElement !== field) close(); }, 0));
  field.focus({ preventScroll: true });
}

/**
 * A key while the light is in an answer. "done" = taken care of; "up" / "down" = the light leaves this answer that
 * way (the round before or after is next); "no" = not a key of picking.
 */
export function pickKey(c: PickCtx, e: KeyboardEvent, key: string, plain: boolean): "done" | "up" | "down" | "no" {
  const items = itemsOf.get(c.a) ?? [], keys = c.dom.querySelector<HTMLElement>(".tl-talk-roundkeys");
  if (!items.length) return "no";
  const s = pickingOf(c.talk, c.answer);
  const set = (to: Picking, what: string) => {
    setPicking(c.talk, c.answer, to);
    showPicking(c.a, to, c.body);
    showHint(c);
    if (c.dom.querySelector(".tl-talk-basket")) { basket(c, false); basket(c, true); }
    c.a.dispatchEvent(new CustomEvent("tl-pick", { bubbles: true, detail: { what, el: c.a.querySelector(".tl-talk-s.is-lit") } }));
  };
  // ← → go sentence by sentence and ↑ ↓ by paragraph (spec v0.9): in the terms of tasks/pick.ts up/down is the item
  // before/after and left/right the paragraph
  const arrow: PickDir | undefined = ({ ArrowLeft: "up", ArrowRight: "down", ArrowUp: "left", ArrowDown: "right" } as Record<string, PickDir>)[key];
  // Right after the mouse: the first arrow starts where the mouse let go (that sentence, or with ↑/↓ its paragraph)
  if (arrow && !e.altKey && !e.ctrlKey && !e.metaKey && c.a.hasClass("has-mouse")) {
    dropMouse(c.a);
    set({ at: s.at, picked: s.picked, ...(arrow === "left" || arrow === "right" ? { whole: true } : {}) }, "jump");
    return "done";
  }
  // Space or Enter with words selected by the mouse: the sentences they touch are kept
  if ((key === " " || (key === "Enter" && !e.shiftKey)) && plain && c.a.hasClass("has-mouse")) {
    const range = c.a.ownerDocument.getSelection()?.rangeCount ? c.a.ownerDocument.getSelection()!.getRangeAt(0) : null;
    const touched = range ? Array.from(c.a.querySelectorAll<HTMLElement>(".tl-talk-s")).filter(el => range.intersectsNode(el)).map(el => Number(el.dataset.k)) : [];
    dropMouse(c.a);
    set({ at: s.at, picked: new Set([...s.picked, ...touched]) }, "keep");
    return "done";
  }
  if (arrow && !e.altKey && !e.ctrlKey && !e.metaKey) {
    const vertical = arrow === "up" || arrow === "down";
    if (e.shiftKey && vertical) {
      const to = pickStep(items, s.at, arrow);
      if (to >= 0 && to < items.length) set(pickExtend(s, to), "step");
      return "done";
    }
    const to = pickMove(items, s, arrow);
    if (typeof to === "number") return to < 0 ? "up" : "down";
    set(to, vertical ? "step" : "jump");
    return "done";
  }
  const part = () => selectedIn(c.a) || pickedText(editedItems(c.a, c.talk, c.answer), s, pickOrder(c.talk, c.answer));
  const mod = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey, lower = key.toLowerCase();
  if (mod && lower === "a") { set(pickAll(items, s), "keep"); return "done"; }
  if (mod && lower === "c" && !selectedIn(c.a)) { c.copy(part()); return "done"; }
  if (mod && lower === "f" && keys) { find(c, keys, items); return "done"; }
  if (mod && lower === "z") return restoreItem(draftCtx(c.a, c.talk, c.answer), s.at) ? "done" : "no";
  if (e.altKey && !e.ctrlKey && !e.metaKey && (lower === "q" || e.code === "KeyQ")) { c.quote(part()); return "done"; }
  if (plain && isHelp(key) && keys) { keys.dataset.all = keys.dataset.all === "1" ? "" : "1"; showHint(c); return "done"; }
  // Typing edits the lit sentence (a draft): picking and editing are two states (design baseline 1.0)
  if (key === "F2" || key === "Process" || (plain && key.length === 1 && key !== " ")) {
    startDraft(draftCtx(c.a, c.talk, c.answer), s.at, key.length === 1 ? key : "");
    return key === "Process" ? "no" : "done"; // an input method goes on into the draft
  }
  if (!plain) return "no";
  if (key === " ") { const to = pickToggle(s, items); set(to, to.picked.size < s.picked.size ? "drop" : "keep"); }
  else if (key === "Enter") { const to = pickTake(items, s, !e.shiftKey); set(to, e.shiftKey ? "drop" : "keep"); }
  // Tab writes: words selected by the mouse, else what is kept (in the order of the answer), else the lit one
  else if (key === "Tab" && !e.shiftKey) { basket(c, false); c.insert(part()); }
  else if (key === "Escape" && c.dom.querySelector(".tl-talk-basket")) basket(c, false);
  else if (key === "Escape" && keys?.dataset.all === "1") { keys.dataset.all = ""; showHint(c); }
  else return "no";
  return "done";
}
