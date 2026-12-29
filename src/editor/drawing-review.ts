// A new drawing, or AI's change of one Obsidian draws (a progress chart, a mind map…), looked at before it goes in
// (0.5.5 灯笺 ⑫, editor/change-review.ts).
import { onlyDrawing } from "../core/drawing";
import { splitUnder, underAfter } from "../discuss/to-note";
import { T } from "../i18n";
import type { ThingChange } from "../core/thing-change";
import type { ChangeFrom, ChangeMade } from "./table-review";
import { canRenderPreview, renderPreviewInto } from "./widget";

const drawn = (md: string): ThingChange["draw"] => el => { const box = el.createDiv({ cls: "tl-tr-flow" }); if (canRenderPreview()) void renderPreviewInto(box, { md }); else box.setText(md); };

/** An answer with a sketch in it, at `from`: `old` is what it takes the place of (nothing, or your selected text). */
export function sketchChange(from: number, old: string, answer: string, o: ChangeFrom, save: () => Promise<string | null>): ThingChange {
  return { from, to: from + old.length, text: answer, parts: [], before: old, owner: o.owner, ...(o.drop ? { drop: o.drop } : {}), draw: drawn(answer), save,
    title: T("新的示意图", "A new drawing"), loses: false, notes: [T("比例和细节可能不准，用之前核对一下", "proportions and details may be wrong: check before you use it")] };
}

/** AI's `answer` about the ```mermaid block `old` that starts at `from` (flowcharts: editor/flow-review.ts). */
/** `after` = what stands behind it in the note. */
export function drawingChange(from: number, old: string, answer: string, o: ChangeFrom, after = ""): ChangeMade {
  // numbers its data has from nowhere (discuss/to-note.ts): said in the line above, and in the note right under it
  const { text: bare, under } = splitUnder(answer), mine = onlyDrawing(old), theirs = onlyDrawing(bare);
  if (mine?.kind !== "mermaid" || theirs?.kind !== "mermaid") return "none";
  const lines = (s: string) => s.split("\n").map(l => l.trim()).filter(Boolean), was = lines(mine.code), now = lines(theirs.code);
  if (was.join("\n") === now.join("\n")) return "same";
  const open = /^[^\n]*\n/.exec(old)![0], close = /\n[^\n]*\s*$/.exec(old)![0], had = new Set(was), has = new Set(now), parts: [number, number][] = [];
  let at = open.length;
  for (const l of theirs.code.split("\n")) { if (l.trim() && !had.has(l.trim())) parts.push([at, at + l.length]); at += l.length + 1; }
  const gone = was.filter(l => !has.has(l)).length, neu = parts.length;
  const end = from + old.length, said = o.drop && o.drop.to > o.drop.from ? 0 : underAfter(after);
  return { from, to: end + said, text: open + theirs.code + close + (under ? "\n\n" + under : ""), parts, before: mine.code, owner: o.owner, ...(o.drop ? { drop: o.drop } : {}), draw: drawn("```mermaid\n" + theirs.code + "\n```"),
    title: neu && gone ? T(`改了这张图：新写 ${neu} 行，去掉 ${gone} 行`, `Changed: ${neu} new line${neu > 1 ? "s" : ""}, ${gone} gone`) : neu ? T(`加了 ${neu} 行`, `${neu} new line${neu > 1 ? "s" : ""}`) : T(`去掉 ${gone} 行`, `${gone} line${gone > 1 ? "s" : ""} gone`),
    loses: gone > neu || !!under, notes: [...(under ? [under] : []), ...(gone ? [T("原来是：", "It was: ") + was.filter(l => !has.has(l)).slice(0, 3).map(l => (l.length > 40 ? l.slice(0, 40) + "…" : l)).join(T("；", "; ")) + (gone > 3 ? "…" : "")] : [])] };
}
