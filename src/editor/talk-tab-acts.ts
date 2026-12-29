// The buttons under an answer when its discussion is open in a tab (stage 3 S7, ui/talk-tab.ts): one column to read,
// so every round shows; the chosen round carries the main ones.
import { T } from "../i18n";
import type { TalkView } from "../services/task-talks";
import type { TalkBlockHost } from "./talk-block";
import { tap } from "./talk-block";
import { pinButton } from "./talk-fold";
import { type ReviewCtx, reviewButton } from "./review-rows";
import { chosenPart, keptCount, selectedIn } from "./talk-pick";

type Round = TalkView["rounds"][number];

export interface TabActCtx {
  dom: HTMLElement;
  body: HTMLElement;
  talk: number;
  host: TalkBlockHost;
  quote(text: string): void;
  /** Put the round (or only `text` of it) into the note. */
  insert(text?: string): void;
  copy(text: string): void;
  /** 「复核」 of this round (none = it cannot be looked at). */
  review?: ReviewCtx;
}

/**
 * Under an answer in a tab (S7, one column to read): 摘选 (pick sentences with the keys) · 引用 · ⋯ · 插入正文 on the
 * chosen round; 引用 · ⋯ on the others (⋯ has the rest, and 摘选 there makes that round the chosen one).
 */
export function tabActions(c: TabActCtx, row: HTMLElement, a: HTMLElement, i: number, r: Round): () => void {
  const picked = !!r.shown, btn = (cls: string, text: string, run: () => void) => tap(row.createEl("button", { cls, text }), run);
  if (picked) btn("tl-talk-pickgo", T("摘选", "Pick"), () => c.body.focus({ preventScroll: true }));
  btn("tl-tab-quote", T("引用", "Quote"), () => c.quote(chosenPart(a, c.talk, r.answer) || r.answer));
  pinButton(c, row, i, !!r.pin);
  const looked = c.review ? reviewButton(row, c.review) : () => {};
  btn("tl-talk-more-acts", "⋯", () => {
    const items: [string, () => void][] = [[T("复制", "Copy"), () => c.copy(chosenPart(a, c.talk, r.answer) || r.answer)]];
    if (!picked) items.push([T("在这一轮摘选", "Pick in this round"), () => c.host.pick(c.talk, i)], [c.dom.dataset.putWord ?? T("插入正文", "Put into note"), () => c.insert()]);
    const menu = row.createDiv({ cls: "tl-talk-menu" });
    for (const [t, run] of items) tap(menu.createDiv({ cls: "tl-talk-menu-item", text: t }), () => { menu.remove(); run(); });
    window.setTimeout(() => row.ownerDocument.addEventListener("pointerdown", e => { if (!menu.contains(e.target as Node)) menu.remove(); }, { once: true }), 0);
  });
  if (picked) btn("tl-talk-insert is-main", c.dom.dataset.putWord ?? T("插入正文", "Put into note"), () => c.insert(chosenPart(a, c.talk, r.answer)));
  return () => { row.toggleClass("has-sel", !!selectedIn(a) || keptCount(c.talk, r.answer) > 0); looked(); };
}
