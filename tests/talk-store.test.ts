// Stage 3 S5 (user 12-20): where discussions are kept and how they are backed up. A backup restores everything (what
// was said, times, read or not, where asked); moving them copies, checks, and only then switches (a failure keeps the
// old records); an import never overwrites quietly (identical ones skipped, different ones are yours to choose).
// Only fake files.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { History, KeptTalk } from "../src/discuss/history";
import { exportText, fileOf, readExport } from "../src/discuss/history-format";
import { copyKey, importPlan, sameTalk } from "../src/discuss/history-merge";
import { type FileAdapter, fileIo, folderIo } from "../src/services/history-files";
import { mayKeep } from "../src/services/history-host";
import { TaskHistory } from "../src/services/task-history";
import { TalkStore, VAULT_FOLDER, gitIgnores, importTalks, moveTalks } from "../src/services/talk-store";
import { importedWords, shortWhen, talkLine } from "../src/ui/import-modal";
import { defaults, migrateSettings } from "../src/settings/settings";

const now = Date.UTC(2026, 11, 20, 12);
const rec = (key: string, more: Partial<KeptTalk> = {}): KeptTalk => ({
  key, mode: "deep", note: "Work/n.md", paths: ["Old/n.md", "Work/n.md"], source: ";;;why", boxed: true,
  place: { at: 12, left: "before it", right: "after it", quote: "the words", heads: ["Top", "Sub"] },
  rounds: [{ request: "why", answer: "Because.", taken: false }, { request: "and then?", answer: "Then this.", taken: true, quote: "this" }],
  seen: "a picture of a graph", pick: 1, picks: [[1, [0, 2]]], unread: true, lost: true, startedAt: now - 86400000, usedAt: now, ...more,
});

/** Obsidian's file adapter in memory; `bad` = files that read back wrong. */
function memFiles(bad = new Set<string>()) {
  const files = new Map<string, string>(), dirs = new Set<string>();
  const a: FileAdapter = {
    exists: async p => files.has(p) || dirs.has(p),
    read: async p => { const t = files.get(p); if (t === undefined) throw new Error("no file"); return bad.has(p) ? t.slice(1) : t; },
    write: async (p, t) => { const dir = p.slice(0, p.lastIndexOf("/")); if (dir && !dirs.has(dir)) throw new Error("no folder " + dir); files.set(p, t); },
    remove: async p => { files.delete(p); },
    list: async p => ({ files: [...files.keys()].filter(f => f.slice(0, f.lastIndexOf("/")) === p), folders: [] }),
    mkdir: async p => { dirs.add(p); },
  };
  return { a, files, dirs };
}

// ---- a backup restores everything ----------------------------------------------------------------------------------
{
  const h = new History({ days: () => 36500, mayKeep: p => mayKeep(p, []) });
  h.put(rec("a")); h.put(rec("b", { mode: "quick", unread: undefined, lost: undefined, pick: undefined, picks: undefined, usedAt: now - 5 }));
  const back = readExport(exportText(h.list(), now)) ?? [];
  eq("backup: every field comes back (rounds, taken, quote, times, read state, lost, place, headings, picks, paths)", back, h.list());
  eq("backup: the read state and the times exactly", back.map(t => [t.key, !!t.unread, t.startedAt, t.usedAt]), [["a", true, now - 86400000, now], ["b", false, now - 86400000, now - 5]]);
}

// ---- what an import would do ---------------------------------------------------------------------------------------
{
  const kept = new Map([["same", rec("same")], ["diff", rec("diff")]]);
  const file = [rec("same", { usedAt: now + 99, paths: ["Work/n.md", "Old/n.md"] }), rec("diff", { rounds: [{ request: "why", answer: "Other.", taken: false }] }), rec("new"), rec("new", { seen: "twice" })];
  const plan = importPlan(file, k => kept.get(k));
  eq("plan: new / identical (last-used time and paths order aside) / different", [plan.fresh.map(t => t.key), plan.same, plan.clash.map(c => [c.mine.key, c.theirs.rounds[0].answer])], [["new"], 1, [["diff", "Other."]]]);
  eq("plan: a read state that differs is a difference", sameTalk(rec("x"), rec("x", { unread: undefined })), false);
  eq("copy names: never one that is taken", [copyKey("k", () => false), copyKey("k", k => k === "k-copy"), copyKey("k", k => k !== "k-copy3")], ["k-copy", "k-copy2", "k-copy3"]);
  eq("words: what came in and what was skipped", importedWords(plan, 1).length > 0 && talkLine(rec("q")).ask, "why");
}

eq("when: short, with the year only when it is another year", [shortWhen(new Date(2026, 11, 20, 9, 5).getTime(), now), shortWhen(new Date(2025, 0, 2, 23, 59).getTime(), now)], ["12-20 09:05", "2025-01-02 23:59"]);

