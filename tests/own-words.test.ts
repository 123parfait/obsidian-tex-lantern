// Your own words for formulas (learning/own-words.ts): formulas after your words, shortcuts you taught, the
// "Learn from my choices" switch, and all candidates competing in one list (Habits.boost).
import { eq } from "./harness";
import { fakeApp } from "./fake-app";
import { learnOwn, nameBefore, namedOnLine, ownFor, shortcutIn, OwnFormula } from "../src/learning/own-words";
import { askItems, askedOn, shortcutOf } from "../src/services/ask";
import { AiMemory } from "../src/learning/ai-memory";
import { Habits, emptyHabits } from "../src/learning/habits";

const P = "P=\\sqrt{3}UI\\cos\\varphi";
const at = (app: ReturnType<typeof fakeApp>, line: string, after = "") =>
  app.service.candidates({ textBefore: line, lineBefore: line, lineAfter: after, nextLine: null, pos: line.length, scene: "" });

// Words before a formula
eq("name: plain words", nameBefore("三相功率 ").name, "三相功率");
eq("name: linking words go", [nameBefore("由电压方程可得 ").name, nameBefore("三相功率为：").name, nameBefore("所以三相功率的公式为 ").name], ["电压方程", "三相功率", "三相功率"]);
eq("name: last clause, list mark off", nameBefore("- 已知电压，三相功率 ").name, "三相功率");
eq("name: English", [nameBefore("Ohm's law: ").name, nameBefore("so the kinetic energy is ").name], ["ohm's law", "kinetic energy"]);
eq("name: not a name", [nameBefore("").name, nameBefore("这里是一段很长很长很长的普通中文句子说明 ").name, nameBefore("x ").name], ["", "", ""]);
eq("formulas on a line", namedOnLine(`三相功率 $${P}$，线电压 $U_L$`).map(f => f.name + "|" + f.sep), ["三相功率| ", "线电压| "]);
eq("`code` is not a formula", namedOnLine("价格 `$5$`"), []);
{
  const mine: OwnFormula[] = [];
  learnOwn(mine, `三相功率 $${P}$`, 1);
  eq("written once: not offered yet", ownFor(mine, "三相功率 "), []);
  learnOwn(mine, `三相功率 $${P}$`, 2);
  eq("the same line again: still once", ownFor(mine, "三相功率 "), []);
  learnOwn(mine, `所以三相功率为 $${P}$。`, 3);
  eq("twice on different lines (similar words): learned", ownFor(mine, "三相功率 ").map(e => e.tex), [P]);
  eq("one entry for both", mine.length, 1);
}

// In the editor pipeline
{
  const app = fakeApp();
  app.habits.learnLine(`三相功率 $${P}$`);
  eq("once: no gray text after the words", at(app, "三相功率").filter(s => s.id === "own-formula").length, 0);
  app.habits.learnLine(`由三相功率 $${P}$ 可以算出`);
  const top = at(app, "三相功率")[0];
  eq("twice: typing the words offers it", [top?.id, top?.insert], ["own-formula", ` $${P}$§`]);
  eq("after 为: just the formula", at(app, "三相功率为 ")[0]?.insert, `$${P}$§`);
  eq("not in a title", at(app, "## 三相功率").filter(s => s.id === "own-formula").length, 0);
  eq("not in the middle of a line", at(app, "三相功率", "还有").filter(s => s.id === "own-formula").length, 0);
  eq("right after $: your formula first", at(app, "三相功率 $")[0]?.id, "own-guess");
  eq("no AI needed there", app.service.sureLocally("三相功率"), "local");
}
{
  const app = fakeApp();
  app.settings.learnHabits = false;
  app.habits = new Habits(emptyHabits(), () => app.settings.learnHabits);
  app.habits.learnLine(`三相功率 $${P}$`); app.habits.learnLine(`三相功率为 $${P}$`);
  app.habits.pick("x", "heading");
  eq("learning off: nothing new kept", [app.habits.d.mine.length, Object.keys(app.habits.d.picks).length], [0, 0]);
}

// Shortcuts
eq("teach: forms", [shortcutIn("sxgl 就是三相功率"), shortcutIn("以后 zcl = 转差率"), shortcutIn("ohm means Ohm's law")],
  [{ abbr: "sxgl", to: "三相功率" }, { abbr: "zcl", to: "转差率" }, { abbr: "ohm", to: "Ohm's law" }]);
