// AI's change of a flowchart (0.5.5 灯笺): the whole chart drawn with the new and changed boxes in green, before it goes
// in (editor/change-review.ts). Boxes you did not pick, and the lines between them, are put back as you had them
// (core/flow.ts), whatever AI did to them.
import { type FlowMerged, findFlow, flowBlock, lit, readFlow, shownLabel, mergeFlow, sameFlow } from "../core/flow";
import { flowHands } from "../core/hand-changes";
import { T } from "../i18n";
import { type ChangeFrom, type ChangeMade, handWords } from "./table-review";
import { canRenderPreview, renderPreviewInto } from "./widget";

/** AI's `answer` about the ```mermaid block `old` that starts at `from`. */
export function flowChange(from: number, old: string, answer: string, o: ChangeFrom & { nodes?: readonly string[] }): ChangeMade {
  const mine = flowBlock(old), theirs = findFlow(answer);
  if (!mine || !theirs) return "none";
  const m = mergeFlow(mine.code, theirs, o.nodes, flowHands(o.hands));
  if (!m) return "none";
  if (m.code === mine.code || (o.nodes && sameFlow(m))) return m.yours || m.stay.length ? "yours" : "same";
  // what AI wrote: the lines that are not yours
  const had = new Set(mine.code.split("\n").map(l => l.trim())), parts: [number, number][] = [];
  let at = mine.open.length;
  for (const l of m.code.split("\n")) { if (l.trim() && !had.has(l.trim())) parts.push([at, at + l.length]); at += l.length + 1; }
  return {
    from, to: from + old.length, text: mine.open + m.code + mine.close, parts, before: mine.code, owner: o.owner, ...(o.drop ? { drop: o.drop } : {}),
    draw: el => { const box = el.createDiv({ cls: "tl-tr-flow" }); if (canRenderPreview()) void renderPreviewInto(box, { md: "```mermaid\n" + lit(m) + "\n```" }); else box.setText(m.code); },
    title: flowWords(m), loses: m.lost.length + m.goneLines.length > 0,
    notes: [...handWords(m, o.hands), ...flowNotes(mine.code, m), ...(m.kept ? [T(`没选中的部分 AI 也动了 ${m.kept} 处，已保持原样`, `AI also changed ${m.kept} thing${m.kept > 1 ? "s" : ""} you did not pick: kept as yours`)] : []), ...(m.rest && !m.lost.length && !m.goneLines.length ? [T("改了方向或样式", "another direction or style")] : [])],
  };
}

/** What was yours, wherever AI changed it: seen before anything goes in (user 12-26: never change what I wrote behind my back). */
function flowNotes(old: string, m: FlowMerged): string[] {
  const now = readFlow(m.code), few = (l: string[]) => l.slice(0, 4).join(T("；", "; ")) + (l.length > 4 ? "…" : "");
  return [
    m.changed.length ? T("改字：", "Words: ") + few(m.changed.map((id, i) => `${m.was[i]} → ${shownLabel(now?.nodes.get(id)?.label ?? id)}`)) : "",
    m.goneLines.length ? T("去掉的线：", "Lines gone: ") + few(m.goneLines) : "",
    m.otherLines.length ? T("改过的线：", "Lines changed: ") + few(m.otherLines) : "",
  ].filter(Boolean);
}

/** 「新加 1 个框、2 条线」 */
export function flowWords(m: FlowMerged): string {
  const s = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
  return [
    m.added.length && T(`新加 ${m.added.length} 个框`, s(m.added.length, "new box", "new boxes")),
    m.newLines && T(`新加 ${m.newLines} 条线`, s(m.newLines, "new line", "new lines")),
    m.changed.length && T(`改了 ${m.changed.length} 个框`, s(m.changed.length, "changed box", "changed boxes")),
    m.goneLines.length && T(`去掉 ${m.goneLines.length} 条线`, s(m.goneLines.length, "line gone", "lines gone")),
    m.otherLines.length && T(`改了 ${m.otherLines.length} 条线`, s(m.otherLines.length, "changed line", "changed lines")),
    m.rest && T("改了方向或样式", "another direction or style"),
    m.lost.length && T(`删去：${m.lost.join("、")}`, `removed: ${m.lost.join(", ")}`),
  ].filter(Boolean).join(T("，", ", ")) || T("只改了线或样式", "Only lines or styles changed");
}
