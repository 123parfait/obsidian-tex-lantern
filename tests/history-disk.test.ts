// Code review 12-22: kept discussions are never lost to a file that could not be read. A broken or half-synced file
// is set aside (a .bak copy) before anything is written there; one of a newer version is only read; one that cannot
// be read now is read again later and never written over; two devices writing the same synced folder keep both.
import { eq } from "./harness";
import type { KeptTalk } from "../src/discuss/history";
import { fileOf } from "../src/discuss/history-format";
import { folderIo } from "../src/services/history-files";
import { TaskHistory } from "../src/services/task-history";
import { defaults } from "../src/settings/settings";

const disk = () => {
  const f = new Map<string, string>();
  let busy = "";
  const a = {
    exists: async (p: string) => p === "d" || f.has(p), read: async (p: string) => { if (busy && p.endsWith(busy)) throw new Error("EBUSY"); return f.get(p) ?? ""; },
    write: async (p: string, t: string) => void f.set(p, t), remove: async (p: string) => void f.delete(p),
    list: async () => ({ files: [...f.keys()], folders: [] }), mkdir: async () => undefined,
  };
  return { f, busy: (n: string) => { busy = n; }, a };
};
type Disk = ReturnType<typeof disk>;
const s = { ...defaults(), talkKeepDays: 3650 };
const later: (() => void)[] = [];
const told: string[] = [];
const mk = (d: Disk) => new TaskHistory({
  settings: () => s, talks: { get: () => undefined } as never, board: () => ({ list: () => [], get: () => undefined }) as never,
  io: { ...folderIo(d.a, "d"), trouble: (k, n) => { if (n.length) told.push(k); } }, later: run => later.push(run),
});
const talk = (key: string, note: string, req: string, at = Date.now()): KeptTalk => ({ key, mode: "deep", note, paths: [note], source: ";;;" + req, rounds: [{ request: req, answer: "ans " + req, taken: false }], seen: "", startedAt: at, usedAt: at });
const A = "d/" + fileOf("a.md");
const run = async () => { for (let i = 0; i < 10; i++) { while (later.length) later.shift()?.(); await new Promise(r => setTimeout(r, 5)); } };

