// 0.5.2 P0: deep discussions kept on this device (user, 12-18). Kept in the plugin's folder, never in a note, never
// sent; a note where AI is off is never kept; too old, deleted, or "clear all" → gone. Only fake files, fake senders.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { History, KeptTalk, KEEP_TALKS } from "../src/discuss/history";
import { TaskHistory, fileIo, mayKeep } from "../src/services/task-history";
import { migrateSettings } from "../src/settings/settings";

const DAY = 86_400_000;
const rec = (key: string, note: string, over: Partial<KeptTalk> = {}): KeptTalk =>
  ({ key, note, paths: [note], source: ";;;ask " + key, rounds: [{ request: "ask " + key, answer: "answer " + key, taken: false }], seen: "", startedAt: 0, usedAt: 0, ...over });

// ---- the store alone --------------------------------------------------------------------------------------------
{
  let now = 10 * DAY, days = 30, rules: string[] = [];
  const h = new History({ now: () => now, days: () => days, mayKeep: p => mayKeep(p, rules) });
  eq("store: a discussion of an allowed note is kept", h.put(rec("a", "Work/a.md", { usedAt: now })), true);
  rules = ["Diary/"];
  eq("store: one of a note where AI is off is never kept", [h.put(rec("b", "Diary/b.md", { usedAt: now })), h.size], [false, 1]);
  eq("store: nor one whose note ever was there (an old path counts)", h.put(rec("c", "Work/c.md", { paths: ["Diary/c.md"], usedAt: now })), false);
  eq("store: nor one whose note is not known", [h.put(rec("d", "", { usedAt: now })), h.put(rec("e", "x.md", { paths: [""], usedAt: now }))], [false, false]);
  h.renamed("Work/a.md", "Diary/a.md");
  eq("store: its note moved where AI is off → it goes at once", h.size, 0);
  rules = [];
  h.put(rec("a", "Work/a.md", { usedAt: now }));
  h.renamed("Work/a.md", "Work/z.md");
  eq("store: renamed → it goes along, and both paths are kept", [h.get("a")?.note, h.get("a")?.paths], ["Work/z.md", ["Work/a.md", "Work/z.md"]]);
  rules = ["Work/a.md"];
  h.prune();
  eq("store: a settings change turns AI off for its old path → it goes", h.size, 0);
  rules = [];
  h.put(rec("a", "n.md", { usedAt: now })); h.put(rec("b", "n.md", { usedAt: now - 31 * DAY })); h.put(rec("c", "m.md", { usedAt: now }));
  eq("store: one not used for longer than the days chosen is not kept", h.list().map(t => t.key), ["a", "c"]);
  days = 1; now += 2 * DAY; h.prune();
  eq("store: fewer days chosen → older ones go", h.size, 0);
  days = 0; now = 10 * DAY;
  eq("store: 0 days = nothing is kept", h.put(rec("a", "n.md", { usedAt: now })), false);
  days = 30;
  h.put(rec("a", "n.md", { usedAt: now })); h.put(rec("c", "m.md", { usedAt: now }));
  h.deleted("n.md");
  eq("store: a note deleted → its discussions go", h.list().map(t => t.key), ["c"]);
  h.put(rec("q", "m.md", { usedAt: now, rounds: [{ request: "Apples and pears", answer: "Both are fruit", taken: true }] }));
  eq("store: search by request and answer, every word, case ignored", [h.search("apples FRUIT").map(t => t.key), h.search("fruit nothing").length, h.search("").length], [["q"], 0, 2]);
  h.clear();
  eq("store: clear all", [h.size, h.dump()], [0, ""]);
  for (let i = 0; i <= KEEP_TALKS; i++) h.put(rec("k" + i, "n.md", { usedAt: now - KEEP_TALKS + i }));
  eq("store: too many → the one untouched longest goes", [h.size, !!h.get("k0"), !!h.get("k1")], [KEEP_TALKS, false, true]);
}
{
  // reading the file back: what is broken is left out, what is not allowed now is dropped at once
  let rules: string[] = [];
  const h = new History({ now: () => DAY, days: () => 30, mayKeep: p => mayKeep(p, rules) });
  h.load("{not json");
  eq("file: broken text → nothing, and it will be written again", [h.size, h.dirty], [0, true]);
  const good = rec("a", "n.md", { usedAt: DAY }), off = rec("b", "Diary/b.md", { usedAt: DAY });
  rules = ["Diary/"];
  h.load(JSON.stringify({ version: 1, talks: [good, off, { key: "x", note: "n.md" }, { ...good, key: "p", pick: 9 }] }));
  eq("file: a broken entry is left out; a note now where AI is off is dropped; a wrong pick is forgotten", [h.list().map(t => t.key).sort(), h.get("p")?.pick, h.dirty], [["a", "p"], undefined, true]);
  eq("file: another version is not read", (h.load(JSON.stringify({ version: 2, talks: [good] })), h.size), 0);
  const dump = (h.load(JSON.stringify({ version: 1, talks: [good] })), h.dump());
  eq("file: what is written holds only what was asked and what came back", Object.keys((JSON.parse(dump) as { talks: KeptTalk[] }).talks[0]).sort(), ["key", "note", "paths", "rounds", "seen", "source", "startedAt", "usedAt"]);
}
await (async () => {
  // the file in the plugin's folder: written, and removed when nothing is kept
  const files = new Map<string, string>();
  const a = { exists: async (p: string) => files.has(p), read: async (p: string) => files.get(p) ?? "", write: async (p: string, t: string) => { files.set(p, t); }, remove: async (p: string) => { files.delete(p); } };
  const io = fileIo(a, ".obsidian/plugins/tex-lantern");
  eq("file: none yet", await io.read(), null);
  await io.write("{}");
  eq("file: it is in the plugin's own folder", [...files.keys()], [".obsidian/plugins/tex-lantern/talks.json"]);
  await io.write("");
  eq("file: nothing kept → the file goes", files.size, 0);
})();

