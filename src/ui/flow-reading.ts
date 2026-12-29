// Reading view, embeds and PDF: flowcharts with their boxes where you put them (0.5.5 灯笺 ⑧). Obsidian draws a chart
// after the note's parts are made, and again when the width changes, so it is waited for and watched while it is shown.
// Which code a drawing is of is looked up in the note by its boxes (a PDF does not say which lines a part comes from).
import { MarkdownRenderChild, type Plugin, TFile } from "obsidian";
import { type Flow, flowBlock, readFlow, shownLabel } from "../core/flow";
import { type Places, readPlaces } from "../core/flow-place";
import { canMove, moveBoxes } from "../editor/flow-move";

interface Placed { flow: Flow; places: Places; key: string }
const keyOf = (boxes: [string, string][]) => boxes.map(([id, words]) => id + " " + shownLabel(words).replace(/\s+/g, "")).sort().join("|");

/** The flowcharts of a note that have boxes put somewhere by hand. */
export function placedIn(text: string): Placed[] {
  if (!text.includes("lantern-places:")) return [];
  return [...text.matchAll(/^[ \t>]*```+\s*mermaid[^\n]*\n[\s\S]*?\n[ \t>]*```+[ \t]*$/gm)].flatMap(m => {
    const code = flowBlock(m[0].replace(/^(?:[ \t]*>[ \t]?)+/gm, ""))?.code, flow = code ? readFlow(code) : null, places = code ? readPlaces(code) : {};
    return flow && Object.keys(places).length ? [{ flow, places, key: keyOf([...flow.nodes].map(([id, n]) => [id, n.label])) }] : [];
  });
}

function place(svg: SVGSVGElement, all: Placed[]) {
  if (!canMove(svg) || svg.hasAttribute("data-tl-placed")) return;
  const key = keyOf(Array.from(svg.querySelectorAll(".pele-nodes > g[data-id]")).map(g => [g.getAttribute("data-id") ?? "", g.textContent ?? ""]));
  const p = all.find(x => x.key === key);
  if (!p) return;
  svg.setAttribute("data-tl-placed", "");
  moveBoxes(svg, p.flow, p.places);
}

class PlacedCharts extends MarkdownRenderChild {
  private watch: MutationObserver | null = null;
  constructor(el: HTMLElement, private readonly text: Promise<string>) { super(el); }
  onload() {
    void this.text.then(text => {
      const all = placedIn(text);
      if (!all.length) return;
      const go = () => this.containerEl.querySelectorAll<SVGSVGElement>("svg.pele-flowchart").forEach(s => place(s, all));
      go();
      this.watch = new MutationObserver(go);
      this.watch.observe(this.containerEl, { childList: true, subtree: true });
    });
  }
  onunload() { this.watch?.disconnect(); }
}

export function flowReading(plugin: Pick<Plugin, "app" | "registerMarkdownPostProcessor"> & { settings: { enabled: boolean } }) {
  plugin.registerMarkdownPostProcessor((el, ctx) => {
    if (!plugin.settings.enabled || !el.querySelector(".mermaid, code.language-mermaid, .block-language-mermaid, svg.pele")) return;
    const f = plugin.app.vault.getAbstractFileByPath(ctx.sourcePath);
    if (f instanceof TFile) ctx.addChild(new PlacedCharts(el, plugin.app.vault.cachedRead(f)));
  });
}