await (async () => {
  {
    const d = disk(), half = '{"version":2,"talks":[{"key":"k1","no';
    d.f.set(A, half);
    const h = mk(d); await h.load(); h.store.put(talk("n", "a.md", "new one")); await h.flush();
    const aside = [...d.f.keys()].find(k => k.endsWith(".bak"));
    eq("broken file (half synced?): a copy is kept next to it (.bak, never read as records), the file left as it is; told once", [!!aside && d.f.get(aside) === half, d.f.get(A) === half, told.includes("broken")], [true, true, true]);
    await run(); await h.flush();
    eq("…still broken after a few more reads: what is kept for that note is written there", [d.f.get(A)?.includes("new one"), [...d.f.keys()].filter(k => k.endsWith(".bak")).length], [true, 1]);
    const e = disk(); e.f.set(A, half); const g = mk(e); await g.load(); await run(); await g.flush();
    eq("…a broken file with nothing to write there is never removed", e.f.get(A), half);
  }
  {
    const d = disk(), newer = JSON.stringify({ version: 3, talks: [talk("k", "a.md", "q")] });
    d.f.set(A, newer);
    const h = mk(d); await h.load(); h.store.put(talk("n", "a.md", "here")); await h.flush();
    eq("newer version's file: read, never written over or removed; told to update", [h.store.size, d.f.get(A) === newer, told.includes("newer")], [2, true, true]);
  }
  {
    const d = disk();
    let h = mk(d); await h.load(); h.store.put(talk("old1", "a.md", "old one")); h.store.put(talk("b1", "b.md", "other")); await h.flush();
    d.busy(fileOf("b.md")); h = mk(d); await h.load();
    eq("one file busy (a sync program): the others are read", h.store.size, 1);
    h.store.put(talk("b2", "b.md", "second")); await h.flush();
    eq("…and the busy one is not written over", d.f.get("d/" + fileOf("b.md"))?.includes("second"), false);
    d.busy(""); await run(); await h.flush();
    eq("…read again a little later: nothing lost, the new one written too", [h.store.size, d.f.get("d/" + fileOf("b.md"))?.includes("other"), d.f.get("d/" + fileOf("b.md"))?.includes("second")], [3, true, true]);
  }
  {
    const d = disk(), L = mk(d), S = mk(d);
    await L.load(); await S.load();
    L.store.put(talk("L", "a.md", "from laptop")); await L.flush();
    S.store.put(talk("S", "a.md", "from school")); await S.flush();
    eq("two devices, one synced folder: both discussions kept", [d.f.get(A)?.includes("from laptop"), d.f.get(A)?.includes("from school")], [true, true]);
    S.store.remove("L"); await S.flush();
    L.store.put(talk("L2", "a.md", "another")); await L.flush();
    eq("…deleted on one device stays deleted (the other does not bring it back)", [d.f.get(A)?.includes("from laptop"), d.f.get(A)?.includes("another"), L.store.get("L")], [false, true, undefined]);
  }
  {
    // code review 12-22, known limit of 0028: the same discussion continued on two devices keeps both new rounds
    const d = disk(), L = mk(d), S = mk(d), at = Date.now() - 60_000;
    await L.load(); L.store.put(talk("T", "a.md", "first", at)); await L.flush();
    await S.load();
    const more = (k: KeptTalk, req: string, t: number): KeptTalk => ({ ...k, rounds: [...k.rounds, { request: req, answer: "ans " + req, taken: false }], usedAt: t });
    const base = S.store.get("T")!;
    L.store.put(more(base, "asked on the laptop", at + 1000)); await L.flush();
    S.store.put(more(base, "asked at school", at + 2000)); await S.flush();
    const f = d.f.get(A) ?? "";
    eq("same discussion continued on two devices: both new rounds kept", [f.includes("asked on the laptop"), f.includes("asked at school"), f.includes("ans first")], [true, true, true]);
    // the school device's open discussion does not show the laptop's round yet: writing it again keeps that round
    S.store.put(more(base, "asked at school", at + 3000)); await S.flush();
    eq("…written again from the open discussion there: the other device's round stays", (d.f.get(A) ?? "").includes("asked on the laptop"), true);
    // a round this device dropped itself is not brought back by an older copy in the file
    const e = disk(), M = mk(e); await M.load();
    const two = more(talk("U", "a.md", "one", at), "two", at + 1000);
    M.store.put(two); await M.flush();
    M.store.put({ ...two, rounds: two.rounds.slice(0, 1), usedAt: at + 2000 }); await M.flush();
    eq("…a round dropped on this device is not brought back from its older copy", [(e.f.get(A) ?? "").includes("ans two"), M.store.get("U")?.rounds.length], [false, 1]);
  }
  {
    // review of 0027: what you choose (an import) wins over a deletion mark and over a newer copy in the file
    const d = disk();
    const h = mk(d); await h.load(); h.store.put(talk("k", "a.md", "precious", Date.now() - 5000)); await h.flush();
    const backup = h.exportText();
    await h.clear();
    const h2 = mk(d); await h2.load();
    h2.importApply(h2.importPlan(backup) as never, () => "theirs"); await h2.flush();
    const h3 = mk(d); await h3.load();
    eq("export, clear all, import: the imported discussion stays after saving and a restart", !!h3.store.get("k"), true);
    h3.store.put(talk("k", "a.md", "newer here", Date.now() + 5000)); await h3.flush();
    h3.importApply(h3.importPlan(backup) as never, () => "theirs"); await h3.flush();
    const h4 = mk(d); await h4.load();
    eq("import, 用备份里的 (the older copy): that one is kept, not the newer copy in the file", h4.store.get("k")?.rounds[0].request, "precious");
  }
  {
    const d = disk(), off = { ...s, aiOffPaths: ["Diary/"] };
    const h = new TaskHistory({ settings: () => off, talks: { get: () => undefined } as never, board: () => ({ list: () => [], get: () => undefined }) as never, io: folderIo(d.a, "d"), later: run => later.push(run) });
    await h.load(); h.store.put(talk("k", "a.md", "secret")); await h.flush();
    h.renamed("a.md", "Diary/a.md"); await h.flush();
    eq("a note moved into a folder where AI is off: its discussion leaves the files too", [h.store.size, [...d.f.values()].some(t => t.includes("ans secret"))], [0, false]);
  }
  {
    const d = disk(), half = '{"version":2,"talks":[{"key":"k1","secret';
    d.f.set(A, half);
    for (let i = 0; i < 3; i++) { const h = mk(d); await h.load(); await run(); await h.flush(); }
    eq("a file broken at every start is copied aside once", [...d.f.keys()].filter(k => k.endsWith(".bak")).length, 1);
    const h = mk(d); await h.load(); await h.clear();
    eq("全部清空: the broken file and its copy go too", [...d.f.values()].filter(t => t.includes("secret")).length, 0);
  }
  {
    const d = disk(), L = mk(d), S = mk(d);
    await L.load(); await S.load();
    L.store.put(talk("x", "a.md", "from laptop")); await L.flush();
    await S.clear(); S.store.put(talk("y", "a.md", "after")); await S.flush();
    eq("全部清空 also clears what the other device wrote that was not read here yet", d.f.get(A)?.includes("from laptop"), false);
  }
  {
    // Seen in real Obsidian 12-27: text moved first (a write 15 s later), then an answer came: it waited along with it
    const d = disk(), waits: number[] = [], h = new TaskHistory({ settings: () => s, talks: { get: () => undefined } as never, board: () => ({ list: () => [], get: () => undefined }) as never, io: folderIo(d.a, "d"), later: (_run, ms) => waits.push(ms) });
    await h.load();
    h.moved(); h.store.put(talk("n", "a.md", "new one")); h.saveSoon(); h.saveSoon(); h.moved();
    eq("an answer does not wait for the slow write of moved places; asked for once", waits, [15000, 2000]);
    await h.flush();
  }
})();
