// 0.5.3: what a newer version keeps in a record, and this one does not know, is never lost: read, written, exported,
// imported, merged with another device's copy, gone on with, renamed. At every level: file, discussion, round,
// source, mark, record of what AI wrote in. And the new parts of a round (sources, marks, 思考, steps) come back.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { History, type KeptTalk } from "../src/discuss/history";
import { EXTRA_MAX, extrasLeft } from "../src/discuss/extra";
import { exportText, fileOf, fileText, readExport, readExportAdopts, readFile } from "../src/discuss/history-format";
import { importPlan } from "../src/discuss/history-merge";
import { mayKeep } from "../src/services/history-host";
import { diagnosticsText } from "../src/services/diagnostics";

const NOW = Date.now();
const anchor = { from: 4, to: 14, text: "three cups", left: "For ", right: " of it", nth: 0, sum: "0123abcd:20" };
/** A file as a newer version might write it: everything known here, and something new at every level. */
const newer = (note: string, usedAt = NOW) => ({
  version: 2, boards: [{ id: 7, cells: ["a"] }],
  talks: [{
    key: "k1", mode: "deep", note, paths: [note], source: ";;;how much", boxed: true, place: { at: 3, left: "ab", right: "cd" }, seen: "", startedAt: NOW - 9, usedAt,
    pinned: { at: 5 }, tags: ["x"],
    rounds: [
      { id: "r-1", request: "how much", answer: "Three cups. A guess.", taken: false, mood: "calm", think: { chosen: "auto", used: "high" }, partly: true,
        steps: [{ kind: "chart", spec: { x: [1, 2] } }, { kind: "web", url: "u" }],
        sources: [{ id: 1, kind: "note", path: "b.md", name: "b", heading: "H", quote: "three cups", anchor, check: "same", weight: 3 },
          { id: 2, kind: "hologram", path: "p", name: "n", quote: "", check: "blessed" }, { id: 3, kind: "pdf", root: "r1", path: "d/x.pdf", name: "x", page: 4, pageEnd: 5, fp: "f0", quote: "q", check: "unable" }],
        marks: [{ from: 0, to: 11, is: "source", ids: [1], sums: ["1+2=3"], tone: "firm" }, { from: 12, to: 20, is: "guess" }, { from: 0, to: 2, is: "sung" }] },
      { id: "r-2", request: "again", answer: "Yes.", taken: false, asked: true, read: [{ path: "b.md", name: "b", heading: "" }] },
    ],
  }],
  adopts: [{ id: "a1", note, kind: "insert", request: "how much", parts: [{ from: 0, to: 3, text: "abc", left: "", right: "" }], at: NOW, talk: "k1", round: 0, roundId: "r-1", colour: "blue" }],
});
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sorted(x)])) : v);
const same = (name: string, got: unknown, want: unknown) => eq(name, sorted(got), sorted(want));
const store = (off: string[] = []) => new History({ now: () => NOW, days: () => 36500, mayKeep: p => mayKeep(p, off) });
const J = (v: unknown) => JSON.parse(JSON.stringify(v)) as ReturnType<typeof newer>;

