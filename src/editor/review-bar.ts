// How a rewrite of selected text looks in your text (editor/review.ts): the new words beside the old ones, and what to
// know about its numbers (said behind it, editor/answer-line.ts). Drawn on screen only, never in the note.
import { WidgetType } from "@codemirror/view";
import { T } from "../i18n";
import { SOURCE_LINKS, readLink } from "../papers/link";
import type { Hunk, Rewrite } from "./review-hunks";
import { canRenderPreview, renderPreviewInto } from "./widget";

/** The new words of a change. A click puts your words back, and another click the new ones (`data-tl-rv`: which change). */
export class NewWords extends WidgetType {
  constructor(readonly text: string, readonly cls: string, readonly i: number) { super(); }
  eq(o: NewWords) { return o.text === this.text && o.cls === this.cls && o.i === this.i; }
  toDOM() {
    const el = createSpan({ cls: "tl-rv-new " + this.cls, attr: { "data-tl-rv": String(this.i) } });
    if (/\$[^$]+\$/.test(this.text) && canRenderPreview()) { el.addClass("is-drawn"); void renderPreviewInto(el, { md: this.text }); } else el.setText(this.text.replace(SOURCE_LINKS(), m => { const f = readLink(m); return f?.words || m; }).replace(/\[\[[^\]|\n]+\|([^\]\n]+)\]\]/g, "$1")); // (its address is long, and says nothing to you)
    return el;
  }
  ignoreEvent() { return false; }
}

const short = (s: string) => { const x = s.trim().replace(/\s+/g, " "); return x.length > 14 ? x.slice(0, 13) + "…" : x; };
/** What AI did to numbers you did not ask it to change. */
function oddWords(h: Hunk): string {
  const { gone, came } = h.odd!, list = (l: string[]) => l.slice(0, 3).join(T("、", ", ")) + (l.length > 3 ? "…" : "");
  if (gone.length && came.length) return T(`${list(gone)} 变成了 ${list(came)}`, `${list(gone)} became ${list(came)}`);
  if (came.length) return T(`多了 ${list(came)}`, `${list(came)} added`);
  return gone.length ? T(`少了 ${list(gone)}`, `${list(gone)} left out`) : T(`「${short(h.old)}」变成了「${short(h.insert)}」`, `“${short(h.old)}” became “${short(h.insert)}”`);
}
/** What is said beside the keys: warn = numbers changed that you did not ask for; plain = the unit you asked for, not worked out. */
export function rewriteSays(r: Rewrite, off: readonly number[]): { warn: string; plain: string } {
  const odd = r.hunks.filter((h, i) => h.odd && !off.includes(i)), n = odd.length;
  return {
    warn: n ? odd.slice(0, 2).map(oddWords).join(T("；", "; ")) + (n > 2 ? T(` 等 ${n} 处`, ` and ${n - 2} more`) : "") + T("，你没让它改", ": you did not ask for that") : "",
    plain: r.slip ? T("只换了单位，数值没换算", "only the unit changed, the numbers are the same") : "",
  };
}
