// Stage 3 S0 (design baseline 1.0): one record for every discussion (";;" and ";;;"), with a stable name, what was asked
// and what came back, when, and where in its note it was asked. One file per note, the 0.5.2 file upgraded, an export
// that reads back as it was. Only fake files, fake senders.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { ADVISE_TALKS, History, KeptTalk } from "../src/discuss/history";
import { exportText, fileOf, fileText, readExport, readFile } from "../src/discuss/history-format";
import { mayKeep } from "../src/services/history-host";

const saved = (text: string | null) => (text ? (JSON.parse(text) as { talks: KeptTalk[] }).talks : []);

// ---- a request from the box comes back after a restart (0.5.3 lost it: its request was never in the note) --------
await (async () => {
  const one = setup();
  await one.tasks.loadHistory();
  const e = one.editor("# Light\n\nIntro.\n\nend", 15, "Work/sky.md");
  one.tasks.sendAt(e.view, 15, "why is the sky blue", true);
  await tick(); one.sent[0].ok("Because of scattering."); await tick();
  await one.tasks.history.flush();
  const rec = saved(one.hist.text)[0];
  eq("box: kept with its place (the text around it, the headings above), as asked from the box", [rec?.boxed, rec?.mode, rec?.place?.at, rec?.place?.left, rec?.place?.right, rec?.place?.heads], [true, "deep", 15, "# Light\n\nIntro.", "\n\nend", ["Light"]]);
  one.tasks.stop(); await tick();

  const two = setup();
  two.hist.text = one.hist.text;
  await two.tasks.loadHistory();
  const back = two.editor("# Light\n\nIntro.\n\nend", 0, "Work/sky.md"); await tick();
  const t = two.tasks.board.list()[0];
  eq("box: reopened, the discussion waits at its place again, nothing sent", [!!t, t?.state, t?.boxed, back.marks.map(m => [m.from, !!m.point]), two.sent.length], [true, "ready", true, [[15, true]], 0]);
  eq("box: its rounds are back", two.tasks.desk.view(t.talk).rounds.map(r => r.answer), ["Because of scattering."]);
})();
await (async () => {
  // text written above it while closed: the place is found by the text right around it
  const one = setup();
  await one.tasks.loadHistory();
  const e = one.editor("A first paragraph.\n\nend", 20, "n.md");
  one.tasks.sendAt(e.view, 20, "a quick one", false);
  await tick(); one.sent[0].ok("Quick answer."); await tick();
  one.tasks.stop(); await tick();
  eq("box quick: a ;; discussion is kept as well, as quick", saved(one.hist.text).map(t => [t.mode, t.boxed]), [["quick", true]]);
  const two = setup();
  two.hist.text = one.hist.text;
  await two.tasks.loadHistory();
  const back = two.editor("Added later.\nA first paragraph.\n\nend", 0, "n.md"); await tick();
  eq("box quick: found again after text was added above (by the text around it)", [back.marks.map(m => m.from), two.tasks.board.list()[0]?.mode], [[33], "quick"]);
  back.moveTo(33);
  eq("box quick: back there, its answer shows in gray; Tab puts it in", [back.answer, back.tab(), back.doc], ["Quick answer.", true, "Added later.\nA first paragraph.\n\nQuick answer.end"]);
})();
await (async () => {
  // Seen in real Obsidian 12-27: AI only said what it lacks; closed and opened again, the lantern was gone
  const one = setup();
  await one.tasks.loadHistory();
  const e = one.editor("A first paragraph.\n\nend", 20, "n.md");
  one.tasks.sendAt(e.view, 20, "which is stronger", true);
  await tick(); one.sent[0].ok("<need>the other recipe</need>"); await tick(); await tick();
  one.tasks.stop(); await tick();
  const two = setup();
  two.hist.text = one.hist.text;
  await two.tasks.loadHistory();
  const back = two.editor("A first paragraph.\n\nend", 0, "n.md"); await tick();
  const t = two.tasks.board.list()[0], v = t && two.tasks.desk.view(t.talk);
  eq("only asked back so far: it waits at its place again, with what AI asked, nothing sent", [back.marks.map(m => m.from), v?.rounds.map(r => [r.request, !!r.asked]), !!t?.asked, two.sent.length, back.answer ?? ""], [[20], [["which is stronger", true]], true, 0, ""]);
  two.tasks.stop(); await tick();
  eq("…and it is not kept as lost", saved(two.hist.text).map(x => !!x.lost), [false]);
})();
await (async () => {
  // a request about selected text
  const one = setup();
  await one.tasks.loadHistory();
  const e = one.editor("Say hello wrld here", 0, "n.md");
  one.tasks.sendAt(e.view, 14, "fix spelling", false, undefined, { from: 4, to: 14 });
  await tick(); one.sent[0].ok("hello world"); await tick();
  one.tasks.stop(); await tick();
  eq("selection: the selected text is kept with the place", saved(one.hist.text)[0]?.place?.quote, "hello wrld");
  const two = setup();
  two.hist.text = one.hist.text;
  await two.tasks.loadHistory();
  const back = two.editor("Say hello wrld here", 0, "n.md"); await tick();
  back.moveTo(14);
  eq("selection: reopened, Tab still changes only that text", [back.tab(), back.doc], [true, "Say hello world here"]);
})();

