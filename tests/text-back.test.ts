// The text a discussion stands at is deleted by hand and comes back (Ctrl+Z): whatever happened in between, the list of
// this note has exactly one row for it, it is linked again as the same discussion, and its record is kept and goes on.
// One you deleted or took off its place stays that way. Only fake senders and made-up notes.
import { isolateHistory } from "@codemirror/commands";
import { eq } from "./harness";
import { noteKey, setup, tick } from "./task-kit";
import { pastAct, pastRows, removeTalk, type PastDeps } from "../src/services/note-talks";
import { TalkTabs } from "../src/services/talk-tabs";
import type { KeptTalk } from "../src/discuss/history-format";

type Kit = ReturnType<typeof setup>;
const NOTE = "tea.md", HEAD = "Tea notes.", SAID = "Green tea likes cooler water.", DOC = HEAD + "\n\nLast line.";
const deps = (k: Kit, said: string[] = []): PastDeps => ({ noteOf: v => k.paths.get(v.state.facet(noteKey)) ?? "", say: t => { said.push(t); } });
const kept = (k: Kit) => (k.hist.text ? (JSON.parse(k.hist.text) as { talks: KeptTalk[] }).talks : []);
const rows = (k: Kit, e: ReturnType<Kit["editor"]>) => pastRows(k.tasks, e.v.state, NOTE).map(r => [r.kind, r.request, r.rounds]);
const waits = async () => { for (let i = 0; i < 4; i++) await tick(); };

/** A discussion whose answer stands in the note as its own text, kept on disk. */
async function put() {
  const k = setup();
  await k.tasks.loadHistory();
  const e = k.editor(DOC, HEAD.length, NOTE);
  k.tasks.sendAt(e.view, HEAD.length, "how hot", false);
  await tick(); k.sent[0].ok(SAID); await tick();
  e.moveTo(HEAD.length); e.tab(); await waits();
  await k.tasks.history.flush();
  const at = e.doc.indexOf(SAID), talk = e.anchors[0].talk;
  const cut = (userEvent = "delete.selection") => e.v.dispatch({ changes: { from: at, to: at + SAID.length }, selection: { anchor: at }, userEvent });
  return { k, e, at, talk, cut, key: k.tasks.history.keyOf(talk)! };
}

// ---- deleted, then Ctrl+Z right away ---------------------------------------------------------------------------------
await (async () => {
  const { k, e, at, talk, cut, key } = await put();
  eq("in the note: one row", rows(k, e), [["read", "how hot", 1]]);
  cut();
  eq("its text deleted: still one row at once, said as gone, before anything is saved", rows(k, e), [["lost", "how hot", 1]]);
  await waits();
  e.undo();
  eq("Ctrl+Z: linked again in the same step, one row", [rows(k, e), e.anchors], [[["read", "how hot", 1]], [{ talk, from: at, to: at + SAID.length }]]);
  await waits(); await k.tasks.history.flush();
  eq("kept as before, not lost", kept(k).map(t => [t.key, !!t.lost]), [[key, false]]);
  e.redo();
  eq("Ctrl+Y: gone again, one row", [e.anchors.length, rows(k, e)], [0, [["lost", "how hot", 1]]]);
  e.undo(); await waits(); e.undo(); await waits();
  eq("Ctrl+Z once more: the request is back with its answer, one row", [e.doc, rows(k, e).length, e.marks.length, k.tasks.board.list().map(t => t.state)], [DOC, 1, 1, ["ready"]]);
  await k.tasks.history.flush();
  eq("…and one record", kept(k).map(t => [t.key, !!t.lost, t.rounds.map(r => r.taken)]), [[key, false, [false]]]);
})();

// ---- deleted, saved as lost, then Ctrl+Z much later --------------------------------------------------------------------
await (async () => {
  const { k, e, talk, cut, key } = await put();
  cut(); await k.tasks.history.flush();
  eq("saved meanwhile: the record says its place is gone", [kept(k).map(t => !!t.lost), rows(k, e)], [[true], [["lost", "how hot", 1]]]);
  e.undo();
  eq("a late Ctrl+Z: one row at once", rows(k, e), [["read", "how hot", 1]]);
  await waits(); await k.tasks.history.flush(); await waits();
  eq("still one after the next saving, as the same discussion, not lost", [rows(k, e), e.anchors.map(a => a.talk), kept(k).map(t => [t.key, !!t.lost])], [[["read", "how hot", 1]], [talk], [[key, false]]]);
  eq("going on with it", k.tasks.followUp(e.view, talk, "and oolong?"), "sent");
  await tick(); k.sent[1].ok("A little hotter."); await waits(); await k.tasks.history.flush();
  eq("…is kept: both rounds in the one record", kept(k).map(t => [t.key, t.rounds.map(r => r.answer)]), [[key, [SAID, "A little hotter."]]]);
})();

