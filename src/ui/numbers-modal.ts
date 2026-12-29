// AI's rewrite changes numbers of yours: which ones, before anything is written (services/number-gate.ts). 先不写 has the
// focus; Esc is the same.
import { type App, Modal } from "obsidian";
import { T } from "../i18n";
import { buttonKeys } from "./button-keys";
import type { NumbersAsk } from "../services/number-gate";

/** At most this many numbers a row. */
const SHOWN = 12;

export class NumbersModal extends Modal {
  private done = false;
  constructor(app: App, private a: NumbersAsk) { super(app); }

  onOpen() {
    const el = this.contentEl, { gone, came, moved, unsure } = this.a;
    el.empty();
    this.titleEl.setText(T("改写里的数字和原文不一样", "The rewrite has other numbers than your text"));
    el.createEl("p", { cls: "tl-stale-sub", text: T("还没有写进笔记，请先看一眼。", "Nothing was put into the note yet. Have a look first.") });
    const list = el.createDiv({ cls: "tl-stale-list" });
    const row = (say: string, l: readonly string[]) => {
      const r = list.createDiv({ cls: "tl-numbers-row" });
      r.createSpan({ cls: "tl-stale-q", text: say });
      for (const n of l.slice(0, SHOWN)) r.createSpan({ cls: "tl-numbers-n", text: n });
      if (l.length > SHOWN) r.createSpan({ cls: "tl-stale-more", text: T(`还有 ${l.length - SHOWN} 个`, `${l.length - SHOWN} more`) });
    };
    if (gone.length) row(T("原文有，改写里没有了", "In your text, not in the rewrite"), gone);
    if (came.length) row(T("原文没有，改写里多出来", "In the rewrite, not in your text"), came);
    if (unsure.length) row(T("AI 改成了这些，但没有依据，后面会带〔待查〕", "AI wrote these with nothing behind them: they go in with 〔unverified〕 after them"), unsure);
    if (moved) row(T("有数字换了位置，请看看是不是还对得上", "Some numbers stand in another place: check that they still fit"), []);
    const buttons = el.createDiv({ cls: "modal-button-container" });
    buttonKeys(buttons);
    // A key still held down from before (Tab, Enter) never presses a button here
    const button = (text: string, cls: string, run: () => void) => {
      const b = buttons.createEl("button", { cls, text, attr: { type: "button" } });
      b.addEventListener("keydown", e => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); });
      b.addEventListener("click", run);
      return b;
    };
    button(T("照样写进去", "Put it in anyway"), "", () => { this.done = true; this.close(); this.a.anyway(); });
    const no = button(T("先不写", "Not now"), "mod-cta", () => this.close());
    window.setTimeout(() => no.focus(), 0);
  }
  onClose() { this.contentEl.empty(); if (!this.done) this.a.back(); }
}
