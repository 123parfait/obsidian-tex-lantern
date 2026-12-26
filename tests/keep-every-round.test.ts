// No round of a discussion is lost (GPT's review of 12-26 and what was found besides): when the records are moved to
// another place, when that fails, when a file could not be read, when a sync program made a second copy of a file,
// after an import, and from the one file of 0.5.2. Two rounds with the same question in two copies are both kept.
import { eq } from "./harness";
import type { KeptTalk } from "../src/discuss/history";
import { type GoneMark, exportText, fileOf, fileText, readFile } from "../src/discuss/history-format";
import type { KeptRound } from "../src/discuss/round-format";
import type { FileAdapter } from "../src/services/history-files";
import { TaskHistory } from "../src/services/task-history";
import { TalkStore, VAULT_FOLDER, moveTalks } from "../src/services/talk-store";
import { defaults } from "../src/settings/settings";

const OWN = "p/discussions", VAULT = VAULT_FOLDER, T0 = Date.now() - 1e7, N = fileOf("n.md"), M = fileOf("m.md");
const round = (x: string): KeptRound => ({ id: "r-" + x, request: "q" + x, answer: x, taken: false });
const talk = (rounds: string, at: number, more: Partial<KeptTalk> = {}): KeptTalk => ({ key: "k", mode: "deep", note: "n.md", paths: ["n.md"], source: ";;;q", rounds: [...rounds].map(round), seen: "", startedAt: T0 - 9, usedAt: T0 + at, ...more });
const other = talk("M", 1, { key: "m", note: "m.md", paths: ["m.md"] });
const file = (t: KeptTalk | null, gone: GoneMark[] = []) => fileText(t ? [t] : [], [], gone);

/** A vault with both places in it. `bad` = what goes wrong now. */
function vault(files: Record<string, string>) {
  const f = new Map(Object.entries(files)), dirs = new Set(["p", OWN, VAULT]);
  const bad: { write?: (p: string) => boolean; read?: (p: string) => boolean; list?: (p: string) => boolean; before?: (p: string) => void } = {};
  const a: FileAdapter = {
    exists: async p => f.has(p) || dirs.has(p),
    read: async p => { if (bad.read?.(p)) throw new Error("EBUSY"); const t = f.get(p); if (t === undefined) throw new Error("ENOENT"); return t; },
    write: async (p, t) => { if (bad.write?.(p)) throw new Error("EIO"); f.set(p, t); },
    remove: async p => { f.delete(p); }, mkdir: async p => { dirs.add(p); },
    list: async p => { bad.before?.(p); if (bad.list?.(p)) throw new Error("EIO"); return { files: [...f.keys()].filter(x => x.slice(0, x.lastIndexOf("/")) === p), folders: [] }; },
  };
  /** What stands in one place: note file → its discussions and rounds. */
  const at = (place: string): Record<string, string> =>
    Object.fromEntries([...f].filter(([p]) => p.startsWith(place + "/")).map(([p, t]): [string, string] => [p.slice(place.length + 1), readFile(t).talks.map(x => x.rounds.map(r => r.answer).join("")).join("|")]).sort());
  return { f, a, bad, at };
}
/** The plugin started on it. */
async function start(v: ReturnType<typeof vault>, folder = "") {
  const s = { ...defaults(), talkKeepDays: 36500, talkFolder: folder }, later: (() => void)[] = [];
  const store = new TalkStore(v.a, "p", () => s, async () => undefined);
  const h = new TaskHistory({ settings: () => s, talks: { get: () => undefined } as never, board: () => ({ list: () => [], get: () => undefined }) as never, io: store, later: run => later.push(run) });
  await h.load();
  return { h, s, move: (to: string) => moveTalks(h, store, s, to, async () => undefined), here: (key = "k") => h.store.get(key)?.rounds.map(r => r.answer).join(""),
    wait: async () => { for (let i = 0; i < 12; i++) { while (later.length) later.shift()?.(); await new Promise(r => setTimeout(r, 1)); } } };
}