eq("settings: kept 30 days unless chosen; 0 = off; nonsense → 30", [migrateSettings({}).talkKeepDays, migrateSettings({ talkKeepDays: 0 }).talkKeepDays, migrateSettings({ talkKeepDays: "x" }).talkKeepDays, migrateSettings({ talkKeepDays: 9999 }).talkKeepDays], [30, 0, 30, 365]);

// ---- with the real task service ---------------------------------------------------------------------------------
const saved = (text: string | null) => (text ? (JSON.parse(text) as { talks: KeptTalk[] }).talks : []);
await (async () => {
  const { tasks, sent, editor, hist, s } = setup();
  await tasks.history.load();
  const e = editor("Some text.\n;;;why is the sky blue", undefined, "Work/sky.md");
  tasks.send(e.view, e.doc.indexOf(";;;"), "why is the sky blue", true);
  sent[0].ok("Because of scattering."); await tick();
  await tasks.history.flush();
  const kept = saved(hist.text);
  eq("service: a deep discussion that came back is kept: its request line, what was asked, what came back", [kept.length, kept[0]?.source, kept[0]?.rounds[0].answer, kept[0]?.note], [1, ";;;why is the sky blue", "Because of scattering.", "Work/sky.md"]);
  eq("service: no prompt and no nearby text is kept", [hist.text?.includes("Some text."), hist.text?.includes(sent[0].prompt.slice(0, 40))], [false, false]);
  eq("service: nothing kept is ever sent", sent.length, 1);

  const q = editor("Text.\n;;quick one", undefined, "Work/q.md");
  tasks.send(q.view, q.doc.indexOf(";;"), "quick one");
  sent[1].ok("Quick."); await tick(); await tasks.history.flush();
  eq("service: a quick ;; request is not kept", saved(hist.text).length, 1);

  s.aiOffPaths = ["Work/"];
  tasks.history.settingsChanged(); await tasks.history.flush();
  eq("service: AI turned off for its folder → it goes from the file", hist.text, "");
  s.aiOffPaths = [];

  const d = editor(";;;and this", undefined, "Work/d.md");
  tasks.send(d.view, 0, "and this", true);
  sent[2].ok("Yes."); await tick(); await tasks.history.flush();
  eq("service: kept again once allowed", saved(hist.text).length, 1);
  tasks.renamed("Work/d.md", "Work/e.md"); await tasks.history.flush();
  eq("service: renamed note → it goes along", saved(hist.text)[0]?.paths, ["Work/d.md", "Work/e.md"]);
  tasks.deleted("Work/e.md"); await tasks.history.flush();
  eq("service: note deleted → it goes", hist.text, "");

  const c = editor(";;;cancel me", undefined, "Work/c.md");
  tasks.send(c.view, 0, "cancel me", true);
  sent[3].ok("Hm."); await tick(); await tasks.history.flush();
  const id = tasks.board.list().find(t => t.request === "cancel me")!.id;
  tasks.cancel(id); await tasks.history.flush();
  eq("service: a request taken back (its answer never went in) is not kept", hist.text, "");

  const f = editor(";;;stays", undefined, "Work/f.md");
  tasks.send(f.view, 0, "stays", true);
  sent[4].ok("Kept."); await tick(); await tasks.history.flush();
  tasks.stop(); await tick();
  eq("service: turning the plugin off keeps what waits (stopping is not taking back)", saved(hist.text).map(t => t.source), [";;;stays"]);
  await tasks.history.clear();
  eq("service: clear all → the file goes", hist.text, "");
})();