// ---- read and written ----------------------------------------------------------------------------------------------
{
  const f = readFile(JSON.stringify(newer("n.md")));
  same("file: read and written again, nothing is missing or added", JSON.parse(fileText(f.talks, f.adopts, f.gone, f.extra)), newer("n.md"));
  eq("file: read without a complaint (it does not have to be written again)", [f.bad, f.trouble], [false, undefined]);
  const r = f.talks[0].rounds[0];
  eq("round: the new parts are there", [r.sources?.map(s => [s.id, s.kind, s.check]), r.marks?.map(m => m.is), r.think, r.partly, r.steps?.map(s => s.kind)],
    [[[1, "note", "same"], [2, "hologram", "blessed"], [3, "pdf", "unable"]], ["source", "guess", "sung"], { chosen: "auto", used: "high" }, true, ["chart", "web"]]);
  const h = store();
  h.load(new Map([[fileOf("n.md"), JSON.stringify(newer("n.md"))]]));
  eq("store: opened, nothing to write", h.dirty, false);
  h.touchAll();
  same("store: written again as it was", JSON.parse(h.textOf(fileOf("n.md"))), newer("n.md"));
  // a wrong value of something known never takes the place of a right one, and a field called "extra" is only a field
  const odd = J(newer("n.md")); Object.assign(odd.talks[0], { extra: { a: 1 }, title: "T" });
  const g = readFile(JSON.stringify(odd));
  same("a field that is itself called “extra” comes back too", JSON.parse(fileText(g.talks, g.adopts, g.gone, g.extra)), odd);
  const bad = readFile('{"version":2,"talks":[{"key":"k","mode":"quick","note":"n.md","paths":["n.md"],"source":"","rounds":[{"request":"r","answer":"a","taken":false,"sources":"no","marks":[1,{"from":3,"to":1,"is":"x"}],"steps":{},"think":"high"}],"seen":"","startedAt":0,"usedAt":0,"__proto__":{"polluted":1}}]}');
  eq("parts of a wrong shape are left out, the round stays; nothing reaches the prototype", [bad.talks[0].rounds.map(({ id: _id, ...r }) => r), ({} as { polluted?: number }).polluted], [[{ request: "r", answer: "a", taken: false }], undefined]);
}
{
  // a size limit: what is known stays, what is too long is left out and the diagnostics say so
  const big = J(newer("n.md")), before = extrasLeft();
  Object.assign(big.talks[0], { pinned: "x".repeat(EXTRA_MAX + 1) });
  const f = readFile(JSON.stringify(big));
  eq("too long to carry: the discussion itself is whole", [f.talks[0].rounds.length, f.talks[0].extra, extrasLeft() - before], [2, undefined, 1]);
  const facts = { version: "0.5.3", obsidian: "1.8.7", os: "windows", mobile: false, ai: "codex", aiReady: true, language: "zh", talks: 1, troubles: [] };
  eq("the diagnostics say so, and only then", [diagnosticsText({ ...facts, extrasLeft: 1 }).includes("left out): 1"), diagnosticsText({ ...facts, extrasLeft: 0 }).includes("left out")], [true, false]);
}

// ---- exported, imported ----------------------------------------------------------------------------------------------
{
  const h = store();
  h.load(new Map([[fileOf("n.md"), JSON.stringify(newer("n.md"))]]));
  const text = exportText(h.list(), NOW, h.allAdopts()), g = store(), plan = importPlan(readExport(text) ?? [], k => g.get(k));
  for (const t of plan.fresh) g.put(t, true);
  g.mergeAdopts(readExportAdopts(text), new Map(), true);
  const { boards: _file, ...records } = newer("n.md");
  same("export and import: the records are whole on the other side", JSON.parse(g.textOf(fileOf("n.md"))), records);
  eq("import: the same record is known as the same", importPlan(readExport(text) ?? [], k => h.get(k)).same, 1);
}

// ---- the same discussion on two devices ------------------------------------------------------------------------------
{
  const name = fileOf("n.md"), h = store();
  h.load(new Map([[name, JSON.stringify(newer("n.md", NOW - 100))]]));
  // here (this version): one more round; meanwhile the newer version changed what only it knows
  const mine = h.get("k1") as KeptTalk;
  h.put({ ...mine, rounds: [...mine.rounds, { id: "r-3", request: "here", answer: "Mine.", taken: false }], usedAt: NOW });
  const there = J(newer("n.md", NOW - 50));
  Object.assign(there, { boards: [] }); Object.assign(there.talks[0], { pinned: { at: 6 } }); Object.assign(there.talks[0].rounds[0], { mood: "glad", steps: [{ kind: "chart", done: true }] }); Object.assign(there.adopts[0], { colour: "red" });
  eq("sync: their file is taken in before it is written over", h.absorb(name, JSON.stringify(there)), true);
  const out = J(JSON.parse(h.textOf(name)));
  const want = J(there); (want.talks[0].rounds as unknown[]).push({ id: "r-3", request: "here", answer: "Mine.", taken: false }); want.talks[0].usedAt = NOW;
  same("sync: mine is newer: my round and the latest of what only they know", out, want);
  h.absorb(name, JSON.stringify(out));
  h.takeChanged();
  h.absorb(name, JSON.stringify(out));
  eq("sync: the same file read again changes nothing", h.dirty, false);
  // theirs is newer: taken as it is
  const later = J(newer("n.md", NOW + 50)); Object.assign(later.talks[0], { pinned: { at: 9 } });
  h.absorb(name, JSON.stringify(later));
  eq("sync: theirs is newer: theirs, and my own round stays", [(h.get("k1") as KeptTalk).extra, (h.get("k1") as KeptTalk).rounds.map(r => r.request)], [{ pinned: { at: 9 }, tags: ["x"] }, ["how much", "again", "here"]]);
}

