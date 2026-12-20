// Lantern picking: taking parts of an answer with the keyboard alone. In the answers of an open discussion box one
// item is lit at a time (a sentence, or a whole formula, table, code block, list item, quote or heading):
//   ↑ ↓ the item before / after     ← → by paragraph     Space keep it or let it go (the light stays)
//   (h j k l move like the arrow keys)
//   Shift+↑ ↓ keep a stretch        A keep all / none    / find words     Tab look at what is kept
//   Enter puts what is kept into the note, in the order of the answer (nothing kept: the lit item alone)
// The light and what is kept are two things: moving never loses what you kept, and both are remembered when you
// leave and come back. Every key acts at once: nothing waits for an animation. What is drawn here is only classes
// on the items; the rules themselves are in tasks/pick.ts.
import { T } from "../i18n";
import { PickDir, PickItem, Picking, litOf, joinPicked, pickAll, pickExtend, pickFind, pickItems, pickMove, pickStep, pickTo, pickToggle, pickedText } from "../tasks/pick";
import { imeKey } from "./ime";
import { canRenderPreview, renderPreviewInto } from "./widget";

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
/** How many items of this answer are kept. */
export const keptCount = (talk: number, answer: string) => kept.get(talk)?.get(answer)?.picked.size ?? 0;
/** What was kept went into the note: nothing is kept any more (the light stays where it was). */
export function clearKept(talk: number, answer: string) { const s = kept.get(talk)?.get(answer); if (s) setPicking(talk, answer, { at: s.at, picked: new Set() }); }

