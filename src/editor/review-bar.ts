// What 逐处审阅 shows (editor/review.ts): the new words in the text, and one quiet bar above the note. The bar says
// where you are and how many 重要变化 are left ("有 2 处重要变化，请核对", orange only means look at it, not wrong);
// its words are buttons too (a mouse, a phone). Drawn on screen only: nothing of it is in the note.
import { type EditorView, type Panel, WidgetType, showPanel } from "@codemirror/view";
import { platform } from "../platform";
import { T } from "../i18n";
import { type Review, reviewCounts, reviewField } from "./review";

export type BarAct = "prev" | "next" | "take" | "keep" | "all" | "end" | number;

/** The new words of a change, at its place. Clicking one makes it the change you are on. */
export class NewWords extends WidgetType {
  constructor(readonly text: string, readonly cls: string, readonly i: number) { super(); }
  eq(o: NewWords) { return o.text === this.text && o.cls === this.cls && o.i === this.i; }
  toDOM() {
    const el = createSpan({ cls: "tl-rv-new " + this.cls, text: this.text, attr: { "data-tl-rv": String(this.i) } });
    if (!this.text) el.addClass("is-empty");
    // a mouse resting on a change: 保留原文 / 接受 right there (not on a change already taken)
    if (!this.cls.includes("is-taken") && !platform.touch) {
      const acts = el.createSpan({ cls: "tl-rv-acts" });
      acts.createSpan({ cls: "tl-rv-act", text: T("保留原文", "Keep mine"), attr: { "data-tl-rv-do": "keep" } });
      acts.createSpan({ cls: "tl-rv-act is-take", text: T("接受", "Take"), attr: { "data-tl-rv-do": "take" } });
    }
    return el;
  }
  ignoreEvent() { return false; }
}

const WHY: Record<string, () => string> = { 待查: () => T("AI 写的数字在笔记里找不到", "a number of AI’s that is in none of your notes"), 数字: () => T("数字", "a number"), 单位: () => T("单位", "a unit"), 公式: () => T("公式", "a formula"), 引用: () => T("引用", "a reference"), 否定: () => T("否定", "a no/not"), 比较: () => T("比较", "a comparison") };

/** 看对照 is on (until you turn it off): under the bar, the sentence of the change you are on, before and after. */
let comparing = false;

/** The sentence around change `h` of the passage: as it is, and with the change taken. */
export function sentenceOf(text: string, from: number, to: number, insert: string): { before: [string, string, string]; after: [string, string, string] } {
  let a = from, b = to;
  while (a > 0 && !/[。！？.!?\n]/.test(text[a - 1])) a--;
  while (b < text.length && !/[。！？.!?\n]/.test(text[b])) b++;
  if (b < text.length && text[b] !== "\n") b++;
  const head = text.slice(a, from).trimStart(), tail = text.slice(to, b).trimEnd();
  return { before: [head, text.slice(from, to), tail], after: [head, insert, tail] };
}

function compareCard(dom: HTMLElement, r: Review, doc: (from: number, to: number) => string) {
  const h = r.hunks[r.at];
  if (!h || r.whole) return;
  const s = sentenceOf(doc(r.from, r.to), h.from - r.from, h.to - r.from, h.insert);
  const card = dom.createDiv({ cls: "tl-rv-compare" });
  const side = (k: string, parts: [string, string, string], cls: string) => {
    const el = card.createDiv({ cls: "tl-rv-side" });
    el.createDiv({ cls: "tl-rv-side-k", text: k });
    const t = el.createDiv({ cls: "tl-rv-side-t" });
    t.appendText(parts[0]); t.createSpan({ cls, text: parts[1] || "∅" }); t.appendText(parts[2]);
  };
  side(T("原文", "Original"), s.before, "tl-rv-old");
  side(T("修改后", "Changed"), s.after, h.why.length ? "tl-rv-imp-w" : "tl-rv-ins");
}

