// Under AI's 「还缺：…」 (「笔记范围」 layer 2, user 12-22): what was found for it on this computer outside the range you
// chose, and whether AI may read it: the chip of the request box (「＋ 带上「X」再答」: one click and AI goes on), 先看看
// (opens that note there, in a new tab), 不带，直接答, and 「这个笔记库以后都不用问」.
// Keys: ↑ from the empty line to ask in, ← → from one to the other, Enter does it, Esc (or ↓) back to the line.
import { T } from "../i18n";
import { readSource } from "./source-rows";
import type { TalkBlockHost } from "./talk-block";

/** The offer in a word, to see whether the box has to be drawn again ("" = none). */
export function needKey(host: TalkBlockHost, talk: number): string {
  const o = host.needOffer?.(talk);
  return o ? [o.words, ...o.parts.map(p => p.path + "#" + p.heading)].join("|") : "";
}

/** Onto the first of its buttons (false = there is no card). */
export function intoNeed(dom: HTMLElement): boolean {
  const b = dom.querySelector<HTMLElement>(".tl-talk-need button");
  b?.focus();
  return !!b;
}

export function needCard(host: TalkBlockHost, talk: number, row: HTMLElement, dom: HTMLElement) {
  const o = host.needOffer?.(talk), p = o?.parts[0];
  if (!o || !p) return;
  const card = row.createDiv({ cls: "tl-talk-need" });
  const toLine = () => dom.querySelector<HTMLElement>(".tl-talk-input")?.focus({ preventScroll: true });
  const button = (cls: string, text: string, run: () => void, stay = false) => {
    const b = card.createEl("button", { cls, text });
    b.addEventListener("mousedown", e => e.preventDefault());
    // chosen with the keys: they are in the line again, as this card goes (先看看: that note has them)
    b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); if (!stay && b.ownerDocument.activeElement === b) toLine(); run(); });
  };
  card.addEventListener("keydown", e => {
    if (e.isComposing) return;
    const all = Array.from(card.querySelectorAll("button")), at = all.findIndex(b => b === card.ownerDocument.activeElement);
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") all[Math.max(0, Math.min(all.length - 1, at + (e.key === "ArrowLeft" ? -1 : 1)))]?.focus();
    else if (e.key === "Escape" || e.key === "ArrowDown" || e.key === "Tab") toLine();
    else if (e.key === "ArrowUp") dom.querySelector<HTMLElement>(".tl-talk-body")?.focus({ preventScroll: true });
    else if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.stopPropagation(); return; } // the button's own
    e.preventDefault(); e.stopPropagation();
  });
  button("tl-found-chip is-off", T(`＋ 带上「${p.name}」再答`, `+ Add “${p.name}” and answer`), () => host.needAct?.(talk, true));
  card.createSpan({ cls: "tl-talk-need-say", text: [p.where, p.heading, T(`${p.size} 字`, `${p.size} characters`)].filter(Boolean).join(" · ") });
  button("tl-talk-need-b", T("先看看", "Look at it"), () => { host.sources?.open(readSource(p)); }, true);
  button("tl-talk-need-b", T("不带，直接答", "Answer without it"), () => host.needAct?.(talk, false));
  if (o.never) button("tl-found-never", T("这个笔记库以后都不用问", "Never ask again in this vault"), () => host.needAct?.(talk, "never"));
}