/** A sentence drawn alone must not turn into a list, a heading or a quote because of how it happens to begin ("3. Then…"). */
export const plainStart = (md: string) => md.replace(/^(\d{1,9})([.)])(\s)/, "$1\\$2$3").replace(/^([-+*>]|#{1,6})(\s)/, "\\$1$2");

/** An answer, item by item, each rendered as the note would show it. Sentences of one paragraph run on in one line. */
export function drawItems(a: HTMLElement, answer: string, talk: number) {
  const items = pickItems(answer);
  itemsOf.set(a, items);
  let p: HTMLElement | null = null, para = -1;
  items.forEach((it, k) => {
    if (!p || it.para !== para) { p = a.createDiv({ cls: "tl-talk-p" }); para = it.para; }
    const el = it.whole ? p.createDiv({ cls: "tl-talk-s is-whole" }) : p.createSpan({ cls: "tl-talk-s" });
    el.dataset.k = String(k);
    const md = it.src.trim();
    if (canRenderPreview()) { renderPreviewInto(el, { md: it.whole ? md : plainStart(md) }); if (el.parentElement !== p) { p.appendChild(el); el.setText(md); } }
    else el.setText(md);
    if (!it.whole && /\s$/.test(it.src) && items[k + 1]?.para === para) p.appendText(" ");
  });
  showPicking(a, pickingOf(talk, answer));
}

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
  return s?.picked.size && items ? joinPicked(items, s.picked) : "";
}

const KEYS = () => T("↑↓ 句 · ←→ 段 · Space 留下 · Enter 插入 · Q 引用 · / 查找 · ? 全部按键", "↑↓ sentence · ←→ paragraph · Space keep · Enter put in · Q quote · / find · ? all keys");
const KEYS_KEPT = (n: number) => T(`已留 ${n} 项 · Enter 插入 · Tab 先看看 · Space 取消这句 · Esc 回输入行`, `${n} kept · Enter put in · Tab look first · Space let go · Esc back to the line`);
const KEYS_ALL = () => [
  T("↑ ↓  上一句 / 下一句（公式、表格、代码块、列表项整块算一项）", "↑ ↓  the sentence before / after (a formula, table, code block or list item is one item)"),
  T("← →  整段亮起，再按到上一段 / 下一段；整段时 Space 留下整段，↑ ↓ 回到一句一句（h j k l 也当方向键用）", "← →  light the whole paragraph, again for the one before / after; then Space keeps all of it, ↑ ↓ go back to sentences (h j k l work as arrow keys too)"),
  T("Space  留下亮着的这句，再按一次取消", "Space  keep the lit one; once more lets it go"),
  T("Shift+↑ ↓  连着留下一串", "Shift+↑ ↓  keep a stretch"),
  T("A  这一轮全留下 / 全不留", "A  keep all of this round / none"),
  T("/  查找（Enter 下一处，Esc 关掉）", "/  find (Enter: next, Esc: close)"),
  T("Tab  看看留下了什么", "Tab  look at what is kept"),
  T("Enter  把留下的按原文顺序插入正文（什么都没留：只插入亮着的这句）", "Enter  put what is kept into the note, in the order of the answer (nothing kept: the lit one alone)"),
  T("C 复制 · Q 引用追问（留下的，或亮着的这句）", "C copy · Q quote in your next question (what is kept, or the lit one)"),
  T("Esc  回输入行（留下的和位置都记着）", "Esc  back to the line (what is kept and the place are remembered)")].join("\n");

/** What the key line under the answers says. */
export function pickHint(keys: HTMLElement, n: number) {
  if (keys.querySelector(".tl-talk-find")) return;
  keys.toggleClass("is-all", keys.dataset.all === "1");
  keys.setText(keys.dataset.all === "1" ? KEYS_ALL() : n ? KEYS_KEPT(n) : KEYS());
}

export interface PickCtx {
  dom: HTMLElement; body: HTMLElement; a: HTMLElement; talk: number; answer: string;
  insert(text: string): void; quote(text: string): void; copy(text: string): void; say(text: string): void;
}

/** What you kept, shown as it will go into the note (Tab; Tab again closes it). */
function basket(c: PickCtx, s: Picking, items: readonly PickItem[], show: boolean) {
  const old = c.dom.querySelector(".tl-talk-basket");
  old?.remove();
  if (!show || old) return;
  const box = createDiv({ cls: "tl-talk-basket" });
  box.createDiv({ cls: "tl-talk-basket-head", text: T(`将插入这 ${s.picked.size} 项（按原文顺序）· Enter 插入 · Tab 收起`, `These ${s.picked.size} go in (in the order of the answer) · Enter put in · Tab close`) });
  const text = box.createDiv({ cls: "tl-talk-basket-text" }), md = joinPicked(items, s.picked);
  if (canRenderPreview()) { renderPreviewInto(text, { md }); if (text.parentElement !== box) { box.appendChild(text); text.setText(md); } } else text.setText(md);
  c.body.insertAdjacentElement("afterend", box);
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
  const close = () => { field.remove(); pickHint(keys, pickingOf(c.talk, c.answer).picked.size); };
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
    if (keys) pickHint(keys, to.picked.size);
    if (c.dom.querySelector(".tl-talk-basket")) { basket(c, to, items, false); if (to.picked.size) basket(c, to, items, true); }
    c.a.dispatchEvent(new CustomEvent("tl-pick", { bubbles: true, detail: { what, el: c.a.querySelector(".tl-talk-s.is-lit") } }));
  };
  const arrow: PickDir | undefined = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as Record<string, PickDir>)[key];
  // Right after the mouse: the first arrow starts where the mouse let go (that sentence, or with ←/→ its paragraph)
  if (arrow && !e.altKey && !e.ctrlKey && !e.metaKey && c.a.hasClass("has-mouse")) {
    dropMouse(c.a);
    set({ at: s.at, picked: s.picked, ...(arrow === "left" || arrow === "right" ? { whole: true } : {}) }, "jump");
    return "done";
  }
  // Space with words selected by the mouse: the sentences they touch are kept
  if (key === " " && plain && c.a.hasClass("has-mouse")) {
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
  if (!plain) return "no";
  const part = () => selectedIn(c.a) || pickedText(items, s);
  if (key === " ") { const to = pickToggle(s, items); set(to, to.picked.size < s.picked.size ? "drop" : "keep"); }
  else if (key === "a") set(pickAll(items, s), "keep");
  else if (key === "Enter") c.insert(part());
  else if (key === "c") c.copy(part());
  else if (key === "q") c.quote(part());
  else if (key === "/" && keys) find(c, keys, items);
  else if (key === "?" && keys) { keys.dataset.all = keys.dataset.all === "1" ? "" : "1"; pickHint(keys, s.picked.size); }
  else if (key === "Tab") {
    // With words selected by the mouse, Tab puts just those in; else it shows what is kept
    const sel = selectedIn(c.a);
    if (sel) c.insert(sel);
    else if (s.picked.size) basket(c, s, items, true);
    else c.say(T("还没留下什么：按 Space 留下亮着的这句", "Nothing kept yet: Space keeps the lit one"));
  }
  else if (key === "Escape" && c.dom.querySelector(".tl-talk-basket")) basket(c, s, items, false);
  else if (key === "Escape" && keys?.dataset.all === "1") { keys.dataset.all = ""; pickHint(keys, s.picked.size); }
  else return "no";
  return "done";
}
