// Spec v0.9 T5 AI 痕迹: what AI writes into a note is kept as a record (where, from which discussion, what was asked),
// follows your edits (words you rewrite leave it), comes back with undo, is found again only for sure, and goes with
// the note's file (backup, import, rename). A stand-in editor and a fake AI only.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { EditorState, StateEffect, Transaction } from "@codemirror/state";
import { talkBlockHost } from "../src/services/task-hosts";
import { TRACE } from "../src/editor/trace-mark";
import { anchorsIn } from "../src/editor/anchor-field";
import { History } from "../src/discuss/history";
import { readAdopt } from "../src/discuss/adopt-format";
import { exportText, readExportAdopts } from "../src/discuss/history-format";

const traceIds = (st: Parameters<typeof anchorsIn>[0]) => [...anchorsIn(st).keys()].filter(k => k.startsWith(TRACE));

// ── one insertion is one record and one line in the discussion, also where another part of the editor filters it
// (CodeMirror extends such a step twice; retest 12-27: every insertion was kept twice)
await (async () => {
  const k = setup(), e = k.editor("# Coffee\n\nBeans 15 g.\n\n", 0, "n.md"), box = talkBlockHost(k.tasks, () => false, undefined, k.traces["d"].noteOf);
  e.v.dispatch({ effects: StateEffect.appendConfig.of(EditorState.transactionFilter.of(tr => (tr.docChanged ? [tr, { annotations: Transaction.addToHistory.of(true) }] : tr))) });
  k.tasks.sendAt(e.view, e.doc.indexOf("g.") + 2, "two parts", true); await tick();
  k.sent[0].ok("The first part.\n\nThe second part."); await tick();
  const talk = k.tasks.board.list()[0].talk, went = () => box.used!(e.v.state, talk, 0).map(u => u.where);
  k.tasks.put(e.view, talk);
  eq("filtered on its way in: still one record, one line", [k.tasks.history.store.adoptsIn("n.md").length, went()], [1, ["「Coffee」下"]]);
  const rec = k.tasks.history.store.adoptsIn("n.md")[0];
  k.tasks.history.store.putAdopt({ ...rec, id: rec.id + "x" });
  eq("two records of the same one, kept by an earlier build: one line", went().length, 1);
  const opened: string[] = [], other = k.editor("Mine.", 5, "o.md");
  k.tasks.sources.open = async x => { opened.push(`${x.path}#${x.heading}: ${x.quote}`); };
  box.used!(other.v.state, talk, 0)[0].go(other.view);
  eq("from its own tab or another note: that note opens at those words", opened, ["n.md#Coffee: The first part.\n\nThe second part."]);
  e.undo();
  eq("undone: no line at once, before the record goes", [k.tasks.history.store.adoptsIn("n.md").length, went()], [2, []]);
})();

// ── written in, followed, undone
await (async () => {
  const k = setup();
  const e = k.editor("# Intro\n\nSome text here.\n\nEnd.", 0, "n.md");
  k.tasks.sendAt(e.view, 15, "write a line", true); await tick();
  k.sent[0].ok("AI wrote this sentence for you."); await tick();
  const talk = k.tasks.board.list()[0].talk;
  eq("nothing recorded before it goes in", k.tasks.history.store.adoptsIn("n.md").length, 0);
  k.tasks.put(e.view, talk);
  const recs = k.tasks.history.store.adoptsIn("n.md");
  eq("put in: one record, AI 插入, what was asked, the words", [recs.length, recs[0]?.kind, recs[0]?.request, recs[0]?.parts.map(p => p.text)], [1, "insert", "write a line", ["AI wrote this sentence for you."]]);
  eq("…and its anchor in the note", traceIds(e.v.state).length, 1);
  // you change one word in the middle: only that word leaves it
  const at = e.doc.indexOf("sentence");
  e.v.dispatch({ changes: { from: at, to: at + "sentence".length, insert: "line" }, userEvent: "input.type" });
  k.traces.sync(e.view);
  eq("one word changed: the rest is still AI's, in two parts", k.tasks.history.store.adoptsIn("n.md")[0]?.parts.map(p => p.text), ["AI wrote this ", " for you."]);
  // you rewrite all of it: the record goes; undo brings both back
  const a = anchorsIn(e.v.state).get(traceIds(e.v.state)[0])!.parts;
  e.v.dispatch({ changes: { from: a[0][0], to: a[a.length - 1][1], insert: "My own words." }, userEvent: "input.type" });
  k.traces.sync(e.view);
  eq("all of it rewritten by you: no trace left", [traceIds(e.v.state).length, k.tasks.history.store.adoptsIn("n.md").length], [0, 0]);
  e.undo(); k.traces.sync(e.view);
  eq("undo (your two edits were one step): the words and the record are back", [traceIds(e.v.state).length, k.tasks.history.store.adoptsIn("n.md").length], [1, 1]);
  // info and 已核对
  const id = traceIds(e.v.state)[0].slice(TRACE.length);
  eq("its card: AI 插入, what was asked, not checked", [k.traces.info(id)?.kind, k.traces.info(id)?.request, k.traces.info(id)?.checked], ["insert", "write a line", false]);
  k.traces.check(e.view, id, true);
  eq("✓ 已核对: kept as checked (still AI's)", [k.traces.info(id)?.checked, k.tasks.history.store.adoptsIn("n.md").length], [true, 1]);
  // the same note opened in another editor: found for sure → drawn
  const e2 = k.editor(e.doc, 0, "n.md");
  k.traces.restore(e2.view);
  eq("opened again: found for sure, drawn on the same words", traceIds(e2.v.state).map(x => anchorsIn(e2.v.state).get(x)!.parts.map(([p, q]) => e2.doc.slice(p, q))), [["AI wrote this sentence for you."]]);
  // changed outside Obsidian so it is not there for sure: not drawn (never a guess; several places = the same, see anchors.test)
  const e3 = k.editor(e.doc.replace("AI wrote this", "Someone wrote this"), 0, "n.md");
  k.traces.restore(e3.view);
  eq("not found for sure: nothing marked, the record kept", [traceIds(e3.v.state).length, k.tasks.history.store.adoptsIn("n.md").length], [0, 1]);
  // a note where AI is off gets no new record
  k.s.aiOffPaths = ["Private/"];
  const e4 = k.editor("Text.\n\nMore.", 5, "Private/p.md");
  k.tasks.sendAt(e4.view, 5, "q2", true); await tick();
  eq("AI off there: (not even asked)", k.sent.length, 1);
  k.s.aiOffPaths = [];
  k.s.traceKeep = false;
  const e5 = k.editor("Other.\n\nText.", 6, "o.md");
  k.tasks.sendAt(e5.view, 6, "q3", true); await tick();
  k.sent[1].ok("Another answer."); await tick();
  k.tasks.put(e5.view, k.tasks.board.list().find(t => t.request === "q3")!.talk);
  eq("「记录 AI 写入的内容」 off: written in, no record", [e5.doc.includes("Another answer."), k.tasks.history.store.adoptsIn("o.md").length], [true, 0]);
})();

