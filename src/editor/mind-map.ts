// 「导图」 (0.5.5 灯笺 ⑩): a mind map under the list, written once (one undo), nothing sent anywhere; when the list
// changes the map changes in the same step. Changed by hand, or no longer under its list, it is left alone.
import { isolateHistory } from "@codemirror/commands";
import { EditorState, type Extension, type Text, Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { followMind, leadOf, mindRoot, mindWords, readList, writeMind } from "../core/mindmap";
import { T } from "../i18n";
import { type CodeBlock, before, codeChange, mermaidAt, pieceAt } from "./chart-place";

type Piece = NonNullable<ReturnType<typeof pieceAt>>;
/** What goes in the middle: the line the list begins with, else the heading it is under. */
function middleOf(doc: Text, p: Piece): string {
  const lead = leadOf(p.text);
  if (lead) return lead;
  for (let n = p.first - 1; n >= 1 && p.first - n < 400; n--) { const m = /^#{1,6}\s+(.+)$/.exec(doc.line(n).text); if (m) return mindWords(m[1]) || T("要点", "Key points"); }
  return T("要点", "Key points");
}
/** The mind maps under a piece, with nothing but other drawings between. */
function mapsBelow(doc: Text, last: number): { maps: CodeBlock[]; end: number } {
  const maps: CodeBlock[] = [];
  let end = last;
  for (let n = last + 1; n <= doc.lines; n++) {
    const l = doc.line(n).text;
    if (!l.slice(before(l).length).trim()) continue;
    const b = mermaidAt(doc, n);
    if (!b) break;
    if (mindRoot(b.code) !== null) maps.push(b);
    end = n = b.last;
  }
  return { maps, end };
}

const listAt = (doc: Text, pos: number) => { const p = pieceAt(doc, doc.lineAt(pos).number), list = p && readList(p.text); return p && list ? { p, list } : null; };
export const canMap = (state: EditorState, from: number) => !!listAt(state.doc, from);

export function drawMap(view: EditorView, from: number) {
  const doc = view.state.doc, at = listAt(doc, from);
  if (!at) return;
  const code = writeMind(at.list, middleOf(doc, at.p)), { maps, end } = mapsBelow(doc, at.p.last), is = maps.find(m => m.code === code), last = doc.line(end);
  if (!is) {
    const pre = before(doc.line(at.p.first).text), blank = pre.trimEnd(), next = end < doc.lines ? doc.line(end + 1).text : "";
    const lines = [blank, pre + "```mermaid", ...code.split("\n").map(l => pre + l), pre + "```", ...(next.slice(before(next).length).trim() ? [blank] : [])];
    view.dispatch({ changes: { from: last.to, insert: "\n" + lines.join("\n") }, userEvent: "input.chart", annotations: isolateHistory.of("full") });
  }
  view.dispatch({ effects: EditorView.scrollIntoView(Math.min((is?.from ?? last.to) + 1, view.state.doc.length), { y: "nearest", yMargin: 260 }) });
  view.focus();
}

export function mindFollow(on: () => boolean): Extension {
  return EditorState.transactionFilter.of(tr => {
    // undo brings the old map back by itself; what another device wrote is not answered here
    if (!tr.docChanged || !on() || tr.isUserEvent("undo") || tr.isUserEvent("redo") || tr.annotation(Transaction.remote)) return tr;
    const old = tr.startState.doc, seen = new Set<number>(), changes: { from: number; to: number; insert: string }[] = [];
    tr.changes.iterChangedRanges((from, to) => {
      const p = pieceAt(old, old.lineAt(from).number) ?? pieceAt(old, old.lineAt(to).number);
      if (!p || seen.has(p.first) || !readList(p.text)) return;
      seen.add(p.first);
      for (const m of mapsBelow(old, p.last).maps) {
        const doc = tr.newDoc, now = mermaidAt(doc, doc.lineAt(tr.changes.mapPos(m.from, 1)).number), at = doc.lineAt(tr.changes.mapPos(old.line(p.first).from, -1)).number;
        if (!now || now.code !== m.code) continue;
        // up to the map: a line added at the end of the list belongs to it
        const q = pieceAt(doc, at) ?? (at < doc.lines ? pieceAt(doc, at + 1) : null), code = q && followMind(m.code, p.text, q.text, { was: middleOf(old, p), now: middleOf(doc, q) });
        const c = code ? codeChange(doc, now, code) : null;
        if (c) changes.push(c);
      }
    });
    return changes.length ? [tr, { changes, sequential: true }] : tr;
  });
}
