// Stage 3 S3 (design baseline 1.0 board 9): 「这篇笔记的讨论」. One list per note: those in the note (by where they
// stand), then the kept ones whose place is gone ("原文位置已失效") or that you took off. What you can do with one:
// go there, question or answer into the note, save as a note, unlink, delete (asked twice in the list), link again.
// Only fake senders and made-up notes.
import { eq } from "./harness";
import { noteKey, setup, tick } from "./task-kit";
import { pastAct, pastRows, talkNoteName, talkNoteText, type PastDeps } from "../src/services/note-talks";
import { actsFor, tabOf } from "../src/editor/past-panel";
import { talkUi } from "../src/editor/talk-ui";
import type { KeptTalk } from "../src/discuss/history-format";

const deps = (k: ReturnType<typeof setup>, saved: [string, string][] = [], said: string[] = []): PastDeps => ({
  noteOf: v => k.paths.get(v.state.facet(noteKey)) ?? "",
  saveNote: async (name, text) => { saved.push([name, text]); return name + ".md"; }, say: t => { said.push(t); },
});
const kept = (k: ReturnType<typeof setup>) => (k.hist.text ? (JSON.parse(k.hist.text) as { talks: KeptTalk[] }).talks : []);

await (async () => {
  const k = setup();
  await k.tasks.loadHistory();
  const doc = "# Limits\n\nFirst idea.\n\nSecond idea.\n\nThird idea.";
  const e = k.editor(doc, doc.length, "lim.md");
  const d = deps(k), saved: [string, string][] = [];
  const dd = { ...d, saveNote: async (name: string, text: string) => { saved.push([name, text]); return name + ".md"; } };
  const at = (s: string) => e.doc.indexOf(s) + s.length;
  k.tasks.sendAt(e.view, at("Third idea."), "third?", true);
  k.tasks.sendAt(e.view, at("First idea."), "first?", false);
  e.moveTo(0); // you go on writing elsewhere
  await tick(); k.sent[0].ok("Third answer."); k.sent[1].ok("First answer."); await tick();
  e.moveTo(at("First idea.")); await tick(); e.esc(); e.moveTo(0); await tick();
  const rows = pastRows(k.tasks, e.v.state, "lim.md");
  eq("rows: in the order they stand in the note, with their state and where they are", rows.map(r => [r.request, r.kind, r.where, tabOf(r.kind)]),
    [["first?", "kept", "「First idea」那句", "past"], ["third?", "fresh", "「Third idea」那句", "fresh"]]);
  eq("actions: in the note → open, question, answer, save, unlink, delete", actsFor(rows[0]), ["open", "question", "answer", "note", "unlink", "delete"]);

  // open: the cursor goes there and the discussion opens
  eq("open: goes there and opens it", [pastAct(k.tasks, dd, e.view, rows[1], "open"), e.sel[0], e.v.state.field(talkUi).open.includes(rows[1].talk!)], [true, at("Third idea."), true]);
  e.moveTo(0);
  // question into the note: its own line below the place, one undo
  const before = e.doc;
  pastAct(k.tasks, dd, e.view, rows[1], "question");
  eq("question: kept in the note on its own line under the place", e.doc, before.replace("Third idea.", "Third idea.\nthird?"));
  e.undo();
  eq("question: one undo takes it out", e.doc, before);
  // save as a note
  pastAct(k.tasks, dd, e.view, rows[1], "note"); await tick();
  eq("save as a note: named by the question, says where it is from, the whole discussion", [saved[0]?.[0], saved[0]?.[1].includes("[[lim]]"), saved[0]?.[1].includes("**问：** third?\n\nThird answer.")], ["讨论 - third", true, true]);
  // answer into the note: taken like Tab (the discussion is reached from the answer)
  pastAct(k.tasks, dd, e.view, rows[1], "answer"); await tick();
  eq("answer: put in at its place, reached from it", [e.doc.includes("Third idea.\n\nThird answer.") || e.doc.includes("Third idea.Third answer."), e.anchors.length], [true, 1]);
  await k.tasks.history.flush();

  // unlink: off its place, kept, listed as not linked
  const r2 = pastRows(k.tasks, e.v.state, "lim.md");
  const first = r2.find(r => r.request === "first?")!;
  const docNow = e.doc;
  eq("unlink: done, the note itself untouched", [pastAct(k.tasks, dd, e.view, first, "unlink"), e.doc === docNow, e.marks.length], [true, true, 0]);
  await k.tasks.history.flush();
  const r3 = pastRows(k.tasks, e.v.state, "lim.md");
  eq("unlink: still kept, listed after those in the note as not linked", r3.map(r => [r.request, r.kind, r.where]), [["third?", "read", "「Third answer」那句"], ["first?", "loose", "没有关联位置"]]);
  eq("unlink: kept on this device with no place", kept(k).filter(t => t.rounds[0].request === "first?").map(t => [t.lost, t.place]), [[true, undefined]]);
  eq("actions: not linked → link at the cursor, question, answer, save, delete", actsFor(r3[1]), ["relink", "question", "answer", "note", "delete"]);
  // reopened: an unlinked one is not put back anywhere by itself
  k.tasks.stop(); await tick();
  const two = setup();
  two.hist.text = k.hist.text;
  await two.tasks.loadHistory();
  const back = two.editor(docNow, 0, "lim.md"); await tick();
  eq("restart: not linked stays not linked (never put back by guessing)", [back.marks.length, pastRows(two.tasks, back.v.state, "lim.md").map(r => r.kind)], [0, ["read", "loose"]]);
  // relink at the cursor: its answer was not taken, so it waits there again
  back.moveTo(back.doc.indexOf("Second idea.") + "Second idea.".length);
  const loose = pastRows(two.tasks, back.v.state, "lim.md")[1];
  eq("relink: waits at the cursor again, as a request from the box", [pastAct(two.tasks, deps(two), back.view, loose, "relink"), back.marks.map(m => [m.from, !!m.point]), two.tasks.board.list().map(t => t.state)], [true, [[back.doc.indexOf("Second idea.") + 12, true]], ["ready"]]);
  await two.tasks.history.flush();
  eq("relink: kept with its new place, not lost any more", kept(two).filter(t => t.rounds[0].request === "first?").map(t => [!!t.lost, t.place?.left.endsWith("Second idea.")]), [[false, true]]);
  // delete: gone from the list and from this device
  const third = pastRows(two.tasks, back.v.state, "lim.md").find(r => r.request === "third?")!;
  const docB = back.doc;
  eq("delete: gone, the note itself untouched (its answer stays as your text)", [pastAct(two.tasks, deps(two), back.view, third, "delete"), back.doc === docB, back.anchors.length], [true, true, 0]);
  await two.tasks.history.flush();
  eq("delete: forgotten on this device", kept(two).map(t => t.rounds[0].request), ["first?"]);
})();