eq("teach: not a shortcut", [shortcutIn("三阶矩阵"), shortcutIn("x = 1"), shortcutOf("table 是三列的")], [null, null, null]);
{
  const a = askedOn(";;sxgl 就是三相功率", ";;")!;
  const items = askItems(a, 0, 15, { words: {}, memory: new AiMemory([]), aiOn: true });
  eq(";;sxgl 就是…: kept locally, AI not asked", items.map(s => s.id), ["ask-short"]);
}
{
  const app = fakeApp();
  app.habits.d.short.jqxx = "机器学习";
  eq("shortcut, no formula known: the words", at(app, "jqxx").map(s => [s.id, s.insert]), [["shortcut-words", "机器学习§"]]);
  app.habits.d.short.sxgl = "三相功率";
  eq("shortcut, the local list knows it: its formula first", at(app, "sxgl").map(s => s.id), ["shortcut", "shortcut-words"]);
  app.habits.learnLine(`三相功率 $${P}$`); app.habits.learnLine(`三相功率为 $${P}$`);
  eq("shortcut for words with your formula: YOUR formula", at(app, "已知 sxgl")[0]?.insert, `$${P}$§`);
  eq("shortcut inside a formula: the formula", at(app, "$sxgl")[0]?.insert, P + "§");
  eq("part of a longer word: nothing", at(app, "asxgl").filter(s => s.id.startsWith("shortcut")).length, 0);
  app.habits.d.short.pt = "勾股定理";
  eq("shortcut to a well-known formula", at(app, "pt")[0]?.insert, "$a^2 + b^2 = c^2$§");
  app.habits.d.short.ke = "$E_k=\\frac{1}{2}mv^2$";
  eq("shortcut to a formula itself", at(app, "ke").map(s => s.insert), ["$E_k=\\frac{1}{2}mv^2$§"]);
}

// All candidates in one list: what you chose after this same input moves it up
{
  const app = fakeApp();
  const ids = () => at(app, "$\\si").map(s => s.id).filter(id => id === "cmd:sin" || id === "cmd:sigma");
  const before = ids();
  const other = before[1];
  for (let i = 0; i < 3; i++) app.habits.pick("\\si", other);
  eq("picked after the same prefix: comes first", ids()[0], other);
}

// Notes are learned as you open / edit them; what was learned is kept on disk; unchanged notes are never read twice
import { VaultIndex } from "../src/learning/vault-index";
await (async () => {
  const notes: Record<string, string> = { "a.md": "欧姆定律 $U = IR$ 和 $P = UI$", "b.md": "动能 $E_k = \\frac{1}{2}mv^2$" };
  const stamps: Record<string, string> = { "a.md": "1", "b.md": "1" };
  let reads = 0;
  const files = new Map<number, string>();
  const src = { list: () => Object.keys(notes), read: async (p: string) => { reads++; return notes[p]; }, enabled: () => true, stamp: (p: string) => stamps[p] };
  const store = { load: async (k: number) => files.get(k) ?? null, save: async (k: number, t: string) => { if (t) files.set(k, t); else files.delete(k); } };
  const idx = new VaultIndex(src, store);
  eq("index: nothing read at start", [await idx.restore(), reads], [0, 0]);
  await idx.update("a.md");
  await idx.update("a.md");
  eq("index: an unchanged note is read once", reads, 1);
  stamps["a.md"] = "2"; notes["a.md"] += " $F = ma$";
  await idx.update("a.md");
  eq("index: changed → read again", [reads, idx.learner.size > 2], [2, true]);
  await idx.flush();
  eq("index: kept on disk, one small file per group of notes", [files.size, (JSON.parse([...files.values()][0]) as { notes: Record<string, { s: string }> }).notes["a.md"].s], [1, "2"]);
  // next session
  const idx2 = new VaultIndex(src, store);
  reads = 0;
  eq("index: next session comes back without reading", [await idx2.restore(), reads, idx2.learner.size], [1, 0, idx.learner.size]);
  await idx2.update("a.md");
  eq("index: still unchanged after a restart → not read", reads, 0);
  eq("index: learn the whole vault once (unchanged skipped)", [await idx2.learnAll(), reads], [1, 1]);
  await idx2.forget();
  eq("index: learning off → forgotten, on disk too", [idx2.learner.size, files.size], [0, 0]);
})();