// ---- moving them ---------------------------------------------------------------------------------------------------
for (const [name, mine, theirs, want] of [["the new place has the newer copy", talk("1A", 1), talk("1B", 2), "1AB"], ["the old place has the newer copy", talk("1A", 2), talk("1B", 1), "1BA"]] as const) {
  const v = vault({ [`${OWN}/${N}`]: file(mine), [`${VAULT}/${N}`]: file(theirs) }), d = await start(v);
  eq(`move, ${name}: the rounds of both are there, the old file is gone`, [await d.move(VAULT), v.at(VAULT), v.at(OWN)], [true, { [N]: want }, {}]);
  d.h.store.put(talk(want + "C", 9)); await d.h.flush();
  eq("…also after the next save and a restart", [v.at(VAULT), (await start(v, VAULT)).here()], [{ [N]: want + "C" }, want + "C"]);
}
{
  const v = vault({ [`${OWN}/${N}`]: file(talk("1", 0)) }), d = await start(v);
  v.f.set(`${OWN}/${M}`, file(other)); v.f.set(`${OWN}/${N}`, file(talk("1B", 1)));
  eq("move: what a sync brought into the old place since the start comes along", [await d.move(VAULT), v.at(VAULT), v.at(OWN)], [true, { [N]: "1B", [M]: "M" }, {}]);
}
{
  const v = vault({ [`${OWN}/${N}`]: file(talk("1", 0)) }), d = await start(v);
  let lists = 0;
  v.bad.before = p => { if (p === OWN && ++lists === 3) { v.f.set(`${OWN}/${M}`, file(other)); v.f.set(`${OWN}/${N}`, file(talk("1B", 1))); } };
  eq("move: what comes into the old place while it runs is taken along and not deleted there", [await d.move(VAULT), v.at(VAULT), v.at(OWN)], [true, { [N]: "1B", [M]: "M" }, { [N]: "1B", [M]: "M" }]);
}
for (const [name, set] of [
  ["one file cannot be written", (v: ReturnType<typeof vault>) => { let n = 0; v.bad.write = p => p.startsWith(VAULT) && n++ === 1; }],
  ["another device writes there meanwhile", (v: ReturnType<typeof vault>) => { v.bad.write = p => { if (p === `${VAULT}/${M}` || p === `${VAULT}/${N}`) v.f.set(`${VAULT}/${p.endsWith(N) ? M : N}`, file(talk("1BZ", 7))); return false; }; }],
] as const) {
  const v = vault({ [`${OWN}/${N}`]: file(talk("1A", 1)), [`${OWN}/${M}`]: file(other), [`${VAULT}/${N}`]: file(talk("1B", 2)) }), d = await start(v);
  set(v);
  eq(`move fails, ${name}: the setting stays, the old place is as it was, nothing here has changed`, [await d.move(VAULT), d.s.talkFolder, v.at(OWN), d.here()], [false, "", { [N]: "1A", [M]: "M" }, "1A"]);
  v.bad.write = undefined;
  eq("…the new place lost nothing", v.at(VAULT)[N].startsWith("1B"), true);
  d.h.store.put(talk("1AC", 9)); await d.h.flush();
  eq("…and the next save keeps the old round", [v.at(OWN), (await start(v)).here()], [{ [N]: "1AC", [M]: "M" }, "1AC"]);
  eq("…tried again when all is well: everything is there", [await d.move(VAULT), v.at(VAULT)[N].includes("A") && v.at(VAULT)[N].includes("B") && v.at(VAULT)[N].includes("C"), v.at(VAULT)[M] !== undefined, v.at(OWN)], [true, true, true, {}]);
}
{
  const whole = file(talk("1A", 1)), all = { [`${OWN}/${N}`]: whole, [`${OWN}/${M}`]: file(other) };
  const cases: [string, (v: ReturnType<typeof vault>) => void, (v: ReturnType<typeof vault>) => void][] = [
    ["the folder could not be read at the start", v => { v.bad.list = p => p === OWN; }, v => { v.bad.list = undefined; }],
    ["one file was held by another program at the start", v => { v.bad.read = p => p === `${OWN}/${N}`; }, v => { v.bad.read = undefined; }],
    ["one file was half synced at the start", v => { v.f.set(`${OWN}/${N}`, whole.slice(0, 60)); }, v => { v.f.set(`${OWN}/${N}`, whole); }],
  ];
  for (const [name, before, after] of cases) {
    const v = vault(all); before(v); const d = await start(v); after(v);
    eq(`move, ${name}: not moved yet, nothing is deleted`, [await d.move(VAULT), d.s.talkFolder, v.f.get(`${OWN}/${N}`) === whole, v.f.has(`${OWN}/${M}`)], [false, "", true, true]);
    await d.wait();
    eq("…once it was read: moved, all of it", [await d.move(VAULT), v.at(VAULT)], [true, { [N]: "1A", [M]: "M" }]);
  }
  const v = vault({ ...all, [`${OWN}/${N}`]: JSON.stringify({ version: 3, talks: [talk("1A", 1)] }) }), d = await start(v);
  eq("move, one file is of a newer version: nothing is moved, everything stays", [await d.move(VAULT), d.s.talkFolder, v.at(OWN), v.at(VAULT)], [false, "", { [N]: "1A", [M]: "M" }, {}]);
}
{
  const v = vault({ [`${OWN}/${N}`]: file(talk("1A", 1)), [`${VAULT}/${N}`]: file(talk("1A", 1)) }), d = await start(v);
  d.h.forget("k");
  eq("move: what was deleted here does not come back from the new place", [await d.move(VAULT), v.at(VAULT), (await start(v, VAULT)).here()], [true, { [N]: "" }, undefined]);
  const w = vault({ [`${OWN}/${N}`]: file(talk("1A", 1)), [`${VAULT}/${N}`]: file(null, [["k", T0 + 5]]) }), e = await start(w);
  eq("move: what was deleted there does not come back from here", [await e.move(VAULT), w.at(VAULT)], [true, { [N]: "" }]);
}

