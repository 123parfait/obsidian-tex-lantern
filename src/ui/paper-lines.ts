// The lines of a card that is read once more (0.5.5, user 12-28: nothing it said may be lost): what stays, what is new,
// and what does not hold any more. Only you take a line off; until 保存 nothing is written.
import { T } from "../i18n";
import type { Quote } from "../papers/check";
import { type Line, type Lines, quotesOf, ROWS } from "../papers/merge";

/** 「原来的 9 条都留着，新加 3 条」 */
export function countLines(all: Lines): HTMLElement {
  const lines = ROWS.flatMap(r => all[r]).filter(x => !x.off), n = lines.filter(x => x.is === "new").length, old = lines.length - n, lost = lines.filter(x => x.is === "lost").length;
  const el = createDiv({ cls: "tl-paper-foot tl-many-top" });
  el.createSpan({ text: T(`原来的 ${old} 条留着，${n ? `新加 ${n} 条` : "这次没有读到新的内容"}`, `${old} lines stay, ${n ? `${n} new` : "nothing new was found this time"}`) });
  const beside = lines.filter(x => x.both && !x.swap).length;
  if (beside) el.createSpan({ cls: "tl-paper-sub", text: T(`有 ${beside} 条和原来的数字一样，列在旁边由你选，不选就不加`, `${beside} with the same numbers as an old line stand beside it: yours to choose, else not added`) });
  if (lost) el.createSpan({ cls: "tl-many-like", text: T(`有 ${lost} 条在原文里没找到依据，去不去掉由你定`, `${lost} of them could not be found in the document: yours to keep or take off`) });
  return el;
}

/** One part of the card; every choice in it is drawn anew by `again`. */
export function drawLines(to: HTMLElement, lines: Line[], quote: (to: HTMLElement, q: Quote) => void, again: () => void) {
  for (const x of lines) {
    const row = to.createDiv({ cls: "tl-line" + (x.off ? " is-off" : "") }), now = x.swap && x.now ? x.now : x;
    const act = (text: string, run: () => void) => row.createEl("button", { cls: "tl-paper-more", text, attr: { type: "button" } }).addEventListener("click", () => { run(); again(); });
    if (x.is === "new") row.createSpan({ cls: "tl-line-new", text: T("新", "new") });
    row.createSpan({ cls: "tl-line-say", text: now.say });
    if (x.is === "yours") row.createSpan({ cls: "tl-paper-sub", text: T("你改过，原样留着", "changed by you, stays as it is") });
    if (x.is === "lost" && !x.off) row.createSpan({ cls: "tl-many-like", text: T("原文里没找到依据", "not found in the document") });
    if (x.is === "new" || x.is === "lost") act(x.off ? T("留着", "Keep it") : T("去掉", "Take it off"), () => { x.off = x.off ? undefined : true; });
    const shown = x.off ? [] : x.is === "new" || x.swap ? now.quotes : x.now ? quotesOf(x) : [];
    for (const q of shown) quote(to, q);
    if (x.now && !x.off) {
      const other = to.createDiv({ cls: "tl-line-now" });
      other.createSpan({ text: (x.swap ? T("原来写的：", "Before: ") : T("这次读到：", "This time: ")) + (x.swap ? x.say : x.now.say) });
      const b = other.createEl("button", { cls: "tl-paper-more", text: x.swap ? T("换回原来的", "Back to it") : T("换成这句", "Take this one"), attr: { type: "button" } });
      b.addEventListener("click", () => { x.swap = x.swap ? undefined : true; again(); });
      if (x.both && !x.swap) other.createEl("button", { cls: "tl-paper-more", text: T("两条都留", "Keep both"), attr: { type: "button" } }).addEventListener("click", () => { lines.push({ ...x.now!, is: "new" }); x.now = undefined; again(); });
      // (what each of the two rests on: without it nobody can tell which is truer, user 12-29)
      const its = x.swap ? quotesOf(x) : x.now.quotes, more = its.filter(q => !shown.some(s => s.text === q.text));
      for (const q of more) quote(to, q);
      if (its.length && !more.length) other.createSpan({ cls: "tl-paper-sub", text: T("（同一句原文）", " (the same sentence)") });
    }
  }
}