// ── a rewrite reviewed: only the changes taken; the old text only when you keep it
await (async () => {
  for (const before of [false, true]) {
    const k = setup();
    k.s.traceBefore = before;
    const old = "The model is fast and the data is clean in every single test we ran.";
    const e = k.editor(old + "\n\nNext.", 0, "r.md");
    k.tasks.sendAt(e.view, old.length, "rewrite", false, undefined, { from: 0, to: old.length }); await tick();
    k.sent[0].ok("The model is quick and the data is clean in every single test we did."); await tick();
    e.moveTo(old.length);
    const { reviewKey } = await import("../src/editor/review");
    reviewKey(e.view, "left"); reviewKey(e.view, "left"); reviewKey(e.view, "turn"); e.tab(); // the first one put back
    const r = k.tasks.history.store.adoptsIn("r.md")[0];
    eq(`review taken${before ? " (原文 kept)" : ""}: AI 改写, only the words changed, old text ${before ? "kept" : "not kept"}`, [r?.kind, r?.parts.map(p => p.text), r?.before], ["rewrite", ["did"], before ? "ran" : undefined]);
  }
})();

// ── stored with the note's file; rename, delete, backup
{
  const h = new History({ now: () => 5, days: () => 36500, mayKeep: p => !p.some(x => x.startsWith("Off/")) });
  const part = { from: 0, to: 4, text: "Word", left: "", right: " rest", sum: "0000abcd:9" };
  const talk = { key: "t1", mode: "deep" as const, note: "a.md", paths: ["a.md"], source: "", seen: "", rounds: [{ request: "q", answer: "Word", taken: true }], startedAt: 1, usedAt: 1 };
  h.put(talk);
  h.putAdopt({ id: "x1", note: "a.md", kind: "insert", talk: "t1", round: 0, request: "q", parts: [part], at: 2 });
  h.putAdopt({ id: "x2", note: "b.md", kind: "insert", talk: "t1", round: 0, request: "q", parts: [part], at: 3 });
  eq("AI off there: never kept", h.putAdopt({ id: "x3", note: "Off/c.md", kind: "insert", request: "q", parts: [part], at: 3 }), false);
  const files = h.changes();
  eq("each record in the file of the note it went into (b.md: a file with only that)", [...files.values()].map(t => JSON.parse(t) as { talks: unknown[]; adopts?: unknown[] }).map(f => [f.talks.length, f.adopts?.length ?? 0]).sort(), [[0, 1], [1, 1]]);
  const back = new History({ now: () => 5, days: () => 36500, mayKeep: () => true });
  back.load(files);
  eq("read back as kept; a file with records only is not taken for empty", [back.adoptsOf("t1").map(a => a.id), back.dirty], [["x1", "x2"], false]);
  eq("a record with a broken part is left out", readAdopt({ id: "y", note: "a.md", request: "", at: 1, parts: [{ from: 5, to: 2, text: "", left: "", right: "" }] }), undefined);
  back.renamed("b.md", "Sub/b2.md");
  eq("renamed in Obsidian: the record goes along", back.adopt("x2")?.note, "Sub/b2.md");
  back.talkDeleted("t1", false);
  eq("its discussion deleted: the traces stay, 「原讨论已删除」", [back.adoptsOf("t1").length, back.adopt("x1")?.talkGone], [2, true]);
  back.talkDeleted("t1", true);
  eq("…deleted with 「同时删除它留下的 AI 痕迹」: gone", back.adoptsOf("t1").length, 0);
  const text = exportText(h.list(), 5, h.allAdopts());
  eq("backup: what AI wrote in is in it", readExportAdopts(text).map(a => a.id), ["x1", "x2"]);
  const into = new History({ now: () => 5, days: () => 36500, mayKeep: () => true });
  eq("import with 两份都留: the copies' traces point at the copy", [into.mergeAdopts(readExportAdopts(text), new Map([["t1", "t1-copy"]])), into.adopt("x1")?.talk], [2, "t1-copy"]);
  eq("…an import never replaces a record already here", into.mergeAdopts([{ ...readExportAdopts(text)[0], request: "changed" }]), 0);
  into.clearAdopts();
  eq("清除 AI 痕迹: none left", into.allAdopts().length, 0);
}