// ---- deleted letter by letter, and pasted back instead of undone ---------------------------------------------------------
await (async () => {
  const { k, e, at, talk } = await put();
  for (let i = SAID.length; i > 0; i--) e.v.dispatch({ changes: { from: at + i - 1, to: at + i }, selection: { anchor: at + i - 1 }, userEvent: "delete.backward" });
  eq("Backspace until nothing is left: one row, gone", rows(k, e), [["lost", "how hot", 1]]);
  while (!e.doc.includes(SAID)) e.undo();
  eq("undone: the whole answer is its place again, not the last letter", e.anchors, [{ talk, from: at, to: at + SAID.length }]);
  e.v.dispatch({ changes: { from: at, to: at + SAID.length }, userEvent: "delete.cut" });
  await k.tasks.history.flush();
  const end = e.doc.length;
  e.v.dispatch({ changes: { from: end, insert: "\n\n" + SAID }, userEvent: "input.paste" });
  await k.tasks.history.flush(); await waits();
  eq("cut and pasted further down: found there, one row, the same discussion", [rows(k, e), e.anchors], [[["read", "how hot", 1]], [{ talk, from: end + 2, to: end + 2 + SAID.length }]]);
})();

// ---- what you deleted or took off stays that way ---------------------------------------------------------------------------
await (async () => {
  for (const saved of [false, true]) {
    const { k, e, cut } = await put();
    cut();
    if (saved) await k.tasks.history.flush();
    const [row] = pastRows(k.tasks, e.v.state, NOTE);
    removeTalk(k.tasks, { ...(row.talk === undefined ? {} : { talk: row.talk }), key: row.key! });
    eq("deleted from its row while its text is gone", [rows(k, e), saved], [[], saved]);
    e.undo(); await waits(); await k.tasks.history.flush(); await waits();
    eq("Ctrl+Z gives the text back, never the discussion", [e.doc.includes(SAID), e.anchors.length, rows(k, e), kept(k).length], [true, 0, [], 0]);
  }
  const { k, e, cut } = await put();
  const [row] = pastRows(k.tasks, e.v.state, NOTE);
  pastAct(k.tasks, deps(k), e.view, row, "unlink");
  cut(); e.undo(); await waits(); await k.tasks.history.flush(); await waits();
  eq("taken off its place: stays off, one row, still kept", [e.anchors.length, rows(k, e), kept(k).length], [0, [["loose", "how hot", 1]], 1]);
})();

// ---- taken off its place while it goes on in a tab (user 12-27: 「我没动，怎么突然又变了」) -----------------------------------------
await (async () => {
  const { k, e, cut, key } = await put();
  const tabs = new TalkTabs(k.tasks, { noteOf: v => k.paths.get(v.state.facet(noteKey)) ?? "", lastEditor: () => e.view, say: () => {}, copy: () => {} });
  pastAct(k.tasks, deps(k), e.view, pastRows(k.tasks, e.v.state, NOTE)[0], "unlink");
  const talk = tabs.live(key)!, same = async () => { await waits(); await k.tasks.history.flush(); await waits(); return [e.anchors.length, rows(k, e), tabs.floating(talk), tabs.whereOf(talk, key).where]; };
  const off = [0, [["loose", "how hot", 1]], true, "没有关联位置"];
  eq("it stays off with its text still there, through a saving", await same(), off);
  k.tasks.restore(e.view);
  eq("…and when its note is opened again", await same(), off);
  cut(); await waits(); e.undo();
  eq("…and when that text goes and comes back", await same(), off);
  k.tasks.follow.followUp(null, talk, "and oolong?"); await tick(); k.sent[1].ok("A little hotter.");
  eq("…and after it went on in its tab", (await same()).slice(0, 2), [0, [["loose", "how hot", 2]]]);
  const k2 = setup();
  k2.hist.text = k.hist.text;
  await k2.tasks.loadHistory();
  const e2 = k2.editor(e.doc, 0, NOTE), tabs2 = new TalkTabs(k2.tasks, { noteOf: () => NOTE, lastEditor: () => e2.view, say: () => {}, copy: () => {} });
  tabs2.live(key); k2.tasks.restore(e2.view); await waits(); await k2.tasks.history.flush(); await waits();
  eq("…and after Obsidian was started again", [e2.anchors.length, rows(k2, e2).length], [0, 1]);
  e.moveTo(e.doc.indexOf(SAID) + 2);
  eq("until you link it yourself", [pastAct(k.tasks, deps(k), e.view, pastRows(k.tasks, e.v.state, NOTE)[0], "relink"), rows(k, e), tabs.floating(talk), e.marks.length + e.anchors.length], [true, [["kept", "how hot", 2]], false, 1]);
})();

// ---- linked to other text while its own was gone ---------------------------------------------------------------------------
await (async () => {
  const { k, e, talk, cut } = await put();
  cut();
  e.moveTo(e.doc.indexOf("Last line.") + 3);
  eq("linked again before anything was saved", pastAct(k.tasks, deps(k), e.view, pastRows(k.tasks, e.v.state, NOTE)[0], "relink"), true);
  eq("one row, at the new text", [rows(k, e), e.anchors.map(a => [a.talk, e.doc.slice(a.from, a.to)])], [[["read", "how hot", 1]], [[talk, "Last line."]]]);
  e.undo(); await waits(); await k.tasks.history.flush(); await waits();
  eq("Ctrl+Z gives the old text back; it stays where you linked it", [e.doc.includes(SAID), rows(k, e), e.anchors.map(a => e.doc.slice(a.from, a.to))], [true, [["read", "how hot", 1]], ["Last line."]]);
})();

