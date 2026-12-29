// The words of a drawing AI made (0.5.5 灯笺 ⑫): a double click on one, type, Enter. The new words go
// into a new picture file and the link in the note changes to it, as one step: Ctrl+Z shows the old picture again, and
// another note that shows the old one keeps it. No file of a drawing is ever deleted by the plugin (user 12-27).
import { isolateHistory } from "@codemirror/commands";
import type { EditorState, Extension } from "@codemirror/state";
import { type EditorView, ViewPlugin } from "@codemirror/view";
import { linkNear } from "../core/drawing";
import { T } from "../i18n";
import { typeOver } from "./flow-words";
import { cleanSvg, isOurs, labelsOf, setSvgLabel, treeOf } from "./svg-clean";

export interface LabelHost {
  noteOf(state: EditorState): string;
  /** The text of the svg file a link points to; null = no such file. */
  read(link: string, note: string): Promise<string | null>;
  /** Writes `svg` as its next version, and gives what a link to that says; null = could not (said). */
  next(link: string, note: string, svg: string): Promise<{ wiki: string; md: string } | null>;
}

const TWICE = 450, NEAR = 8;
/** The picture under the pointer that shows an svg file, and the link it stands for. */
function pictureAt(t: EventTarget | null): { img: HTMLImageElement; link: string } | null {
  const img = t instanceof Element ? t.closest("img") : null, link = img?.closest(".internal-embed, .image-embed")?.getAttribute("src") ?? "";
  return img && /\.svg(?:$|[#|])/i.test(link) ? { img, link } : null;
}

/** The label of `svg` at (fx, fy) of its width and height, as it lies over the picture. */
function labelAt(view: EditorView, img: HTMLImageElement, svg: string, fx: number, fy: number) {
  const tree = treeOf(cleanSvg(svg) ?? "");
  if (!tree) return null;
  const r = img.getBoundingClientRect(), o = view.dom.getBoundingClientRect(), x = r.left + fx * r.width, y = r.top + fy * r.height;
  const over = view.dom.createDiv({ cls: "tl-svg-over" });
  over.setCssProps({ "--tl-x": `${r.left - o.left}px`, "--tl-y": `${r.top - o.top}px`, "--tl-w": `${r.width}px`, "--tl-h": `${r.height}px` });
  over.appendChild(over.ownerDocument.importNode(tree, true));
  const all = labelsOf(over), far = all.map(e => { const b = e.getBoundingClientRect(); return Math.max(b.left - x, x - b.right, b.top - y, y - b.bottom, 0); });
  const i = far.indexOf(Math.min(...far));
  return { over, el: all[i], i: all.length && far[i] <= NEAR ? i : -1 };
}

export const svgLabels = (host: LabelHost): Extension => ViewPlugin.define(view => {
  // The first of the two clicks says where: Obsidian may show the link above the picture then, which moves it down
  let first: { link: string; at: number; fx: number; fy: number } | null = null;
  const down = (e: PointerEvent) => {
    const p = e.button === 0 ? pictureAt(e.target) : null, was = first;
    first = null;
    if (!p) return;
    if (was?.link === p.link && e.timeStamp - was.at < TWICE) { void open(p.img, p.link, was.fx, was.fy); return; }
    const r = p.img.getBoundingClientRect();
    first = { link: p.link, at: e.timeStamp, fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height };
  };
  const place = (img: HTMLImageElement, link: string) => {
    let pos = view.state.selection.main.head;
    try { if (img.isConnected) pos = view.posAtDOM(img); } catch { /* drawn again meanwhile: the cursor is near it */ }
    return linkNear(view.state.doc.toString(), link, pos);
  };
  const put = async (img: HTMLImageElement, link: string, note: string, svg: string | null) => {
    if (!svg || !place(img, link)) return;
    const to = await host.next(link, note, svg), at = to && host.noteOf(view.state) === note ? place(img, link) : null;
    if (to && at) view.dispatch({ changes: { from: at.from, to: at.to, insert: at.wiki ? to.wiki : to.md }, userEvent: "input.lantern", annotations: isolateHistory.of("full") });
  };
  const open = async (img: HTMLImageElement, link: string, fx: number, fy: number) => {
    const note = host.noteOf(view.state), svg = await host.read(link, note);
    if (!svg || !isOurs(svg) || !place(img, link)) return; // (shown from another note: changed there)
    await new Promise(r => window.setTimeout(r, 120)); // the click itself is over: the focus stays in the line
    if (!img.isConnected) { const now = Array.from(view.contentDOM.querySelectorAll<HTMLImageElement>("img")).find(x => pictureAt(x)?.link === link); if (!now) return; img = now; }
    const hit = labelAt(view, img, svg, fx, fy);
    if (!hit) return;
    // The double click also picked a word of the link: no bar for it over the drawing
    if (!view.state.selection.main.empty) view.dispatch({ selection: { anchor: view.state.selection.main.head } });
    const { i, el } = hit, old = el?.textContent ?? "";
    if (i >= 0) typeOver(view, el, old, T("图里的字", "The words in the drawing"), words => void put(img, link, note, setSvgLabel(svg, i, old, words)));
    hit.over.remove();
  };
  view.contentDOM.addEventListener("pointerdown", down, true);
  return { destroy: () => view.contentDOM.removeEventListener("pointerdown", down, true) };
});
