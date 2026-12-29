// Live Preview: every flowchart drawn with its boxes where you put them (0.5.5 灯笺 ⑧). Obsidian draws a chart a moment
// after its code, and again when the width changes, so new drawings are waited for. A drawing that would come out the same
// (only the line with the places is new) it keeps: that one is put right after each change of the note.
import type { Extension } from "@codemirror/state";
import { type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { readPlaces } from "../core/flow-place";
import { drawnAt } from "./flow-find";
import { moveBoxes } from "./flow-move";

const drawing = (n: Node) => n.nodeType === 1 && ((n as Element).matches("svg") || !!(n as Element).querySelector("svg"));

export function flowSpots(on: () => boolean): Extension {
  return ViewPlugin.fromClass(class {
    private readonly watch: MutationObserver;
    private soon = 0;
    constructor(readonly view: EditorView) {
      this.watch = new MutationObserver(l => { if (l.some(m => Array.from(m.addedNodes).some(drawing))) this.place(); });
      this.watch.observe(view.contentDOM, { childList: true, subtree: true });
      this.place();
    }
    destroy() { this.watch.disconnect(); window.clearTimeout(this.soon); }
    update(u: ViewUpdate) { if (u.docChanged) { window.clearTimeout(this.soon); this.soon = window.setTimeout(() => this.place(), 0); } }
    private place() {
      if (!on()) return;
      this.view.contentDOM.querySelectorAll<SVGSVGElement>("svg.pele-flowchart").forEach(svg => {
        const d = drawnAt(this.view, svg), p = d && readPlaces(d.code);
        if (!d || !p) return;
        const now = JSON.stringify(p), before = svg.getAttribute("data-tl-placed");
        if (now === before) return;
        svg.setAttribute("data-tl-placed", now);
        if (before !== null || now !== "{}") moveBoxes(svg, d.flow, p);
      });
    }
  });
}