// Turning learning off while a save is on its way: nothing comes back afterwards (user found it with concurrent writes)
import { MAX_NOTES } from "../src/learning/vault-index";
await (async () => {
  const files = new Map<number, string>();
  let release: () => void = () => {};
  const slow = new Promise<void>(r => { release = r; });
  let on = true;
  const store = { load: async (k: number) => files.get(k) ?? null, save: async (k: number, t: string) => { if (t) await slow; if (t) files.set(k, t); else files.delete(k); } };
  const notes: Record<string, string> = {};
  for (let i = 0; i < 40; i++) notes[`n${i}.md`] = `公式 $x_${i} + 1$`;
  const idx = new VaultIndex({ list: () => Object.keys(notes), read: async p => notes[p], enabled: () => on, stamp: () => "1" }, store);
  await idx.learnAll();
  const saving = idx.flush();       // a write starts and waits on the disk
  on = false;
  const wiping = idx.forget();      // learning switched off meanwhile
  release();
  await saving; await wiping;
  eq("off during a save: nothing written back", files.size, 0);
  // Closing the plugin right after a change still writes it
  on = true;
  const idx2 = new VaultIndex({ list: () => Object.keys(notes), read: async p => notes[p], enabled: () => on, stamp: () => "1" }, store);
  await idx2.update("n1.md");
  const f = idx2.flush(true); idx2.stop(); await f; // the way the plugin closes
  eq("closing right after a change: still kept", files.size, 1);
})();

// Full: the note unused the longest makes room, so what you write now is always learned
await (async () => {
  const paths = Array.from({ length: MAX_NOTES + 1 }, (_, i) => `n${i}.md`);
  let now = 0;
  const realNow = Date.now;
  Date.now = () => ++now;
  const idx = new VaultIndex({ list: () => paths, read: async p => `公式 $y_{${p}} = 1$`, enabled: () => true, stamp: () => "1" });
  for (const p of paths.slice(0, MAX_NOTES)) await idx.update(p);
  await idx.update("n0.md"); // opened again: used recently
  await idx.update(paths[MAX_NOTES]);
  Date.now = realNow;
  eq("full: the new note is learned", idx.learner.has(paths[MAX_NOTES]), true);
  eq("full: the one unused longest made room (not the one just opened)", [idx.learner.has("n1.md"), idx.learner.has("n0.md"), idx.learner.noteCount], [false, true, MAX_NOTES]);
})();

// On disk never more than MAX_SAVED notes: a file holding a note pushed out is rewritten too (user reproduced 1,001)
import { MAX_SAVED } from "../src/learning/vault-index";
await (async () => {
  const files = new Map<number, string>();
  const store = { load: async (k: number) => files.get(k) ?? null, save: async (k: number, t: string) => { if (t) files.set(k, t); else files.delete(k); } };
  const paths = Array.from({ length: MAX_SAVED + 1 }, (_, i) => `m${i}.md`);
  let now = 0;
  const realNow = Date.now;
  Date.now = () => ++now;
  const idx = new VaultIndex({ list: () => paths, read: async p => `公式 $z_{${p}} = 2$`, enabled: () => true, stamp: () => "1" }, store);
  for (const p of paths.slice(0, MAX_SAVED)) await idx.update(p);
  await idx.flush();
  await idx.update(paths[MAX_SAVED]);
  await idx.flush();
  Date.now = realNow;
  const onDisk = [...files.values()].flatMap(t => Object.keys((JSON.parse(t) as { notes: Record<string, unknown> }).notes));
  eq("disk: still at most MAX_SAVED notes after one more", [onDisk.length, onDisk.includes("m0.md"), onDisk.includes(paths[MAX_SAVED])], [MAX_SAVED, false, true]);
})();

// Learning off, then on again before the files are cleared: the old notes do not come back
await (async () => {
  const files = new Map<number, string>();
  let release: () => void = () => {};
  const slow = new Promise<void>(r => { release = r; });
  const store = { load: async (k: number) => files.get(k) ?? null, save: async (k: number, t: string) => { if (!t) await slow; if (t) files.set(k, t); else files.delete(k); } };
  let on = true;
  const notes: Record<string, string> = { "a.md": "公式 $w = 1$", "b.md": "公式 $v = 2$" };
  const idx = new VaultIndex({ list: () => Object.keys(notes), read: async p => notes[p], enabled: () => on, stamp: () => "1" }, store);
  await idx.learnAll(); await idx.flush();
  on = false;
  const wiping = idx.forget();   // clearing the files, still on its way
  on = true;
  const back = idx.restore();    // switched on again at once
  release();
  await wiping;
  eq("off then on at once: nothing old comes back", [await back, idx.learner.noteCount, files.size], [0, 0, 0]);
})();