// ---- gone on with here -------------------------------------------------------------------------------------------------
await (async () => {
  const k = setup(), name = fileOf("n.md"), file = J(newer("n.md"));
  file.talks[0].rounds.pop(); Object.assign(file.talks[0], { place: { at: 6, left: "Intro.", right: "" } });
  k.hist.files.set(name, JSON.stringify(file)); k.hist.wrote = true;
  await k.tasks.loadHistory();
  const e = k.editor("Intro.", 6, "n.md"); await tick();
  const talk = k.tasks.board.list()[0].talk;
  k.tasks.followUp(e.view, talk, "and tea?"); await tick(); k.sent[0].ok("Two cups."); await tick();
  await k.tasks.history.flush();
  const out = J(JSON.parse(k.hist.files.get(name) ?? "{}")), t = out.talks[0], was = file.talks[0].rounds[0];
  same("gone on with here: the round before is as the newer version wrote it", t.rounds[0], was);
  eq("gone on with here: the new round, and what is unknown around it", [t.rounds.map(r => r.request), t.pinned, t.tags, out.boards, out.adopts[0].colour], [["how much", "and tea?"], { at: 5 }, ["x"], [{ id: 7, cells: ["a"] }], "blue"]);
  // a note renamed: its discussion, what is unknown in its file, and every source that names it follow
  k.tasks.renamed("n.md", "Coffee/m.md"); k.tasks.renamed("b.md", "Coffee/beans.md");
  await k.tasks.history.flush();
  const moved = J(JSON.parse(k.hist.files.get(fileOf("Coffee/m.md")) ?? "{}"));
  eq("renamed: the file moves whole", [k.hist.files.has(name), moved.boards, moved.talks[0].pinned, moved.adopts[0].colour], [false, [{ id: 7, cells: ["a"] }], { at: 5 }, "blue"]);
  eq("renamed: a source follows its note, by path and name", moved.talks[0].rounds[0].sources?.map(s => [s.path, s.name]), [["Coffee/beans.md", "beans"], ["p", "n"], ["d/x.pdf", "x"]]);
  k.tasks.followUp(e.view, talk, "more"); await tick(); k.sent[1].ok("Four."); await tick();
  await k.tasks.history.flush();
  eq("renamed, then gone on with: still the new path", J(JSON.parse(k.hist.files.get(fileOf("Coffee/m.md")) ?? "{}")).talks[0].rounds[0].sources?.[0].path, "Coffee/beans.md");
})();

// ---- what goes and what stays ------------------------------------------------------------------------------------------
{
  const boards = (text: string) => (JSON.parse(text) as { boards?: unknown }).boards;
  const h = store(["Private/"]), name = fileOf("n.md");
  h.load(new Map([[name, JSON.stringify(newer("n.md"))]]));
  h.remove("k1"); h.dropAdopt("a1");
  eq("a file is not removed while it holds something this version does not know", boards(h.textOf(name)), [{ id: 7, cells: ["a"] }]);
  h.renamed("n.md", "Private/n.md");
  eq("moved to where AI is off: that goes too", [h.textOf(fileOf("Private/n.md")), boards(h.textOf(name))], ["", undefined]);
  const g = store();
  g.load(new Map([[name, JSON.stringify(newer("n.md"))]]));
  g.clear();
  eq("clear all: nothing of it stays", [g.dirty, boards(g.textOf(name))], [true, undefined]);
}
