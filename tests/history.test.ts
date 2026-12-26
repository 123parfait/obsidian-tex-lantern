// 0.5.2 P0: deep discussions kept on this device (user, 12-18). Kept in the plugin's folder, never in a note, never
// sent; a note where AI is off is never kept; too old, deleted, or "clear all" → gone. Only fake files, fake senders.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { ADVISE_TALKS, History, KeptTalk } from "../src/discuss/history";
import { mayKeep } from "../src/services/history-host";
import { TaskHistory, fileIo } from "../src/services/task-history";
import { KEEP_DAYS_MAX, migrateSettings } from "../src/settings/settings";
import { fileOf } from "../src/discuss/history-format";

const DAY = 86_400_000;
const rec = (key: string, note: string, over: Partial<KeptTalk> = {}): KeptTalk =>
  ({ key, mode: "deep", note, paths: [note], source: ";;;ask " + key, rounds: [{ request: "ask " + key, answer: "answer " + key, taken: false }], seen: "", startedAt: 0, usedAt: 0, ...over });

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
  eq("store: a note deleted → its discussions stay, as lost (design baseline 1.0: deleting text never deletes a discussion)", h.list().map(t => [t.key, !!t.lost]), [["a", true], ["c", false]]);
  h.put(rec("q", "m.md", { usedAt: now, rounds: [{ request: "Apples and pears", answer: "Both are fruit", taken: true }] }));
  eq("store: search by request and answer, every word, case ignored", [h.search("apples FRUIT").map(t => t.key), h.search("fruit nothing").length, h.search("").length], [["q"], 0, 3]);
  h.clear();
  eq("store: clear all: no discussion is left; each file says what was deleted (so a synced copy does not bring it back)", (() => { const texts = [...h.changes().values()].filter(Boolean).map(t => JSON.parse(t) as { talks: unknown[]; gone?: unknown[] }); return [h.size, texts.every(t => !t.talks.length), texts.some(t => !!t.gone?.length)]; })(), [0, true, true]);
  for (let i = 0; i <= ADVISE_TALKS; i++) h.put(rec("k" + i, "n.md", { usedAt: now - ADVISE_TALKS + i }));
  eq("store: many → none goes by itself, even the one untouched longest", [h.size, !!h.get("k0")], [ADVISE_TALKS + 1, true]);
}
{
  // reading the file back: what is broken is left out, what is not allowed now is dropped at once
  let rules: string[] = [];
  const h = new History({ now: () => DAY, days: () => 30, mayKeep: p => mayKeep(p, rules) });
  const one = (text: string) => new Map([[fileOf("n.md"), text]]);
  const got = h.load(one("{not json"));
  eq("file: broken text (half synced) → never written over or removed: it is set aside first", [h.size, h.dirty, got.broken, h.isLocked(fileOf("n.md"))], [0, false, [fileOf("n.md")], true]);
  h.unlock(fileOf("n.md"));
  eq("file: once set aside it may be written again", h.dirty, true);
  const good = rec("a", "n.md", { usedAt: DAY }), off = rec("b", "Diary/b.md", { usedAt: DAY });
  rules = ["Diary/"];
  h.load(one(JSON.stringify({ version: 2, talks: [good, off, { key: "x", note: "n.md" }, { ...good, key: "p", pick: 9 }] })));
  eq("file: a broken entry is left out (the file is set aside before it is written); a note now where AI is off is dropped; a wrong pick is forgotten", [h.list().map(t => t.key).sort(), h.get("p")?.pick, h.isLocked(fileOf("n.md"))], [["a", "p"], undefined, true]);
  const later = h.load(one(JSON.stringify({ version: 3, talks: [good] })));
  eq("file: a later version is read as far as it goes, and never written over", [h.size, later.newer, h.isLocked(fileOf("n.md"))], [1, [fileOf("n.md")], true]);
  eq("file: not readable now (null) → nothing of it, never written over", [(h.load(new Map([[fileOf("n.md"), null]])).unread), h.isLocked(fileOf("n.md"))], [[fileOf("n.md")], true]);
  const { mode: _m, ...v1 } = good;
  h.load(one(JSON.stringify({ version: 1, talks: [v1] })));
  eq("file: a 0.5.2 record (version 1) reads as a deep one, and is written again as version 2", [h.get("a")?.mode, h.dirty], ["deep", true]);
  const dump = h.changes().get(fileOf("n.md")) ?? "";
  eq("file: what is written holds only what was asked, what came back, and what it is", [(JSON.parse(dump) as { version: number }).version, Object.keys((JSON.parse(dump) as { talks: KeptTalk[] }).talks[0]).sort()], [2, ["key", "mode", "note", "paths", "rounds", "seen", "source", "startedAt", "usedAt"]]);
  h.load(new Map([[fileOf("other.md"), JSON.stringify({ version: 2, talks: [good] })]]));
  eq("file: a record found in another note's file moves to its own", [...h.changes().entries()].map(([f, t]) => [f, t ? "talks" : ""]).sort(), [[fileOf("n.md"), "talks"], [fileOf("other.md"), ""]].sort());
}
await (async () => {
  // the file in the plugin's folder: written, and removed when nothing is kept
  const files = new Map<string, string>();
  const dirs = new Set<string>();
  const a = { exists: async (p: string) => files.has(p) || dirs.has(p), read: async (p: string) => files.get(p) ?? "", write: async (p: string, t: string) => { files.set(p, t); }, remove: async (p: string) => { files.delete(p); },
    list: async (p: string) => ({ files: [...files.keys()].filter(f => f.startsWith(p + "/")), folders: [] }), mkdir: async (p: string) => { dirs.add(p); } };
  const io = fileIo(a, ".obsidian/plugins/tex-lantern");
  eq("file: none yet", [(await io.readAll()).size, await io.legacy?.read()], [0, null]);
  await io.write("n-1.json", "{}");
  eq("file: one per note, in a folder of the plugin's own folder", [...files.keys()], [".obsidian/plugins/tex-lantern/discussions/n-1.json"]);
  eq("file: read back by name", [...(await io.readAll()).entries()], [["n-1.json", "{}"]]);
  await io.write("n-1.json", "");
  eq("file: nothing kept for a note → its file goes", files.size, 0);
  files.set(".obsidian/plugins/tex-lantern/talks.json", "old");
  eq("file: the 0.5.2 file is read from where it was, and can be removed", [await io.legacy?.read(), (await io.legacy?.remove(), files.size)], ["old", 0]);
})();