// ---- the place follows your edits, without counting as used ---------------------------------------------------
await (async () => {
  const { tasks, sent, editor, hist } = setup();
  await tasks.loadHistory();
  const e = editor("Intro.\n\nend", 8, "n.md");
  tasks.sendAt(e.view, 8, "deep one", true);
  await tick(); sent[0].ok("Answer."); await tick();
  await tasks.history.flush();
  const used = saved(hist.text)[0].usedAt, writes = hist.writes;
  e.moveTo(0); e.type("New line.\n");
  await tasks.history.flush();
  const rec = saved(hist.text)[0];
  eq("moved: written text above moves its place; it does not count as used", [rec.place?.at, rec.usedAt === used, hist.writes - writes], [18, true, 1]);
  await tasks.history.flush();
  eq("moved: nothing changed → nothing written again", hist.writes - writes, 1);
})();

// ---- one file per note ---------------------------------------------------------------------------------------------
await (async () => {
  const { tasks, sent, editor, hist } = setup();
  await tasks.loadHistory();
  const a = editor("A.\n\n", 4, "a.md"), b = editor("B.\n\n", 4, "b.md");
  tasks.sendAt(a.view, 4, "for a", true); tasks.sendAt(b.view, 4, "for b", true);
  await tick(); sent[0].ok("A answer."); await tick(); sent[1].ok("B answer."); await tick();
  await tasks.history.flush();
  eq("files: one file per note", [...hist.files.keys()].sort(), [fileOf("a.md"), fileOf("b.md")].sort());
  const before = new Map(hist.files);
  a.moveTo(4); a.openBox(); a.tab();
  await tasks.history.flush();
  eq("files: a change in one note rewrites only its file", [hist.files.get(fileOf("b.md")) === before.get(fileOf("b.md")), hist.files.get(fileOf("a.md")) !== before.get(fileOf("a.md"))], [true, true]);
  tasks.renamed("a.md", "c.md"); await tasks.history.flush();
  eq("files: a renamed note's records move to the file of its new name", [hist.files.has(fileOf("a.md")), saved(hist.files.get(fileOf("c.md")) ?? null).map(t => t.note)], [false, ["c.md"]]);
})();

// ---- the 0.5.2 file ---------------------------------------------------------------------------------------------
await (async () => {
  const { tasks, hist } = setup();
  const now = Date.now();
  hist.legacy = JSON.stringify({ version: 1, talks: [
    { key: "k1", note: "Work/a.md", paths: ["Work/a.md"], source: ";;;old one", rounds: [{ request: "old one", answer: "Old answer.", taken: false }], seen: "", startedAt: now, usedAt: now },
    { key: "k2", note: "Work/b.md", paths: ["Work/b.md"], source: ";;;another", rounds: [{ request: "another", answer: "Taken.", taken: true }], seen: "", startedAt: now, usedAt: now - 1 },
  ] });
  await tasks.loadHistory(); await tasks.history.flush();
  eq("0.5.2 file: its records move into the new files (deep ones, as before), and it goes", [saved(hist.text).map(t => [t.key, t.mode]), [...hist.files.keys()].sort(), hist.legacy], [[["k1", "deep"], ["k2", "deep"]], [fileOf("Work/a.md"), fileOf("Work/b.md")].sort(), null]);
})();
await (async () => {
  // the new files could not be written: the old file stays, and is tried again
  const { tasks, hist } = setup();
  const now = Date.now();
  hist.legacy = JSON.stringify({ version: 1, talks: [{ key: "k1", note: "a.md", paths: ["a.md"], source: ";;;x", rounds: [{ request: "x", answer: "y", taken: false }], seen: "", startedAt: now, usedAt: now }] });
  const io = (tasks as unknown as { history: { d: { io: { write: (n: string, t: string) => Promise<void> } } } }).history.d.io;
  const write = io.write; let fail = true;
  io.write = async (n, t) => { if (fail) throw new Error("disk"); await write(n, t); };
  await tasks.loadHistory(); await tasks.history.flush();
  eq("0.5.2 file: kept while the new files cannot be written", [hist.legacy !== null, hist.files.size], [true, 0]);
  fail = false;
  await tasks.history.flush();
  eq("0.5.2 file: written next time, then it goes", [hist.legacy, hist.files.size], [null, 1]);
})();