// ---- a place that is gone: "原文位置已失效", link again on the selected text; answer of a lost one goes in -------------
await (async () => {
  const k = setup();
  await k.tasks.loadHistory();
  const e = k.editor("Alpha line.\n\nBeta line.", 11, "g.md");
  k.tasks.sendAt(e.view, 11, "about alpha", false);
  await tick(); k.sent[0].ok("Alpha answer."); await tick();
  e.moveTo(11); e.tab(); await tick();
  await k.tasks.history.flush();
  k.tasks.stop(); await tick();
  const two = setup();
  two.hist.text = k.hist.text;
  await two.tasks.loadHistory();
  const back = two.editor("Something else entirely.\n\nBeta line.", 0, "g.md"); await tick();
  const rows = pastRows(two.tasks, back.v.state, "g.md");
  eq("lost: listed with 原文位置已失效", rows.map(r => [r.request, r.kind, r.where]), [["about alpha", "lost", "原文位置已失效"]]);
  const said: string[] = [];
  back.moveTo(back.doc.indexOf("\n\n") + 1); // an empty line, nothing selected
  eq("relink on an empty line with nothing selected: says what to do, nothing changes", [pastAct(two.tasks, deps(two, [], said), back.view, rows[0], "relink"), said[0], back.anchors.length], [false, "先把光标放到要关联的那段文字上（或选中它）", 0]);
  back.select(0, 9);
  eq("relink on selected text: reached from that text now", [pastAct(two.tasks, deps(two), back.view, rows[0], "relink"), back.anchors.map(a => [a.from, a.to])], [true, [[0, 9]]]);
  eq("relink: in the list as read, at that place", pastRows(two.tasks, back.v.state, "g.md").map(r => [r.kind, r.to]), [["read", 9]]);
  // another lost one: its answer goes in at the cursor and it is linked there
  const three = setup();
  three.hist.text = k.hist.text;
  await three.tasks.loadHistory();
  const c = three.editor("Nothing alike.\n\n", 16, "g.md"); await tick();
  const lost = pastRows(three.tasks, c.v.state, "g.md")[0];
  eq("answer of a lost one: in at the cursor, and the discussion is reached from it", [pastAct(three.tasks, deps(three), c.view, lost, "answer"), c.doc, c.anchors.map(a => c.doc.slice(a.from, a.to))], [true, "Nothing alike.\n\nAlpha answer.", ["Alpha answer."]]);
})();