await (async () => {
  // a request in a folder where AI is off never gets this far; and one whose place got lost is not kept either
  const { tasks, sent, editor, hist, paths } = setup();
  await tasks.history.load();
  const b = editor("words\n;;;lost one", undefined, "Work/b.md");
  tasks.send(b.view, b.doc.indexOf(";;;"), "lost one", true);
  paths.set(b.v.key, "Work/b.md");
  b.v.dispatch({ changes: { from: 0, to: b.doc.length, insert: "changed elsewhere" } });
  tasks.restore(b.view);
  sent[0]?.ok("late"); await tick(); await tasks.history.flush();
  eq("service: a request whose note cannot be told is not kept", saved(hist.text).filter(t => !t.note).length, 0);
})();

// the store is used in one place only (scripts/check-structure.mjs checks the imports)
eq("only the history service reads the kept discussions", typeof TaskHistory, "function");

// ---- P1: going on after Obsidian was closed -----------------------------------------------------------------------
/** One session: a deep discussion asked and answered in note `note`, then Obsidian closed. The file's text back. */
async function firstSession(doc: string, note: string, request: string, answer: string, keep?: (e: ReturnType<ReturnType<typeof setup>["editor"]>, t: ReturnType<typeof setup>["tasks"]) => Promise<void> | void) {
  const { tasks, sent, editor, hist } = setup();
  await tasks.loadHistory();
  const e = editor(doc, undefined, note);
  tasks.send(e.view, e.doc.indexOf(";;;"), request, true);
  sent[0].ok(answer); await tick();
  await keep?.(e, tasks);
  tasks.stop(); await tick();
  return hist.text;
}
await (async () => {
  const text = await firstSession("Intro.\n;;;why is the sky blue", "Work/sky.md", "why is the sky blue", "Because of scattering. Short waves scatter more.");
  const { tasks, sent, editor, hist } = setup();
  hist.text = text;
  await tasks.loadHistory();
  const e = editor("Intro.\n;;;why is the sky blue", undefined, "Work/sky.md"); await tick();
  const t = tasks.board.list()[0];
  eq("reopen: its ;;; line is still there → the discussion is back, its answer waits, nothing is sent", [!!t, t?.state, t?.versions, sent.length, e.marks.length], [true, "ready", ["Because of scattering. Short waves scatter more."], 0, 1]);
  eq("reopen: its rounds are back too (what the box shows)", tasks.desk.view(t.talk).rounds.map(r => r.answer), ["Because of scattering. Short waves scatter more."]);
  e.fold();
  eq("reopen: folded it says it is ready, Tab opens", e.ghost?.hint, "讨论好了 · Tab 打开");
  const box = (await import("../src/services/task-hosts")).talkBlockHost(tasks);
  eq("reopen: going on with it sends its earlier rounds (its own memory) and the new question", [box.followUp(e.view, t.talk, "and at sunset?"), sent.length, sent[0]?.prompt.includes("Because of scattering.")], ["sent", 1, true]);
  sent[0].ok("Longer path, so red."); await tick(); await tasks.history.flush();
  eq("reopen: the new round is kept as well, under the same name", saved(hist.text).map(k => k.rounds.length), [2]);
})();
await (async () => {
  const text = await firstSession("A\n;;;gone later", "n.md", "gone later", "Answer.");
  const { tasks, editor, hist } = setup();
  hist.text = text;
  await tasks.loadHistory();
  editor("A\nthe request line was deleted while closed", undefined, "n.md"); await tick(); await tasks.history.flush();
  eq("reopen: its request line and its answer are gone → nothing comes back, the record goes", [tasks.board.size, hist.text], [0, ""]);
})();
await (async () => {
  const text = await firstSession("A\n;;;take it", "n.md", "take it", "The taken answer.", e => { e.moveTo(e.doc.length); e.tab(); e.tab(); });
  eq("taken: the kept record says it went in", saved(text).map(k => k.rounds[0].taken), [true]);
  const { tasks, editor, hist } = setup();
  hist.text = text;
  await tasks.loadHistory();
  const e = editor("A\nThe taken answer.", undefined, "n.md"); await tick();
  eq("taken: reopened, the discussion is found by the answer you took (no request back)", [tasks.board.size, e.anchors.length, tasks.talks.size], [0, 1, 1]);
})();
await (async () => {
  const text = await firstSession("A\n;;;secret", "Diary/s.md", "secret", "Answer.");
  const { tasks, editor, hist, s, sent } = setup();
  hist.text = text; s.aiOffPaths = ["Diary/"];
  await tasks.loadHistory();
  editor("A\n;;;secret", undefined, "Diary/s.md"); await tick(); await tasks.history.flush();
  eq("AI turned off there while closed → it never comes back, and leaves the file", [tasks.board.size, hist.text, sent.length], [0, "", 0]);
})();
await (async () => {
  const { setPicking, pickingOf } = await import("../src/editor/talk-pick");
  const text = await firstSession("A\n;;;pick", "n.md", "pick", "One. Two. Three.", (_e, tasks) => { const talk = tasks.board.list()[0].talk; setPicking(talk, "One. Two. Three.", { at: 2, picked: new Set([0, 2]) }); });
  eq("picks: what was kept with the keyboard is in the record", saved(text)[0]?.picks, [[0, [0, 2]]]);
  const { tasks, editor, hist } = setup();
  hist.text = text;
  await tasks.loadHistory();
  editor("A\n;;;pick", undefined, "n.md"); await tick();
  const talk = tasks.board.list()[0]?.talk ?? 0;
  eq("picks: reopened, the same sentences are kept", [...pickingOf(talk, "One. Two. Three.").picked], [0, 2]);
})();
{
  const { aboutKept, ago } = await import("../src/ui/recent-talks");
  const now = 100 * DAY;
  eq("recent: when, said plainly", [ago(now, now), ago(now - 5 * 60_000, now), ago(now - 3 * 3_600_000, now), ago(now - 2 * DAY, now)], ["刚才", "5 分钟前", "3 小时前", "2 天前"]);
  eq("recent: its note, when, rounds, and whether an answer waits", aboutKept(rec("a", "Work/Plan.md", { usedAt: now }), now), "Plan · 刚才 · 1 轮 · 答案在等你");
}