// ---- export and import --------------------------------------------------------------------------------------------
{
  const h = new History({ days: () => 36500, mayKeep: p => mayKeep(p, []) });
  const now = Date.now();
  const rec = (key: string, usedAt: number, answer = "A."): KeptTalk => ({ key, mode: "quick", note: "n.md", paths: ["n.md"], source: ";;q", boxed: true, place: { at: 3, left: "ab", right: "cd", quote: "x", heads: ["H"] }, rounds: [{ request: "q", answer, taken: true }], seen: "", picks: [[0, [1]]], unread: true, startedAt: now, usedAt });
  h.put(rec("a", now)); h.put(rec("b", now - 5));
  const text = exportText(h.list(), now);
  eq("export: reads back exactly as kept (place, picks, unread and all)", readExport(text), h.list());
  eq("export: anything else is not taken for an export", [readExport("{}"), readExport("nope"), readExport(JSON.stringify({ version: 2, talks: [] }))], [null, null, null]);
  const g = new History({ days: () => 36500, mayKeep: p => mayKeep(p, []) });
  g.put(rec("a", now + 10, "Newer here."));
  g.absorb(fileOf("n.md"), fileText(readExport(text) ?? []));
  eq("another copy: a record of the same name that is newer here stays, with the round only the other has; the rest come in", [g.get("a")?.rounds.map(r => r.answer), !!g.get("b")], [["A.", "Newer here."], true]);
  const n = new History({ days: () => 36500, mayKeep: p => mayKeep(p, ["Private/"]) });
  n.absorb(fileOf("Private/p.md"), fileText([{ ...rec("p", now), note: "Private/p.md", paths: ["Private/p.md"] }]));
  eq("another copy: nothing comes in for a note where AI is off", n.size, 0);
}
{
  // a broken record in a file is left out, the others are read
  const { talks, bad } = readFile(JSON.stringify({ version: 2, talks: [{ key: "x" }, { key: "y", mode: "quick", note: "n.md", paths: ["n.md"], source: "", rounds: [{ request: "r", answer: "a", taken: false }], seen: "", startedAt: 0, usedAt: 0, place: { at: -1, left: "", right: "" } }] }));
  eq("file: broken entries left out, a wrong place forgotten", [talks.map(t => t.key), talks[0]?.place, bad], [["y"], undefined, true]);
}

// ---- many discussions ----------------------------------------------------------------------------------------------
{
  const h = new History({ days: () => 36500, mayKeep: p => mayKeep(p, []) });
  const t0 = Date.now();
  eq("many: not many at first", h.many(), null);
  for (let i = 0; i <= ADVISE_TALKS; i++) h.put({ key: "k" + i, mode: "deep", note: `n${i % 50}.md`, paths: [`n${i % 50}.md`], source: "", rounds: [{ request: "q" + i, answer: "a".repeat(200), taken: true }], seen: "", startedAt: i, usedAt: i });
  const files = h.changes();
  eq("many: nothing is dropped for being many (the oldest stays); a backup is advised", [h.size, !!h.get("k0"), h.many()?.talks], [ADVISE_TALKS + 1, true, ADVISE_TALKS + 1]);
  eq("many: one file per note (50 notes, 50 files)", files.size, 50);
  eq("many: 5001 discussions kept and written in well under a second", Date.now() - t0 < 1500, true);
}

// ---- a note moved outside Obsidian (no rename seen): found again by its unchanged text (spec v0.9 T3 fingerprint) ----
await (async () => {
  const one = setup();
  await one.tasks.loadHistory();
  const doc = "# Moved\n\nSome words here.\n\nend";
  const e = one.editor(doc, 26, "Old/place.md");
  one.tasks.sendAt(e.view, 26, "what about this", true);
  await tick(); one.sent[0].ok("An answer."); await tick();
  one.tasks.stop(); await tick();
  const two = setup();
  two.hist.text = one.hist.text;
  await two.tasks.loadHistory();
  two.goneNotes.add("Old/place.md");
  const back = two.editor(doc, 0, "New/place.md"); await tick();
  eq("moved outside Obsidian: the discussion follows the note to its new path", [back.marks.length, two.tasks.history.store.inNote("New/place.md").length, two.tasks.history.store.inNote("Old/place.md").length], [1, 1, 0]);
  const three = setup();
  three.hist.text = one.hist.text;
  await three.tasks.loadHistory();
  three.editor(doc, 0, "Copy/place.md"); await tick();
  eq("the old note is still there (a copy): nothing moves", three.tasks.history.store.inNote("Old/place.md").length, 1);
})();
