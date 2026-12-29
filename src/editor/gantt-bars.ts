// A drawn progress chart you can change where you see it (0.5.5 灯笺 ⑨), in Live Preview:
//   drag a bar      only that bar's days change (bars may overlap); a small button then offers to move the later ones as
//                   many days, and goes by itself after a few seconds
//   click a bar     a bar with: name, remove, ✦
//   double click    its name can be typed over
// A click beside the bars, and a chart whose days cannot be told for sure (core/gantt.ts), are Obsidian's as before.
import { isolateHistory } from "@codemirror/commands";
import type { Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { removeTask, setDays, setTaskName } from "../core/gantt";
import { T } from "../i18n";
import { codeChange, mermaidAt } from "./chart-place";
import { typeOver } from "./flow-words";
import { type Hit, barAt, offerLater } from "./gantt-find";
import { gripAt, pressBar } from "./gantt-drag";
import type { BarButton } from "./sel-bar-acts";
import { showPart } from "./sel-bar";


export function ganttBars(host: { on(): boolean }): Extension {
  return ViewPlugin.fromClass(class {
    private readonly tip: HTMLElement;
    private offer: { gone(): void } | null = null;
    private typing: HTMLElement | null = null;
    private picked: Element | null = null;
    private get dragging() { return !!this.view.contentDOM.querySelector(".tl-gantt-dragging"); }
    constructor(readonly view: EditorView) {
      this.tip = view.dom.createDiv({ cls: "tl-gantt-tip" }); this.tip.hide();
      this.listen("addEventListener");
    }
    private noOffer() { this.offer?.gone(); this.offer = null; }
    destroy() { this.listen("removeEventListener"); this.tip.remove(); this.typing?.remove(); this.noOffer(); }
    update(u: ViewUpdate) { if (u.docChanged) { this.noOffer(); this.unpick(); } }
    // first in line (capture): Obsidian opens the code of a drawn block on a click, a bar is ours
    private listen(how: "addEventListener" | "removeEventListener") {
      const c = this.view.contentDOM;
      c[how]("pointerdown", this.down as EventListener, true);
      c[how]("pointermove", this.over as EventListener, true);
      c[how]("dblclick", this.twice as EventListener, true);
      for (const n of ["mousedown", "click", "touchstart", "touchmove"]) c[how](n, this.still, true);
    }
    private hit(e: Event) { return host.on() ? barAt(this.view, e.target as Element) : null; }
    private still = (e: Event) => { if (this.hit(e)) { if (e.type === "mousedown" || e.type === "click" || (e.type === "touchmove" && this.dragging)) e.preventDefault(); e.stopPropagation(); } };
    private over = (e: PointerEvent) => {
      const h = e.buttons ? null : this.hit(e);
      if (h) h.bar.classList.toggle("is-end", gripAt(h.bar, h.g.tasks[h.i], e.clientX, false) !== "move");
    };
    private down = (e: PointerEvent) => {
      const h = e.button === 0 ? this.hit(e) : null;
      if (!h) { this.unpick(); return; }
      e.stopPropagation();
      this.noOffer();
      pressBar(e, {
        svg: h.svg, bar: h.bar, task: h.g.tasks[h.i], day: h.day, tip: this.tip,
        click: () => this.pick(h), start: () => this.unpick(),
        drop: (start, end) => {
          const r = h.svg.getBoundingClientRect();
          if (this.write(h, setDays(h.g, new Map([[h.i, [start, end]]])))) this.offer = offerLater(this.view, h, start, end, r, code => this.write({ ...h, block: mermaidAt(this.view.state.doc, this.view.state.doc.lineAt(h.block.from).number) ?? h.block }, code));
        },
      });
    };
    private write(h: Hit, code: string | null): boolean {
      const doc = this.view.state.doc, now = mermaidAt(doc, doc.lineAt(Math.min(h.block.from, doc.length)).number), change = code !== null && now?.code === h.block.code ? codeChange(doc, now, code) : null;
      if (change) this.view.dispatch({ changes: change, userEvent: "input.flow", annotations: isolateHistory.of("full") });
      return !!change;
    }
    private twice = (e: MouseEvent) => {
      const h = this.hit(e);
      if (!h) return;
      e.preventDefault(); e.stopPropagation();
      this.rename(h);
    };
    private rename(h: Hit) {
      this.unpick(); this.typing?.remove();
      this.typing = typeOver(this.view, h.bar, h.g.tasks[h.i].name, T("这一条的名字", "The name of this bar"), words => this.write(h, setTaskName(h.g, h.i, words)));
    }
    private unpick() {
      if (!this.picked) return;
      this.picked.classList.remove("tl-flow-picked"); this.picked = null;
      // (never while the editor is being updated)
      window.setTimeout(() => { if (!this.picked && this.view.dom.isConnected) showPart(this.view, null); }, 0);
    }
    private pick(h: Hit) {
      this.picked?.classList.remove("tl-flow-picked");
      this.picked = h.bar; h.bar.classList.add("tl-flow-picked");
      showPart(this.view, {
        sel: { from: h.block.from, to: h.block.to }, run: id => { if (id === "words") this.rename(h); else { this.unpick(); this.write(h, removeTask(h.g, h.i)); } },
        btns: buttons(h),
      });
    }
  });
}

const buttons = (h: Hit): BarButton[] => [
  { id: "words", label: T("改名", "Rename"), tag: T("改这一条的名字", "Change the name of this bar"), how: T("双击也可以", "A double click does too") },
  ...(h.g.tasks.length > 1 ? [{ id: "remove", label: T("删除", "Remove"), tag: T("删掉这一条", "Remove this bar"), how: T("别的日期不动", "The others keep their days") }] : []),
  { id: "ask", label: T("灯笼", "Lantern"), tag: T("让 AI 改这张进度图", "Let AI change this chart"), how: "", ai: true },
];