function fill(dom: HTMLElement, r: Review, act: (a: BarAct) => void, doc: (from: number, to: number) => string = () => "") {
  dom.empty();
  const c = reviewCounts(r), h = r.hunks[r.at];
  dom.createSpan({ cls: "tl-rv-title", text: T("逐处审阅", "Review changes") });
  // Nothing is written before the review ends (real-device test 12-23: a first Tab was taken for "done")
  dom.createSpan({ cls: "tl-rv-note", text: T("原文还没改", "not written yet") });
  dom.createSpan({ cls: "tl-rv-count", text: r.whole ? T("整段对照", "whole paragraph") : `${c.at} / ${c.n}` });
  if (r.versions.length > 1) dom.createSpan({ cls: "tl-rv-ver", text: T(`第 ${r.v + 1}/${r.versions.length} 版`, `version ${r.v + 1}/${r.versions.length}`) });
  if (c.important) dom.createSpan({ cls: "tl-rv-imp", text: T(`有 ${c.important} 处重要变化，请核对`, `${c.important} important change${c.important > 1 ? "s" : ""}: please check`) });
  if (h?.why.length && h.d === 0) dom.createSpan({ cls: "tl-rv-why", text: T("这一处：", "here: ") + h.why.map(w => WHY[w]?.() ?? w).join(T("、", ", ")) });
  if (c.stale) dom.createSpan({ cls: "tl-rv-stale", text: T(`${c.stale} 处原文已变，已停用`, `${c.stale} stopped: the text changed`) });
  if (r.say) dom.createSpan({ cls: "tl-rv-say", text: r.say });
  dom.createSpan({ cls: "tl-rv-gap" });
  const b = (cls: string, text: string, a: BarAct, label: string) => {
    const el = dom.createSpan({ cls: "tl-rv-b " + cls, text, attr: { role: "button", "aria-label": label } });
    el.addEventListener("mousedown", e => { e.preventDefault(); e.stopPropagation(); act(a); });
  };
  const keys = !platform.touch;
  b("is-prev", "←", "prev", T("上一处", "Previous"));
  b("is-next", "→", "next", T("下一处", "Next"));
  b("is-take", keys ? T("接受 Enter", "Take Enter") : T("接受", "Take"), "take", T("接受这一处", "Take this change"));
  b("is-keep", keys ? T("保留原文 ⇧Enter", "Keep mine ⇧Enter") : T("保留原文", "Keep mine"), "keep", T("这一处保留原文", "Keep your words here"));
  b("is-all", keys ? T("全部接受 Tab", "Take all Tab") : T("全部接受", "Take all"), "all", T("接受剩下的全部", "Take all the rest"));
  b("is-end", keys ? T("结束 Esc", "Done Esc") : T("结束", "Done"), "end", T("结束：已接受的留下", "Done: what you took stays"));
  if (!r.whole) {
    const cmp = dom.createSpan({ cls: "tl-rv-b is-compare" + (comparing ? " is-on" : ""), text: T("看对照", "Compare"), attr: { role: "button", "aria-label": T("这一句改前改后并排看（再点一下收起）", "This sentence before and after (click again to hide)") } });
    cmp.addEventListener("mousedown", e => { e.preventDefault(); e.stopPropagation(); comparing = !comparing; fill(dom, r, act, doc); });
    if (comparing) compareCard(dom, r, doc);
  }
}

/** The bar above the note while a review is open. */
export function reviewBar(act: (view: EditorView, a: BarAct) => void) {
  return showPanel.from(reviewField, r => (r ? (view: EditorView): Panel => {
    const dom = createDiv({ cls: "tl-rv-bar" });
    fill(dom, r, a => act(view, a), (a, b) => view.state.sliceDoc(a, b));
    return { dom, top: true, update(u) { const n = u.state.field(reviewField, false); if (n && (u.docChanged || n !== u.startState.field(reviewField, false))) fill(dom, n, a => act(view, a), (a, b) => u.state.sliceDoc(a, b)); } };
  } : null));
}