// Another device writes into a place just before a file there goes or is put back (GPT's review of 12-26)
const plus = (o: string) => (o === N ? file(talk("1AB", 5)) : file(talk("MB", 5, { key: "m", note: "m.md", paths: ["m.md"] })));
for (const [name, there] of [["nothing there before", {}], ["records there before", { [`${VAULT}/${N}`]: file(talk("1", 0)) }]] as const) {
  const v = vault({ [`${OWN}/${N}`]: file(talk("1A", 1)), ...there }), d = await start(v), write = v.a.write.bind(v.a);
  let came = false;
  v.a.write = async (p, t) => { await write(p, t); if (p === `${VAULT}/${N}` && !came) { came = true; v.f.set(p, plus(N)); } };
  eq(`move, ${name}, another device adds a round right after a file was written: not moved, that round stays`, [await d.move(VAULT), v.at(VAULT), v.at(OWN), d.here()], [false, { [N]: "1AB" }, { [N]: "1A" }, "1A"]);
  eq("…tried again: moved, with that round", [await d.move(VAULT), v.at(VAULT), v.at(OWN), d.here()], [true, { [N]: "1AB" }, {}, "1AB"]);
}
{
  const v = vault({ [`${OWN}/${N}`]: file(talk("1A", 1)), [`${OWN}/${M}`]: file(other) }), d = await start(v), write = v.a.write.bind(v.a);
  let n = 0, first = "";
  v.a.write = async (p, t) => { if (p.startsWith(VAULT) && ++n === 2) { v.f.set(first, plus(first.slice(VAULT.length + 1))); throw new Error("EIO"); } first ||= p.startsWith(VAULT) ? p : ""; return write(p, t); };
  eq("move, a write fails after another device added a round to the file before it: that round stays", [await d.move(VAULT), Object.values(v.at(VAULT)).map(x => x.includes("B")), v.at(OWN)], [false, [true], { [N]: "1A", [M]: "M" }]);
}
{
  const was = file(talk("1Z", 0)), v = vault({ [`${OWN}/${N}`]: file(talk("1A", 1)), [`${VAULT}/${N}`]: was }), d = await start(v), write = v.a.write.bind(v.a);
  let n = 0;
  v.a.write = async (p, t) => { if (p.startsWith(VAULT) && !n++) { await write(p, t.slice(0, 90)); throw new Error("ENOSPC"); } return write(p, t); };
  eq("move, a write breaks off half-way: that file is put back as it was", [await d.move(VAULT), v.f.get(`${VAULT}/${N}`) === was], [false, true]);
}
{
  const v = vault({ [`${OWN}/${N}`]: file(talk("1A", 1)), [`${OWN}/${M}`]: file(other) }), d = await start(v), remove = v.a.remove.bind(v.a);
  let late = "";
  v.a.remove = async p => { await remove(p); if (!late && p.startsWith(OWN)) { late = p.endsWith(N) ? M : N; v.f.set(`${OWN}/${late}`, plus(late)); } };
  const ok = await d.move(VAULT);
  eq("moved, an old file changes just before its turn to go: its new round is in both places", [ok, v.at(VAULT)[late].endsWith("B"), Object.keys(v.at(OWN))], [true, true, [late]]);
}

