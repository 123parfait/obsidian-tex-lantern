// AI's change of a table (0.5.5 灯笺): drawn with AI's cells in green, a cell of yours that would change with the old
// value struck through (editor/change-review.ts puts it over yours). What is written is built from your own table
// (core/table.ts), so cells you did not pick cannot change here.
import type { CellBox, Merged, MergedCell } from "../core/table";
import { findTable, mergeTable, unchanged, wholeTable } from "../core/table";
import { type Hands, tableHands } from "../core/hand-changes";
import { T } from "../i18n";
import type { ChangeOwner, ThingChange } from "../core/thing-change";
import { canRenderPreview, renderPreviewInto } from "./widget";

/** What changes, or: nothing ("same"), it only takes back what you changed by hand ("yours"), it is not of this kind ("none"). */
export type ChangeMade = ThingChange | "same" | "yours" | "none";
export interface ChangeFrom { drop?: { from: number; to: number }; owner: ChangeOwner; /** What you changed by hand in it since AI wrote it. */ hands?: Hands }

/** AI's `answer` about the table `old` that starts at `from`. */
export function tableChange(from: number, old: string, answer: string, o: ChangeFrom & { cells?: CellBox }): ChangeMade {
  const mine = wholeTable(old), theirs = findTable(answer);
  if (!mine || !theirs) return "none";
  const m = mergeTable(mine, theirs, o.cells, tableHands(o.hands));
  if (unchanged(m)) return m.yours || m.stay.length ? "yours" : "same";
  return {
    from: from + mine.from, to: from + mine.to, text: m.text, parts: m.parts, before: m.grid.flat().map(c => c.was).filter(Boolean).join(" … "),
    draw: el => drawTable(el, m), title: tableWords(m), did: tableWords(m, true), loses: m.lostCols.length + m.lostRows.length > 0, owner: o.owner, ...(o.drop ? { drop: o.drop } : {}),
    notes: [...handWords(m, o.hands), ...(m.kept ? [T(`没选中的 ${m.kept} 格 AI 也动了，已保持原样`, `AI also touched ${m.kept} cell${m.kept > 1 ? "s" : ""} you did not pick: kept as yours`)] : []), ...(m.moved && !m.lostCols.length && !m.lostRows.length ? [T("换了顺序", "another order")] : []),
    ...(wholeTable(answer) ? [] : [T("表格外的话没有放进来", "words outside the table are left out")])],
  };
}

/** What of yours AI had as it was before: it stays as you have it, and that is said. */
export function handWords(m: { yours: number; stay: string[] }, h: Hands | undefined): string[] {
  const names = m.stay.map(plain).slice(0, 4).join(T("、", ", ")) + (m.stay.length > 4 ? "…" : "");
  return [
    h?.steps.some(s => s.late) ? T("AI 写的时候你又改过，这里按现在的内容重新比的", "You changed it while AI was writing: this is compared with what stands there now") : "",
    m.yours ? T(`你手动改过的 ${m.yours} 处保留你的`, `${m.yours} change${m.yours > 1 ? "s" : ""} you made by hand kept`) : "",
    m.stay.length ? T(`你删掉的没有加回来：${names}`, `not brought back, you had removed: ${names}`) : "",
  ].filter(Boolean);
}

function drawTable(el: HTMLElement, m: Merged) {
  const table = el.createEl("table", { cls: "tl-tr-table" });
  m.grid.forEach((cells, r) => {
    const tr = table.createEl("tr");
    for (const c of cells) cell(tr.createEl(r ? "td" : "th", { cls: c.state === "same" ? "" : "is-" + c.state }), c);
  });
}
function cell(el: HTMLElement, c: MergedCell) {
  if (c.was) { el.createSpan({ cls: "tl-tr-was", text: plain(c.was) }); el.appendText(" "); }
  const now = el.createSpan({ cls: "tl-tr-now" });
  if (canRenderPreview() && /[$*`[_~=\\]/.test(c.text)) void renderPreviewInto(now, { md: c.text }); else now.setText(plain(c.text));
}
const plain = (s: string) => s.replace(/\\\|/g, "|");

/** 「新加 1 列，其他格子没变」 */
export function tableWords(m: Merged, all = false): string {
  const names = (l: string[]) => l.map(plain).filter(Boolean).join(T("、", ", "));
  const named = (l: string[]) => (names(l) ? T("：", ": ") + names(l) : "");
  const s = (n: number, one: string) => `${n} ${one}${n > 1 ? "s" : ""}`;
  const say = [
    m.addedCols.length && T(`新加 ${m.addedCols.length} 列`, s(m.addedCols.length, "new column")) + (all ? named(m.addedCols) : ""),
    m.addedRows.length && T(`新加 ${m.addedRows.length} 行`, s(m.addedRows.length, "new row")) + (all ? named(m.addedRows) : ""),
    m.changed && T(`改了 ${m.changed} 格`, s(m.changed, "changed cell")),
    m.lostCols.length && T(`删去 ${m.lostCols.length} 列`, s(m.lostCols.length, "column") + " removed") + named(m.lostCols),
    m.lostRows.length && T(`删去 ${m.lostRows.length} 行`, s(m.lostRows.length, "row") + " removed") + named(m.lostRows),
    m.moved && T("换了顺序", "another order"),
  ].filter(Boolean).join(T("，", ", "));
  return say === T("换了顺序", "another order") ? T("只换了顺序", "Only the order changed") : say;
}