eq("settings: kept always unless chosen; 0 = off; nonsense → always", [migrateSettings({}).talkKeepDays, migrateSettings({ talkKeepDays: 0 }).talkKeepDays, migrateSettings({ talkKeepDays: "x" }).talkKeepDays, migrateSettings({ talkKeepDays: 99999 }).talkKeepDays], [KEEP_DAYS_MAX, 0, KEEP_DAYS_MAX, KEEP_DAYS_MAX]);
eq("settings: the old default (30 days, before version 6) becomes always; chosen in version 6 it stays", [migrateSettings({ version: 5, talkKeepDays: 30 }).talkKeepDays, migrateSettings({ version: 5, talkKeepDays: 7 }).talkKeepDays, migrateSettings({ version: 6, talkKeepDays: 30 }).talkKeepDays], [KEEP_DAYS_MAX, 7, 30]);

// ---- with the real task service ---------------------------------------------------------------------------------
const saved = (text: string | null) => (text ? (JSON.parse(text) as { talks: KeptTalk[] }).talks : []);
await (async () => {
  const { tasks, sent, editor, hist, s } = setup();
  await tasks.history.load();
  const far = "A paragraph far above, which never goes into the record. ".repeat(4);
  const e = editor(far + "\nSome text.\n;;;why is the sky blue", undefined, "Work/sky.md");
  tasks.send(e.view, e.doc.indexOf(";;;"), "why is the sky blue", true);
  sent[0].ok("Because of scattering."); await tick();
  await tasks.history.flush();
  const kept = saved(hist.text);
  eq("service: a deep discussion that came back is kept: its request line, what was asked, what came back", [kept.length, kept[0]?.source, kept[0]?.rounds[0].answer, kept[0]?.note], [1, ";;;why is the sky blue", "Because of scattering.", "Work/sky.md"]);
  eq("service: no prompt is kept; of the note only the text right around the place (to find it again)", [hist.text?.includes(far), hist.text?.includes(sent[0].prompt.slice(0, 40)), kept[0]?.place?.left.length, kept[0]?.place?.left.endsWith("Some text.\n")], [false, false, 64, true]);
  eq("service: nothing kept is ever sent", sent.length, 1);

  const q = editor("Text.\n;;quick one", undefined, "Work/q.md");
  tasks.send(q.view, q.doc.indexOf(";;"), "quick one");
  sent[1].ok("Quick."); await tick(); await tasks.history.flush();
  eq("service: a quick ;; request is kept too (design baseline 1.0: one record for every discussion), as quick", [saved(hist.text).length, saved(hist.text).find(t => t.source === ";;quick one")?.mode], [2, "quick"]);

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
  eq("service: note deleted → its discussion stays, as lost", saved(hist.text).map(t => [t.note, t.lost]), [["Work/e.md", true]]);
  await tasks.history.clear();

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
  eq("reopen: its request line and its answer are gone → nothing comes back; the record stays, as lost", [tasks.board.size, saved(hist.text).map(t => t.lost)], [0, [true]]);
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
  // A long discussion (user, 12-26: past 10 rounds the old ones were deleted for good): every round stays, also after a restart
  const names = Array.from({ length: 14 }, (_, i) => "question " + (i + 1));
  const text = await firstSession("A\n;;;question 1", "n.md", "question 1", "Answer 1.", (e, tasks) => {
    const t = tasks.board.list()[0];
    for (let i = 2; i <= 14; i++) tasks.talks.answered(t.talk, "n.md", t.id, "question " + i, "Answer " + i + ".", { deep: true });
  });
  eq("14 rounds: every one is in the record", saved(text)[0]?.rounds.map(r => r.request), names);
  const { tasks, editor, hist } = setup();
  hist.text = text;
  await tasks.loadHistory();
  editor("A\n;;;question 1", undefined, "n.md"); await tick();
  const rounds = tasks.desk.view(tasks.talks.list()[0].id).rounds;
  eq("14 rounds: reopened, every one shows with its own answer", [rounds.map(r => r.request), rounds[1]?.answer, rounds[13]?.answer], [names, "Answer 2.", "Answer 14."]);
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
  const e = editor("A\n;;;pick", undefined, "n.md"); await tick();
  const talk = tasks.board.list()[0]?.talk ?? 0;
  eq("picks: reopened, the same sentences are kept", [...pickingOf(talk, "One. Two. Three.").picked], [0, 2]);
  // spec v0.9 被动恢复: 待插入 left from before is only offered at its place; nothing entered, written or sent
  const { pendingField } = await import("../src/editor/talk-pending");
  const p = e.v.state.field(pendingField);
  eq("待插入 after a restart: offered (passive) at its place, the note untouched", [p.length, p[0]?.passive, p[0]?.talk === tasks.board.list()[0]?.talk, e.doc], [1, true, true, "A\n;;;pick"]);
  e.tab();
  eq("passive: Tab does not write it (only its buttons act)", e.doc.includes("One."), false);
})();
await (async () => {
  const { setPicking, pickingOf } = await import("../src/editor/talk-pick");
  const { pendingField, setPending } = await import("../src/editor/talk-pending");
  const { tasks, editor, sent } = setup();
  const e = editor("Intro.\n\nText here.", 6);
  tasks.sendAt(e.view, 6, "q", true); await tick();
  const answer = "One. Two. Three.";
  sent[0].ok(answer); await tick();
  const talk = tasks.board.list()[0].talk;
  setPicking(talk, answer, { at: 2, picked: new Set([0, 2]) });
  e.v.dispatch({ effects: setPending.of({ talk, round: 0, answer, pos: 6 }) });
  e.v.dispatch({ changes: { from: 0, insert: "New line.\n" } });
  eq("待插入 follows edits above it", e.v.state.field(pendingField)[0]?.pos, 16);
  e.moveTo(16); e.tab();
  eq("Tab on its line: what was kept goes in, in the answer's order, nothing else", [e.doc.includes("One.") && e.doc.includes("Three."), e.doc.includes("Two."), e.v.state.field(pendingField).length], [true, false, 0]);
  eq("…and what was kept is let go", pickingOf(talk, answer).picked.size, 0);
  e.undo();
  eq("one undo takes it out", e.doc, "New line.\nIntro.\n\nText here.");
})();
{
  const { aboutKept, ago } = await import("../src/ui/recent-talks");
  const now = 100 * DAY;
  eq("recent: when, said plainly", [ago(now, now), ago(now - 5 * 60_000, now), ago(now - 3 * 3_600_000, now), ago(now - 2 * DAY, now)], ["刚才", "5 分钟前", "3 小时前", "2 天前"]);
  eq("recent: its note, when, rounds, and whether an answer waits", aboutKept(rec("a", "Work/Plan.md", { usedAt: now }), now), "Plan · 刚才 · 1 轮 · 答案在等你");
}