// ---- a sync program's second copy of a file ("… (conflicted copy).json") -------------------------------------------
for (const [name, a, b] of [["older", 2, 1], ["newer", 1, 2]] as const) {
  const copy = N.replace(".json", " (conflicted copy).json"), v = vault({ [`${VAULT}/${N}`]: file(talk("1A", a)), [`${VAULT}/${copy}`]: file(talk("1B", b)) }), d = await start(v, VAULT);
  const all = a > b ? "1BA" : "1AB";
  await d.h.flush();
  eq(`second copy, ${name}: both rounds show, in one file; the copy goes once they are written`, [d.here(), v.at(VAULT)], [all, { [N]: all }]);
}
{
  const copy = N.replace(".json", ".sync-conflict.json"), v = vault({ [`${VAULT}/${N}`]: file(talk("1A", 2)), [`${VAULT}/${copy}`]: file(talk("1B", 1)) });
  v.bad.write = p => p === `${VAULT}/${N}`;
  const d = await start(v, VAULT); await d.h.flush();
  eq("second copy, the first file cannot be written now: the copy stays until it is", v.at(VAULT), { [N]: "1A", [copy]: "1B" });
  v.bad.write = undefined; await d.h.flush();
  eq("…then it goes", v.at(VAULT), { [N]: "1BA" });
}

// ---- after an import -----------------------------------------------------------------------------------------------
{
  const v = vault({ [`${VAULT}/${N}`]: file(talk("1Z", 5)) }), d = await start(v, VAULT);
  const plan = d.h.importPlan(exportText([talk("1A", 1)], T0));
  if (plan) d.h.importApply(plan, () => "theirs");
  await d.h.flush();
  eq("import, the backup's taken: it stands in the file as you chose", v.at(VAULT), { [N]: "1A" });
  v.f.set(`${VAULT}/${N}`, file(talk("1AB", 6))); // the other device went on with it
  d.h.store.put(talk("1AC", 7)); await d.h.flush();
  eq("import, then another device adds a round in the same session: it stays", v.at(VAULT), { [N]: "1ABC" });
}
{
  const v = vault({ [`${VAULT}/${N}`]: file(talk("1A", 1)) }), a = await start(v, VAULT), b = await start(v, VAULT);
  a.h.forget("k"); await a.h.flush(); b.h.store.touchAll(); await b.h.flush();
  const plan = a.h.importPlan(exportText([talk("1A", 1)], T0));
  if (plan) a.h.importApply(plan, () => "theirs");
  await a.h.flush(); b.h.store.touchAll(); await b.h.flush();
  eq("import of what was deleted: the other device does not delete it again, also after a restart", [v.at(VAULT), b.here(), (await start(v, VAULT)).here()], [{ [N]: "1A" }, "1A", "1A"]);
}

// ---- the one file of 0.5.2 -----------------------------------------------------------------------------------------
{
  const old = (t: KeptTalk) => JSON.stringify({ version: 2, talks: [t] });
  for (const [name, a, b, want] of [["newer", 1, 2, "1AB"], ["older", 2, 1, "1BA"]] as const) {
    const v = vault({ [`${OWN}/${N}`]: file(talk("1A", a)), "p/talks.json": old(talk("1B", b)) }), d = await start(v); await d.h.flush();
    eq(`0.5.2 file, ${name} than the new one: the rounds of both, then it goes`, [v.at(OWN), v.f.has("p/talks.json")], [{ [N]: want }, false]);
  }
  const v = vault({ "p/talks.json": JSON.stringify({ version: 2, talks: [talk("1A", 1), { key: "half" }] }) }), d = await start(v); await d.h.flush();
  eq("0.5.2 file with something in it that cannot be read: the rest comes in, the file stays", [v.at(OWN), v.f.has("p/talks.json")], [{ [N]: "1A" }, true]);
}
{
  // Another device is still on 0.5.2 and writes its file again before it goes
  const v = vault({ "p/talks.json": file(talk("1A", 1)) }), d = await start(v);
  v.f.set("p/talks.json", file(talk("1AB", 5)));
  await d.h.flush();
  eq("0.5.2 file, changed since it was read: it stays until that is written too", [v.f.has("p/talks.json"), d.here()], [true, "1AB"]);
  await d.h.flush();
  eq("…then it goes", [v.at(OWN), v.f.has("p/talks.json")], [{ [N]: "1AB" }, false]);
  const half = vault({ "p/talks.json": file(talk("1A", 1)) }), e = await start(half);
  half.f.set("p/talks.json", file(talk("1AB", 5)).slice(0, 80));
  await e.h.flush(); await e.h.flush();
  eq("0.5.2 file, half synced just then: it stays for the next start", [half.at(OWN), half.f.has("p/talks.json")], [{ [N]: "1A" }, true]);
}