// ---- applying an import ---------------------------------------------------------------------------------------------
await (async () => {
  const one = setup();
  await one.tasks.loadHistory();
  const e = one.editor("Some text here.\n\nend", 15, "Work/n.md");
  one.tasks.sendAt(e.view, 15, "a live one", true);
  await tick(); one.sent[0].ok("Live answer."); await tick();
  await one.tasks.history.flush();
  const h = one.tasks.history, liveKey = h.store.list()[0].key;
  h.store.put(rec("mine1")); h.store.put(rec("mine2")); h.store.put(rec("mine3")); h.store.put(rec("same"));
  const backup = exportText([rec("fresh"), rec("same"), ...["mine1", "mine2", "mine3"].map(k => rec(k, { seen: "from the backup" })), { ...h.store.get(liveKey)!, seen: "backup copy" }], now);
  eq("import: not a backup → nothing", importTalks(null, h, "{\"talks\":[]}"), null);
  const plan = h.importPlan(backup)!;
  eq("import: one new, one identical, four different", [plan.fresh.length, plan.same, plan.clash.length], [1, 1, 4]);
  const choices = ["mine", "theirs", "both", "theirs"] as const;
  const n = h.importApply(plan, i => choices[i]);
  const g = (k: string) => h.store.get(k)?.seen;
  eq("import: keep mine / take theirs / keep both, as chosen", [g("mine1"), g("mine2"), g("mine3"), g("mine3-copy"), !!g("fresh")], ["a picture of a graph", "from the backup", "a picture of a graph", "from the backup", true]);
  eq("import: a discussion open now is never replaced (the backup's is kept next to it)", [g(liveKey), g(liveKey + "-copy"), n], ["", "backup copy", 4]);
  await h.flush();
  eq("import: written to the files", one.hist.text?.includes("mine3-copy"), true);
  // no app (no window to ask in): different ones keep yours, new ones come in
  const again = importTalks(null, h, exportText([rec("mine1", { seen: "changed again" }), rec("fresh2")], now));
  eq("import without asking: yours stay, new ones come in", [again, g("mine1"), !!g("fresh2")], [1, "a picture of a graph", true]);
  one.tasks.stop(); await tick();
})();

// ---- moving them: copy, check, switch, then the old files go -------------------------------------------------------
await (async () => {
  const kit = setup();
  await kit.tasks.loadHistory();
  const h = kit.tasks.history;
  h.store.put(rec("a")); h.store.put(rec("b", { note: "Other/o.md", paths: ["Other/o.md"] }));
  await h.flush();
  const { a, files } = memFiles();
  const s = defaults();
  const store = new TalkStore(a, ".obsidian/plugins/tex-lantern", () => s, async () => undefined);
  // the plugin's folder holds them now (written by hand here: the kit keeps its own files)
  for (const [name, text] of kit.hist.files) await store.io().write(name, text);
  const own = [...files.keys()];
  // the vault folder already holds a discussion (synced from another computer) that this device does not have
  const there = folderIo(a, VAULT_FOLDER);
  await there.write(fileOf("Far/z.md"), JSON.stringify({ version: 2, talks: [rec("z", { note: "Far/z.md", paths: ["Far/z.md"] })] }));
  const ok = await moveTalks(h, store, s, VAULT_FOLDER, async () => undefined);
  const vault = await there.readAll();
  const keys = [...vault.values()].flatMap(t => (JSON.parse(t ?? "") as { talks: KeptTalk[] }).talks.map(x => x.key)).sort();
  eq("move: switched only after everything was copied and read back", [ok, s.talkFolder, keys], [true, VAULT_FOLDER, ["a", "b", "z"]]);
  eq("move: the old files went after the switch", own.map(p => files.has(p)), own.map(() => false));
  eq("move: what was there already came in (nothing lost on either side)", !!h.store.get("z"), true);

  // a place that reads back wrong: nothing switches, the old place keeps everything; what reads as something else than
  // was written there may be another device's, so it stays
  const bad = memFiles();
  const s2 = defaults();
  await fileIo(bad.a, "p").write("n-x.json", JSON.stringify({ version: 2, talks: [rec("a")] }));
  await bad.a.mkdir("V"); await bad.a.write("V/n-keep.json", "{\"version\":2,\"talks\":[]}");
  const before = new Map(bad.files);
  const wrongBack: FileAdapter = { ...bad.a, read: async p => { const t = bad.files.get(p) ?? ""; return p.startsWith("V/") && p !== "V/n-keep.json" ? t.slice(2) : t; } };
  const ok2 = await moveTalks(h, new TalkStore(wrongBack, "p", () => s2, async () => undefined), s2, "V", async () => undefined);
  eq("move failed: the setting stays, the old files and what was in the new place stay", [ok2, s2.talkFolder, [...before].every(([p, t]) => bad.files.get(p) === t)], [false, "", true]);
  kit.tasks.stop(); await tick();
})();

