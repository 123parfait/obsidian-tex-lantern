// Spec v0.9 T3 内容锚点: finding a place or a piece again (exact / many / lost), and anchors in an open note that
// follow edits and come back with undo.
import { EditorState, Transaction } from "@codemirror/state";
import { history, isolateHistory, redo, undo } from "@codemirror/commands";
import { anchorOf, findAnchor, noteSum } from "../src/core/anchor";
import { anchors, anchorsIn, setAnchors } from "../src/editor/anchor-field";
import { relocate } from "../src/discuss/relocate";
import { eq } from "./harness";

// ── finding again
{
  const f = "$$a^2+b^2=c^2$$";
  const doc = ["# A", "", f, "", "text one", "", "# B", "", f, "", "text two", "", "# C", "", f, "", "text three"].join("\n");
  const at = doc.indexOf(f, doc.indexOf("# B"));
  const heads = (pos: number) => { const h = doc.slice(0, pos).match(/^# .*$/gm); return h ? [h[h.length - 1]] : []; };
  const a = anchorOf(doc, at, at + f.length, heads(at));
  eq("kept: which of the identical formulas it is, and the note's fingerprint", [a.nth, a.sum === noteSum(doc)], [1, true]);
  eq("note unchanged: the kept offsets, no search", findAnchor(doc, a), { found: "exact", from: at, to: at + f.length });
  const edited = "Intro line.\n\n" + doc;
  const r1 = findAnchor(edited, a, { headsAt: p => { const h = edited.slice(0, p).match(/^# .*$/gm); return h ? [h[h.length - 1]] : []; } });
  eq("text added above: the same one of ten identical formulas, found for sure", r1, { found: "exact", from: at + 13, to: at + 13 + f.length });
  // the text around all three made the same, and a fourth formula above: several fit
  const same = ["x", "", f, "", "y", "", "x", "", f, "", "y", "", "x", "", f, "", "y"].join("\n");
  const b = anchorOf(same, same.indexOf(f, 10), same.indexOf(f, 10) + f.length);
  const moved = f + "\n\n" + same;
  const r2 = findAnchor(moved, { ...b, sum: undefined });
  eq("identical formulas with identical text around them, and one more above: many, never a guess", [r2.found, r2.found === "many" ? r2.at.length > 1 : false], ["many", true]);
  eq("the text is gone: lost", findAnchor("nothing here", b).found, "lost");
  const long = "This sentence was written by AI for the report.";
  const d2 = "Start.\n\n" + long + "\n\nEnd.";
  const c = anchorOf(d2, 8, 8 + long.length);
  eq("a long text found once, everything around it rewritten: exact", findAnchor("Totally new start!\n" + long + " and more", c), { found: "exact", from: 19, to: 19 + long.length });
  eq("a short text found once with nothing around it the same: not sure", findAnchor("zzz 42 zzz", anchorOf("aa 42 bb", 3, 5)).found, "many");
  const p = anchorOf("one two three four five six seven eight nine ten", 18, 18);
  eq("a place: the text on both sides", findAnchor("zero " + "one two three four five six seven eight nine ten", { ...p, sum: undefined }), { found: "exact", from: 23, to: 23 });
  eq("a place held by something else is not taken again", findAnchor("one two three four five six seven eight nine ten", p, { held: [{ from: 18, to: 18 }] }).found !== "exact", true);
  eq("kept discussion places: an unchanged note uses the kept offset", relocate("aaaa", { at: 2, left: "zz", right: "yy", sum: noteSum("aaaa") }), 2);
}

// ── anchors in an open note
{
  let st = EditorState.create({ doc: "Hello brave new world.", extensions: [history(), anchors()] });
  const run = (f: (t: { state: EditorState; dispatch: (tr: Transaction) => void }) => boolean) => f({ state: st, dispatch: tr => { st = tr.state; } });
  const own = isolateHistory.of("full"); // each edit its own step of undo (as when typed some time apart)
  const parts = (id = "a") => anchorsIn(st).get(id)?.parts.map(p => st.sliceDoc(p[0], p[1])) ?? null;
  // AI wrote "brave new" in, with its anchor, in one transaction
  st = st.update({ effects: setAnchors.of([{ id: "a", parts: [[6, 15]] }]) }).state;
  eq("a piece", parts(), ["brave new"]);
  st = st.update({ changes: { from: 0, insert: ">> " }, annotations: own }).state;
  eq("text before it moves it", parts(), ["brave new"]);
  st = st.update({ changes: { from: 9 + 5, insert: " shiny" }, userEvent: "input.type", annotations: own }).state;
  eq("a word typed inside is not part of it: it splits", parts(), ["brave", " new"]);
  st = st.update({ changes: { from: 9, to: 9 + 5 }, userEvent: "delete", annotations: own }).state;
  eq("deleting part of it leaves the rest", parts(), [" new"]);
  const all = st.doc.toString();
  st = st.update({ changes: { from: 0, to: all.length, insert: "gone" }, userEvent: "delete", annotations: own }).state;
  eq("all its text deleted: it goes", parts(), null);
  run(undo);
  eq("Ctrl+Z: the text and the piece come back as they were", parts(), [" new"]);
  run(undo);
  eq("Ctrl+Z again: the deleted word and its part come back", parts(), ["brave", " new"]);
  run(redo);
  eq("Ctrl+Shift+Z: taken again", parts(), [" new"]);
}
{
  // one undo takes back "AI wrote this in" together with its anchor
  let st = EditorState.create({ doc: "abc", extensions: [history(), anchors()] });
  st = st.update({ changes: { from: 3, insert: " AI text" }, effects: setAnchors.of([{ id: "t", parts: [[3, 11]] }]), userEvent: "input.complete" }).state;
  eq("written in with its anchor", anchorsIn(st).get("t")?.parts, [[3, 11]]);
  undo({ state: st, dispatch: tr => { st = tr.state; } });
  eq("one Ctrl+Z: the text and the anchor are both gone", [st.doc.toString(), anchorsIn(st).has("t")], ["abc", false]);
  redo({ state: st, dispatch: tr => { st = tr.state; } });
  eq("redo: both back", [st.doc.toString(), anchorsIn(st).get("t")?.parts], ["abc AI text", [[3, 11]]]);
}

// a long piece of AI's deleted, then our own edit outside undo (";;" opening its box does that): it threw, and the box
// did not open (real Obsidian, 12-25)
{
  const AI = "| a long table |", at = 6 + AI.length;
  let st = EditorState.create({ doc: "start " + AI, extensions: [history(), anchors()] });
  st = st.update({ effects: setAnchors.of([{ id: "t", parts: [[6, at]] }]), annotations: Transaction.addToHistory.of(false) }).state;
  st = st.update({ changes: { from: 5, to: at }, userEvent: "delete" }).state;
  st = st.update({ changes: { from: 0, insert: "ab" }, annotations: Transaction.addToHistory.of(false) }).state;
  eq("deleted, then an edit outside undo", [st.doc.toString(), anchorsIn(st).has("t")], ["abstart", false]);
  undo({ state: st, dispatch: tr => { st = tr.state; } });
  eq("undo: text and anchor back at their place", [st.doc.toString(), anchorsIn(st).get("t")?.parts], ["abstart " + AI, [[8, at + 2]]]);
}