// ---- open in a tab while its text is gone -----------------------------------------------------------------------------------
await (async () => {
  const { k, e, talk, cut, key } = await put();
  const tabs = new TalkTabs(k.tasks, { noteOf: v => k.paths.get(v.state.facet(noteKey)) ?? "", lastEditor: () => e.view, say: () => {}, copy: () => {} });
  cut(); await k.tasks.history.flush();
  eq("goes on in a tab as the same discussion; the list still has its row", [tabs.live(key), tabs.floating(talk), rows(k, e)], [talk, true, [["lost", "how hot", 1]]]);
  e.undo(); await waits();
  eq("Ctrl+Z: has its place again, in the tab too", [tabs.floating(talk), rows(k, e), e.anchors.length], [false, [["read", "how hot", 1]], 1]);
  cut(); await k.tasks.history.flush(); tabs.live(key);
  e.moveTo(e.doc.indexOf("Last line."));
  eq("or linked from its row in the list", [pastAct(k.tasks, deps(k), e.view, pastRows(k.tasks, e.v.state, NOTE)[0], "relink"), rows(k, e), k.tasks.follow.floats.size], [true, [["read", "how hot", 1]], 0]);
  await k.tasks.history.flush();
  eq("one record all along", kept(k).map(t => [t.key, !!t.lost]), [[key, false]]);
})();

// ---- AI is still answering when the text goes ---------------------------------------------------------------------------------
await (async () => {
  const { k, e, talk, cut, key } = await put();
  k.tasks.followUp(e.view, talk, "and oolong?"); await tick();
  cut(); await k.tasks.history.flush();
  const said: string[] = [];
  eq("one row; it can be linked when the answer is back", [rows(k, e), pastAct(k.tasks, deps(k, said), e.view, pastRows(k.tasks, e.v.state, NOTE)[0], "relink"), said.length], [[["lost", "how hot", 1]], false, 1]);
  k.sent[1].ok("A little hotter."); await waits(); await k.tasks.history.flush(); await k.tasks.history.flush();
  eq("the answer that came back is kept with it; it does not go onto the text next to where it was", [kept(k).map(t => [t.key, !!t.lost, t.rounds.length]), rows(k, e), e.marks.length + e.anchors.length], [[[key, true, 2]], [["lost", "how hot", 2]], 0]);
  // What you typed next is not sent: it stays in its line, also when the text is back, or when it is linked by hand
  const f = k.tasks.follow;
  f.drafts.set(talk, "and black tea?");
  e.undo(); await waits(); await k.tasks.history.flush(); await waits();
  eq("Ctrl+Z: at its own sentence again, what you typed is still there", [rows(k, e), e.anchors.map(a => [a.talk, e.doc.slice(a.from, a.to)]), f.drafts.get(talk)], [[["fresh", "how hot", 2]], [[talk, SAID]], "and black tea?"]);
  cut(); await k.tasks.history.flush();
  e.moveTo(e.doc.length);
  eq("linked by hand: it waits there under a new number", pastAct(k.tasks, deps(k), e.view, pastRows(k.tasks, e.v.state, NOTE)[0], "relink"), true);
  const now = k.tasks.history.talkOf(key)!;
  eq("…and what you typed went along", [now === talk, f.drafts.get(now), f.drafts.has(talk)], [false, "and black tea?", false]);
  // A question held back after all goes back into its line, before what was typed there since
  f.keep(now, { text: "first of all", quote: "cooler water" });
  eq("kept in its line with what was put on it, never in place of other words", [f.drafts.get(now), f.quotes.get(now)], ["first of all\nand black tea?", ["cooler water"]]);
})();

// ---- a request that waits, deleted with its line --------------------------------------------------------------------------------
await (async () => {
  const k = setup();
  await k.tasks.loadHistory();
  const e = k.editor(HEAD + "\n\n", HEAD.length + 2, NOTE);
  e.type(";;;why cooler"); e.tab(); await tick(); k.sent[0].ok("Less bitter."); await waits(); await k.tasks.history.flush();
  const from = HEAD.length + 2;
  e.v.dispatch({ changes: { from, to: e.doc.length }, userEvent: "delete.selection", annotations: isolateHistory.of("full") }); await waits();
  eq("a request line deleted while its answer waits: one row", rows(k, e).map(r => r[0]), ["lost"]);
  e.undo(); await waits(); await k.tasks.history.flush(); await waits();
  eq("Ctrl+Z: the request and its answer are back, one row, one record", [rows(k, e).length, rows(k, e)[0][0] !== "lost", k.tasks.board.list().map(t => t.versions), kept(k).map(t => !!t.lost)], [1, true, [["Less bitter."]], [false]]);
})();