// ---- reinstalled: the plugin's folder is empty, the vault folder has them -----------------------------------------
await (async () => {
  const { a } = memFiles();
  await folderIo(a, VAULT_FOLDER).write("n-1.json", JSON.stringify({ version: 2, talks: [rec("a")] }));
  const s = defaults();
  let saves = 0;
  const store = new TalkStore(a, "p", () => s, async () => { saves++; });
  const all = await store.readAll();
  eq("reinstall: found in the vault folder and kept there from now on", [all.size, s.talkFolder, saves], [1, VAULT_FOLDER, 1]);
  const own = new TalkStore(a, "p2", () => ({ ...defaults() }), async () => undefined);
  await fileIo(a, "p2").write("n-2.json", "{\"version\":2,\"talks\":[]}");
  eq("not reinstalled: the plugin's own files win", (await own.readAll()).has("n-2.json"), true);
  const deep = memFiles();
  await folderIo(deep.a, "A/B/C").write("n.json", "x");
  eq("vault folder: every folder on the way is made", [...deep.dirs].sort(), ["A", "A/B", "A/B/C"]);
  await folderIo(deep.a, "A/B/C").write("n.json", "");
  eq("vault folder: an empty file goes", deep.files.has("A/B/C/n.json"), false);
})();

// ---- the setting ------------------------------------------------------------------------------------------------------
eq("setting: default is the plugin's folder", defaults().talkFolder, "");
eq("setting: slashes trimmed, .. refused, not text refused", [migrateSettings({ talkFolder: "/X/Y/" }).talkFolder, migrateSettings({ talkFolder: "../x" }).talkFolder, migrateSettings({ talkFolder: 3 }).talkFolder], ["X/Y", "", ""]);

// ---- many kept: nothing goes, you are told once -----------------------------------------------------------------------
await (async () => {
  const kit = setup();
  const told: number[] = [];
  const many = Array.from({ length: 5001 }, (_, i) => rec("m" + i, { note: `n${i % 20}.md`, paths: [`n${i % 20}.md`], usedAt: now - i }));
  const by = new Map<string, KeptTalk[]>();
  for (const t of many) by.set(fileOf(t.note), [...(by.get(fileOf(t.note)) ?? []), t]);
  const files = new Map([...by].map(([f, talks]) => [f, JSON.stringify({ version: 2, talks })]));
  const h = new TaskHistory({ settings: () => kit.s, talks: kit.tasks.talks, board: () => kit.tasks.board, later: () => 0,
    io: { readAll: async () => new Map(files), write: async () => undefined, many: n => told.push(n.talks) } });
  await h.load();
  h.store.put(rec("one-more"));
  await h.flush();
  eq("many: every one stays (the oldest too), told once with how many", [h.store.size, !!h.store.get("m5000"), told], [5002, true, [5001]]);
})();
eq("setting: the many-reminder is on by default; 以后不再提醒 is kept", [defaults().talkManyQuiet, migrateSettings({ talkManyQuiet: true }).talkManyQuiet, migrateSettings({ talkManyQuiet: "yes" }).talkManyQuiet], [false, true, false]);

// Design baseline 1.0: a vault published with Git could push the discussions along. Said once, only for a Git vault
// whose .gitignore does not leave them out already.
eq("git: .gitignore lines that leave the discussions out", [
  gitIgnores(".obsidian/\n", ".obsidian/plugins/tex-lantern/discussions"), gitIgnores("/.obsidian/plugins/tex-lantern/*", ".obsidian/plugins/tex-lantern/discussions"),
  gitIgnores("discussions", "TeX Lantern/discussions"), gitIgnores("TeX Lantern/", "TeX Lantern/discussions"),
  gitIgnores("# .obsidian\n.trash/\n*.tmp\n!.obsidian", ".obsidian/plugins/tex-lantern/discussions"), gitIgnores(".obsidian/plugins/other", ".obsidian/plugins/tex-lantern/discussions"),
], [true, true, true, true, false, false]);
await (async () => {
  const s = defaults();
  let saves = 0;
  const plain = memFiles();
  await new TalkStore(plain.a, "p", () => s, async () => { saves++; }).gitOnce();
  const git = memFiles();
  await git.a.mkdir(".git");
  const store = new TalkStore(git.a, "p", () => s, async () => { saves++; });
  await store.gitOnce(); await store.gitOnce();
  const s2 = defaults(), ignored = memFiles();
  await ignored.a.mkdir(".git"); ignored.files.set(".gitignore", ".obsidian/\n");
  await new TalkStore(ignored.a, ".obsidian/plugins/tex-lantern", () => s2, async () => { saves++; }).gitOnce();
  eq("git: no repository = nothing; a repository = told once, remembered; already ignored = nothing", [s.talkGitTold, saves, s2.talkGitTold, defaults().talkGitTold], [true, 1, false, false]);
})();
