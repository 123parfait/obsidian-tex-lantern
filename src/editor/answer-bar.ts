// Stage 3 S9: the selection toolbar on an AI answer (design baseline 1.0, "选中就地改"; order text → tables → AI
// answers → formulas, formulas in 0.5.4). Words of an answer selected with the mouse, or by a long press on a phone:
// a small bar right above them, the same look as the bar in the note. ✦ = asks AI (only when you press it).
// A selection that lies wholly inside a formula gets no bar (its own bar comes with formula editing).
import { T } from "../i18n";

export interface AnswerBarActs {
  insert(text: string): void;
  quote(text: string): void;
  copy(text: string): void;
  /** A follow-up about these words: `ask` is the question, the words go along as its quote. */
  ask(ask: string, words: string): void;
  /** ✦ Rewrite: the words as a quote and the line to ask in started with "rewrite", for you to say how (nothing is sent yet). */
  rewrite(words: string): void;
  /** Ignore the sentences touched (on), or take them back (off): only in what goes into the note, the answer stays. */
  ignore(on: boolean): void;
}

const IN_MATH = ".math, mjx-container, .katex, .katex-display, .math-block";

/**
 * The bar for these words, put in `row` (the round) right above the selection; none when nothing fits. Five buttons
 * at most (design baseline: the rest under ⋯). `ignored` = every sentence touched is ignored already.
 */
export function answerBar(row: HTMLElement, a: HTMLElement, words: string, acts: AnswerBarActs, ignored = false): HTMLElement | null {
  row.querySelector(".tl-talk-abar")?.remove();
  const sel = a.ownerDocument.getSelection();
  if (!words.trim() || !sel?.rangeCount || sel.isCollapsed) return null;
  const inMath = (n: Node | null) => !!(n && (n.nodeType === 1 ? (n as Element) : n.parentElement)?.closest(IN_MATH));
  if (inMath(sel.anchorNode) && inMath(sel.focusNode)) return null;
  const r = sel.getRangeAt(0).getBoundingClientRect(), box = row.getBoundingClientRect();
  const bar = row.createSpan({ cls: "tl-talk-abar tl-selbar-row" });
  // above the words; below them when there is no room above (the first line of a column)
  const below = r.top - box.top < 40;
  bar.toggleClass("is-below", below);
  const x = Math.round((r.left + r.right) / 2 - box.left);
  bar.setCssProps({ "--tl-abar-x": `${x}px`, "--tl-abar-y": `${Math.round(below ? r.bottom - box.top + 4 : r.top - box.top - 4)}px` });
  // kept inside the round, whatever the place of the words
  const clamp = () => window.requestAnimationFrame(() => {
    const w = bar.offsetWidth;
    if (w) bar.setCssProps({ "--tl-abar-x": `${Math.max(w / 2, Math.min(box.width - w / 2, x))}px` });
  });
  clamp();
  const btn = (text: string, title: string, run: () => void, ai = false, before?: HTMLElement) => {
    const b = createEl("button", { cls: "tl-selbar-btn" + (ai ? " is-ai" : ""), text, attr: { "aria-label": title } });
    bar.insertBefore(b, before ?? null);
    // pressed without taking the selection away, and the bar goes once used
    b.addEventListener("pointerdown", e => e.preventDefault());
    b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); bar.remove(); run(); });
    return b;
  };
  btn(T("插入正文", "Put into note"), T("只把选中的这部分放进笔记", "Put only the selected part into the note"), () => acts.insert(words));
  btn(T("引用", "Quote"), T("放到下一个追问上", "Put it on the next question"), () => acts.quote(words));
  btn(T("✦ 改写", "✦ Rewrite"), T("引用这部分，在追问里写怎么改（按 Enter 才发给 AI）", "Quote this part and say how to rewrite it in the follow-up (sent to AI only when you press Enter)"), () => acts.rewrite(words), true);
  btn(T("✦ 解释", "✦ Explain"), T("问 AI：解释这部分（会发给 AI）", "Ask AI to explain this part (sent to AI)"), () => acts.ask(T("解释一下这部分。", "Explain this part."), words), true);
  if (ignored) btn(T("恢复这句", "Bring back"), T("插入正文时重新带上它", "Put it in again with the rest"), () => acts.ignore(false));
  else btn(T("忽略这句", "Ignore"), T("插入正文时不带这句；回答本身不变，选中它可以恢复", "Leave it out when putting into the note; the answer stays as it was, select it to bring it back"), () => acts.ignore(true));
  // the rest under ⋯: it opens in the same bar, the selection stays
  const more = bar.createEl("button", { cls: "tl-selbar-btn tl-abar-more", text: "⋯", attr: { "aria-label": T("更多", "More") } });
  more.addEventListener("pointerdown", e => e.preventDefault());
  more.addEventListener("click", e => {
    e.preventDefault(); e.stopPropagation();
    btn(T("复制", "Copy"), T("复制选中的部分", "Copy the selected part"), () => acts.copy(words), false, more);
    btn(T("✦ 说简单点", "✦ Simpler"), T("问 AI：用更简单的话说这部分（会发给 AI）", "Ask AI to say this part more simply (sent to AI)"), () => acts.ask(T("用更简单的话再说一遍这部分。", "Say this part again in simpler words."), words), true, more);
    more.remove();
    clamp();
  });
  return bar;
}

/** ✦ Rewrite, after the words went on as a quote: the line to ask in starts with "rewrite", for you to say how (Enter sends). */
export function rewriteLine(dom: HTMLElement) {
  const input = dom.querySelector<HTMLTextAreaElement>(".tl-talk-input");
  if (!input) return;
  if (!input.value.trim()) { input.value = T("改写这部分：", "Rewrite this part: "); input.dispatchEvent(new Event("input")); }
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}
