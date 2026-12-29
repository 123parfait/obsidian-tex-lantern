// From a drawn flowchart to its code (0.5.5 灯笺): which block a drawing is of, which box is under the mouse.
import { isolateHistory } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { type ArrowWords, arrowOf } from "../core/flow-lines";
import { type Flow, byLabel, flowBlock, readFlow, shownLabel } from "../core/flow";

export interface Drawn { root: Element; from: number; to: number; code: string; codeAt: number; flow: Flow }
export interface Hit { el: Element; id: string }

/** The ```mermaid flowchart that starts on the line of `pos`. */
export function blockAt(view: EditorView, pos: number): Omit<Drawn, "root"> | null {
  const doc = view.state.doc, first = doc.lineAt(pos);
  if (!/^\s*```+\s*mermaid/.test(first.text)) return null;
  for (let n = first.number + 1; n <= doc.lines; n++) {
    if (!/^\s*```+\s*$/.test(doc.line(n).text)) continue;
    const to = doc.line(n).to, b = flowBlock(doc.sliceString(first.from, to)), flow = b && readFlow(b.code);
    return b && flow ? { from: first.from, to, code: b.code, codeAt: first.from + b.open.length, flow } : null;
  }
  return null;
}

/** The drawn chart around an element of the page, and the block it stands for. */
export function drawnAt(view: EditorView, el: Element): Drawn | null {
  const svg = el.closest("svg"), root = svg?.closest(".cm-embed-block, .cm-preview-code-block, .cm-lang-mermaid");
  if (!root || !view.contentDOM.contains(root)) return null;
  try { const b = blockAt(view, view.posAtDOM(root)); return b && { ...b, root }; } catch { return null; }
}

/** The drawer's own box around an element, where it names them (Pele): right also when its words are broken into lines. */
function named(d: Drawn, el: Element): Hit | null {
  const box = el.closest(".pele-nodes > g[data-id]"), id = box?.getAttribute("data-id") ?? "";
  return box && d.root.contains(box) && d.flow.nodes.has(id) ? { el: box, id } : null;
}

/** The box under an element: the drawer's own, else the smallest part around it whose words are those of one box. */
export function boxUnder(d: Drawn, el: Element): Hit | null {
  const own = named(d, el);
  if (own) return own;
  for (let e: Element | null = el; e && e.tagName.toLowerCase() !== "svg" && d.root.contains(e); e = e.parentElement) {
    const words = shownLabel(e.textContent ?? "");
    if (!words) continue;
    const ids = byLabel(d.flow, words);
    // one line of a box that has several: look at what it is in; words of a line, or several boxes together, are none
    if (!ids.length) { if (/^(?:tspan|text|span|p|div|foreignobject)$/i.test(e.tagName)) continue; return null; }
    // the whole box, not only its words: the drawer's own group, or the largest part with these words
    let box = e;
    for (let up = box.parentElement; up && up.tagName.toLowerCase() === "g" && shownLabel(up.textContent ?? "") === words; up = up.parentElement) box = up;
    const mark = box.closest("[data-id]")?.getAttribute("data-id") ?? /flowchart-(.+)-\d+$/.exec(box.id)?.[1] ?? "";
    const id = ids.length === 1 ? ids[0] : ids.includes(mark) ? mark : null;
    return id ? { el: box, id } : null;
  }
  return null;
}

const REACH = 12;
/** The box a finger meant at (x, y): the one under it, else the nearest that is hardly missed (a big chart on a small screen). */
export function boxNear(d: Drawn, el: Element, x: number, y: number): Hit | null {
  const under = boxUnder(d, el);
  if (under) return under;
  let best: Hit | null = null, least = REACH;
  for (const g of Array.from(d.root.querySelectorAll("svg g[data-id]"))) {
    const h = boxUnder(d, g);
    if (!h) continue;
    const r = h.el.getBoundingClientRect(), far = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    if (far < least) { least = far; best = h; }
  }
  return best;
}

/** The words on an arrow under an element (Pele draws each in a group of its own). */
export function arrowUnder(d: Drawn, el: Element): { el: Element; arrow: ArrowWords } | null {
  const g = el.closest(".pele-edge-label, .edgeLabel"), arrow = g && d.root.contains(g) ? arrowOf(d.code, g.getAttribute("data-id") ?? "", g.textContent ?? "") : null;
  return g && arrow ? { el: g, arrow } : null;
}

/** Writes new code over the old one as the smallest change (one undo). */
export function writeCode(view: EditorView, at: number, old: string, neu: string) {
  if (old === neu) return;
  let a = 0, z = 0;
  while (a < old.length && a < neu.length && old[a] === neu[a]) a++;
  while (z < old.length - a && z < neu.length - a && old[old.length - 1 - z] === neu[neu.length - 1 - z]) z++;
  view.dispatch({ changes: { from: at + a, to: at + old.length - z, insert: neu.slice(a, neu.length - z) }, userEvent: "input.flow", annotations: isolateHistory.of("full") });
}
