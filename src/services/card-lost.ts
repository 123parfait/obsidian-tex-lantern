// What a card says of a document that has another name now, or is nowhere (services/lost-pdf.ts finds out): one line
// under its title, and a button that puts the links right. Nothing is changed before that click.
import type { Plugin, TFile } from "obsidian";
import { T } from "../i18n";
import { noteTrouble } from "../platform/trouble";
import { type Lost, lostOn } from "./lost-pdf";

export interface LostLines {
  /** Look for the document of this card, once until PDFs come or go. */
  look(card: TFile, data: Record<string, unknown>): void;
  /** …said in the row of its title. */
  line(row: HTMLElement | null, card: TFile): void;
}
export function lostLines(p: Plugin, redraw: () => void): LostLines {
  const { app } = p, known = new Map<string, Lost | null>(), forget = () => { known.clear(); redraw(); }, isPdf = (path: string) => /\.pdf$/i.test(path);
  app.workspace.onLayoutReady(() => p.registerEvent(app.vault.on("create", f => { if (isPdf(f.path)) forget(); })));
  p.registerEvent(app.vault.on("rename", f => { if (isPdf(f.path)) forget(); }));
  p.registerEvent(app.vault.on("delete", f => { if (isPdf(f.path)) forget(); }));
  return {
    look(card, data) {
      if (known.has(card.path)) return;
      known.set(card.path, null);
      void lostOn(app, card, data).then(x => { if (x) { known.set(card.path, x); redraw(); } }, (e: unknown) => noteTrouble("papers", e));
    },
    line(row, card) {
      const x = known.get(card.path), key = JSON.stringify(x ?? ""), had = row?.querySelector<HTMLElement>(".tl-card-lost");
      if (had?.dataset.key === key) return;
      had?.remove();
      if (!x || !row) return;
      const say = row.createDiv({ cls: "tl-card-lost", attr: { "data-key": key } });
      say.addEventListener("mousedown", e => e.stopPropagation()); // (no step into the cell)
      if (x.is === "gone") { say.setText(T(`找不到原文「${x.name}」：可能被删掉了，或还没同步过来`, `The document “${x.name}” is not there: deleted, or not synced yet`)); return; }
      say.createSpan({ text: T(`原文现在叫「${x.now}」`, `The document is called “${x.now}” now`) });
      const b = say.createEl("button", { text: x.links ? T(`把 ${x.notes} 篇笔记里的 ${x.links} 处链接改过来`, `Put ${x.links} links in ${x.notes} notes right`) : T("把卡片上的文件名改过来", "Put its name on the card right"), attr: { type: "button" } });
      b.addEventListener("click", () => { b.disabled = true; void x.fix().then(() => { known.delete(card.path); redraw(); }, (e: unknown) => { b.disabled = false; noteTrouble("papers", e); }); });
    },
  };
}