// ---- the note of its own ---------------------------------------------------------------------------------------------
eq("note name: no characters a file name may not have, not too long", [talkNoteName("a/b: c?"), talkNoteName("x".repeat(80)).length, talkNoteName("  ")], ["讨论 - a b c", "讨论 - ".length + 40, "讨论 - 未命名"]);
eq("note text: title, where from, every round", talkNoteText([{ request: "Why?", answer: "Because.", taken: true }, { request: "More?", answer: " Yes. ", taken: false }], "Work/n.md", Date.UTC(2026, 11, 20)),
  "# Why?\n\n> 讨论，来自 [[n]] · 2026-12-20\n\n**问：** Why?\n\nBecause.\n\n**问：** More?\n\nYes.\n");

// ---- spec v0.9 T3: several places look the same → 「位置不确定」, never put at one of them -----------------------------
await (async () => {
  const k = setup();
  await k.tasks.loadHistory();
  const before = "Words before it, a sentence that is long enough to fill the context.\n\n";
  const para = "The same paragraph, word for word.";
  const after = "\n\nWords after it, also a sentence long enough to fill all the context.";
  const mid = before + para + after, doc = "Head of the note.\n\n" + mid + "\n\nTail.";
  const e = k.editor(doc, doc.indexOf(para) + para.length, "u.md");
  k.tasks.sendAt(e.view, doc.indexOf(para) + para.length, "what about it", true);
  await tick(); k.sent[0].ok("An answer."); await tick();
  await k.tasks.history.flush();
  k.tasks.stop(); await tick();
  const two = setup();
  two.hist.text = k.hist.text;
  await two.tasks.loadHistory();
  const twice = "Head of the note.\n\n" + mid + "\n\n" + mid + "\n\nTail.";
  const back = two.editor(twice, 0, "u.md"); await tick();
  const rows = pastRows(two.tasks, back.v.state, "u.md");
  eq("two places fit: listed as 位置不确定, not placed at either", [rows.map(r => [r.kind, r.unsure, r.where]), back.marks.length], [[["lost", true, "位置不确定"]], 0]);
  back.moveTo(twice.lastIndexOf(para) + para.length);
  eq("指出是哪一处: linked where the cursor is", pastAct(two.tasks, deps(two), back.view, rows[0], "relink"), true);
  await two.tasks.history.flush();
  eq("…not unsure any more", kept(two).map(t => [!!t.lost, !!t.unsure]), [[false, false]]);
})();
