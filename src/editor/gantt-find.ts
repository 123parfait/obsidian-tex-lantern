// From a drawn progress chart to its code (0.5.5 灯笺 ⑨): which bar is under the pointer; and the small button that
// offers to move the later ones along.
import type { EditorView } from "@codemirror/view";
import { type Gantt, later, moveWithLater, readGantt } from "../core/gantt";
import { T } from "../i18n";
import { type CodeBlock, drawnBlock, mermaidAt } from "./chart-place";

export interface Hit { block: CodeBlock; g: Gantt; i: number; bar: SVGGElement; svg: SVGSVGElement; /** A day's width on the screen. */ day: number }
const OFFER = 7000;
const plain = (s: string) => s.replace(/\s+/g, "");

export function barAt(view: EditorView, el: Element): Hit | null {
  const bar = el.closest?.<SVGGElement>("svg.pele-gantt g.pele-task"), svg = bar?.closest("svg"), d = bar && drawnBlock(view, bar);
  const block = d && mermaidAt(view.state.doc, d.line), g = block && readGantt(block.code);
  if (!bar || !svg || !g) return null;
  const bars = Array.from(svg.querySelectorAll("g.pele-task")), i = bars.indexOf(bar);
  // the drawing must be of this code: as many bars, with these names
  if (bars.length !== g.tasks.length || plain(bar.querySelector("text")?.textContent ?? "") !== plain(g.tasks[i].name)) return null;
  const day = Math.max(...g.tasks.map((t, k) => (t.end > t.start ? (bars[k].querySelector("rect")?.getBoundingClientRect().width ?? 0) / (t.end - t.start) : 0)));
  return day > 0 ? { block, g, i, bar, svg, day } : null;
}

/** 「后面的也往后 14 天」: worked out from the chart as it was, so what was "after" a bar stays so. Goes by itself.
 *  `r`: where the drawing stood (it is drawn anew after a change). */
export function offerLater(view: EditorView, h: Hit, start: number, end: number, r: DOMRect, write: (code: string) => void): { gone(): void } | null {
  const by = end - h.g.tasks[h.i].end, n = Math.abs(by), s = n > 1 ? "s" : "", win = view.dom.ownerDocument.defaultView ?? window;
  if (!by || !later(h.g, h.i).length) return null;
  const all = moveWithLater(h.g, h.i, start, end), o = view.dom.getBoundingClientRect();
  const b = view.dom.createEl("button", { cls: "tl-gantt-offer", text: by > 0 ? T(`后面的也往后 ${n} 天`, `Move the later ones ${n} day${s} too`) : T(`后面的也往前 ${n} 天`, `Move the later ones ${n} day${s} back too`) });
  b.setCssProps({ "--tl-x": `${o.right - r.right}px`, "--tl-y": `${r.bottom - o.top + 4}px` });
  let timer = 0;
  const gone = () => { win.clearTimeout(timer); b.remove(); view.scrollDOM.removeEventListener("scroll", gone); };
  const wait = () => { win.clearTimeout(timer); timer = win.setTimeout(gone, OFFER); };
  b.addEventListener("mousedown", e => e.preventDefault());
  b.addEventListener("click", () => { gone(); write(all); view.focus(); });
  b.addEventListener("mouseenter", () => win.clearTimeout(timer)); b.addEventListener("mouseleave", wait);
  view.scrollDOM.addEventListener("scroll", gone);
  wait();
  return { gone };
}
