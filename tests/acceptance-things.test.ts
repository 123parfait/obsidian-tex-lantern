// 0.5.5 (user 12-26): a table and a flowchart changed over and over, by AI and by hand in turn, the way a long discussion
// goes. The stand-in for AI is a forgetful one: it goes on from its own last version and never looks at what you changed.
// Nothing of yours may be lost, nothing you removed may come back, and there is one table and one drawing all along.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { changeOf, takeChange } from "../src/editor/change-review";
import { anchorTalk } from "../src/editor/talk-anchors";

(globalThis as unknown as { window: unknown }).window ??= globalThis;
const many = async () => { for (let i = 0; i < 12; i++) await tick(); };
type Kit = ReturnType<typeof setup>;
const reply = async (k: Kit, text: string) => { const n = k.sent.length; k.sent[n - 1].ok(text); await many(); if (k.sent.length > n) { k.sent[n].ok(text); await many(); } };
/** The same row of chances every time. */
const dice = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

type Grid = string[][];
const read = (t: string): Grid => t.trim().split("\n").filter((_, i) => i !== 1).map(l => l.split("|").slice(1, -1).map(c => c.trim()));
const write = (g: Grid) => [g[0], g[0].map(() => "---"), ...g.slice(1)].map(r => `| ${r.join(" | ")} |`).join("\n");

/** One discussion of `steps` changes; what went wrong, step by step. */
async function tableTalk(seed: number, steps: number): Promise<{ wrong: string[]; longest: number; hands: number }> {
  const roll = dice(seed), pick = <T>(l: readonly T[]): T => l[Math.floor(roll() * l.length)], k = setup(), wrong: string[] = [];
  let ai: Grid = [["杯子", "容量", "开始", "结束"], ["纸杯", "240 mL", "95 ℃", "61 ℃"], ["瓷杯", "300 mL", "94 ℃", "68 ℃"], ["保温杯", "450 mL", "95 ℃", "88 ℃"], ["玻璃杯", "350 mL", "93 ℃", "64 ℃"], ["搪瓷杯", "280 mL", "94 ℃", "59 ℃"]];
  const first = write(ai), values = "数值：" + ai.slice(1).flat().join("，") + "，" + Array.from({ length: 60 }, (_, i) => `${100 + i} g`).join("，"), doc = `记录。\n\n${values}\n\n${first}\n\n结束。\n`, e = k.editor(doc), from = doc.indexOf(first), talk = 90;
  k.tasks.talks.answered(talk, "a.md", 1000, "把数值列成表，保留整数", first, { deep: true }); k.tasks.talks.taken(talk, 1000, first);
  e.view.dispatch({ effects: anchorTalk.of({ talk, from, to: from + first.length }) });
  const now = () => { const a = e.anchors.find(x => x.talk === talk); return a ? e.doc.slice(a.from, a.to) : ""; };
  const mine = new Map<string, string>(), away = new Set<string>(); // yours: "row|column" → value; rows you took out
  let n = 0, longest = 0, hands = 0;
  const byHand = () => {
    const g = read(now()), t0 = now(), at = e.anchors.find(x => x.talk === talk)!.from, how = roll();
    if (how < 0.7) { // another value in a cell
      const r = 1 + Math.floor(roll() * (g.length - 1)), c = 1 + Math.floor(roll() * (g[0].length - 1)), was = g[r][c], val = `${200 + n++} g`;
      const line = t0.split("\n").findIndex(l => l.split("|")[1]?.trim() === g[r][0]), row = t0.split("\n")[line], off = t0.split("\n").slice(0, line).join("\n").length + 1;
      let p = 0; for (let i = 0; i <= c; i++) p = row.indexOf("|", p) + 1;
      const start = off + p + (row.slice(p).length - row.slice(p).trimStart().length);
      e.view.dispatch({ changes: { from: at + start, to: at + start + was.length, insert: val }, userEvent: "input.type" });
      mine.set(`${g[r][0]}|${g[0][c]}`, val); hands++;
    } else if (g.length > 4) { // a row taken out
      const r = 1 + Math.floor(roll() * (g.length - 1)), lines = t0.split("\n"), line = lines.findIndex(l => l.split("|")[1]?.trim() === g[r][0]), off = lines.slice(0, line).join("\n").length;
      e.view.dispatch({ changes: { from: at + off, to: at + off + 1 + lines[line].length }, userEvent: "delete.selection" });
      away.add(g[r][0]); for (const key of [...mine.keys()]) if (key.startsWith(g[r][0] + "|")) mine.delete(key); hands++;
    }
  };
  for (let s = 0; s < steps; s++) {
    const how = pick(["col", "row", "sort", "drop", "col", "sort"]), name = `备注${s}`;
    let ask = "";
    if (how === "col") { ask = `加一列${name}`; ai = ai.map((r, i) => [...r, i ? `${100 + (s % 60)} g` : name]); }
    else if (how === "row") { ask = `加一行${s} 号杯`; ai = [...ai, [`${s} 号杯`, ...ai[0].slice(1).map(() => `${100 + (s % 60)} g`)]]; }
    else if (how === "sort") { ask = "按第二列重新排一下"; ai = [ai[0], ...ai.slice(1).sort((a, b) => a[1].localeCompare(b[1]))]; if (s % 2) ai = [ai[0], ...ai.slice(1).reverse()]; }
    else if (ai[0].length > 4) { const c = ai[0].length - 1, gone = ai[0][c]; ask = `删掉${gone}这一列`; ai = ai.map(r => r.slice(0, c)); for (const key of [...mine.keys()]) if (key.endsWith("|" + gone)) mine.delete(key); }
    if (!ask) continue;
    k.tasks.followUp(e.view, talk, ask); await many();
    longest = Math.max(longest, k.sent[k.sent.length - 1].prompt.length);
    if (roll() < 0.4) byHand(); // (you go on changing it while AI is writing)
    await reply(k, write(ai)); k.tasks.put(e.view, talk);
    if (changeOf(e.view.state)) takeChange(e.view);
    await many();
    const g = read(now()), cell = (key: string) => { const [r, c] = key.split("|"); return g.find(x => x[0] === r)?.[g[0].indexOf(c)]; };
    for (const key of [...mine.keys()]) if (ask === `删掉${key.split("|")[1]}这一列`) mine.delete(key); // (gone with its column, as you asked)
    for (const [key, val] of mine) if (cell(key) !== val) wrong.push(`${s} ${ask}: ${key} is ${cell(key)}, yours was ${val}`);
    for (const r of away) if (g.some(x => x[0] === r)) wrong.push(`${s} ${ask}: ${r} is back`);
    if (e.doc.split("| 杯子 |").length !== 2) wrong.push(`${s} ${ask}: ${e.doc.split("| 杯子 |").length - 1} tables`);
    if (how === "col" && !g[0].includes(name)) wrong.push(`${s} ${ask}: not done`);
    if (wrong.length > 3) break;
    if (roll() < 0.6) byHand();
  }
  k.tasks.stop();
  return { wrong, longest, hands };
}
let hands = 0;
const SEEDS = [3, 17, 58, 101, 1407, 1777, 2026]; // (1407 and 1777 found faults)
for (const seed of SEEDS) {
  const r = await tableTalk(seed, 30); hands += r.hands;
  eq(`a table changed 30 times (${seed}): your ${r.hands} changes stay, nothing you took out is back, one table`, r.wrong, []);
}
console.log(`  (${hands} changes by hand between and during ${SEEDS.length * 30} of AI's)`);

/** The same for a flowchart: boxes you take out and words you change. */
async function flowTalk(seed: number, steps: number): Promise<string[]> {
  const roll = dice(seed), k = setup(), wrong: string[] = [], talk = 91;
  const nodes = ["烧水", "量茶叶", "温杯", "倒水", "等一会", "出汤", "喝"].map((t, i) => ({ id: "ABCDEFG"[i], t }));
  const draw = (l: typeof nodes) => "```mermaid\nflowchart TD\n" + l.map(x => `  ${x.id}[${x.t}]`).join("\n") + "\n" + l.slice(1).map((x, i) => `  ${l[i].id} --> ${x.id}`).join("\n") + "\n```";
  let ai = nodes.map(x => ({ ...x }));
  const doc = `步骤。\n\n${draw(ai)}\n\n结束。\n`, e = k.editor(doc), from = doc.indexOf("```"), to = doc.indexOf("```", from + 3) + 3;
  k.tasks.talks.answered(talk, "a.md", 1000, "画成流程图，从上到下", draw(ai), { deep: true }); k.tasks.talks.taken(talk, 1000, draw(ai));
  e.view.dispatch({ effects: anchorTalk.of({ talk, from, to }) });
  const now = () => { const a = e.anchors.find(x => x.talk === talk); return a ? e.doc.slice(a.from, a.to) : ""; }, mine = new Map<string, string>(), away = new Set<string>();
  const swap = (was: string, is: string) => { const i = e.doc.indexOf(was); if (i >= 0) e.view.dispatch({ changes: { from: i, to: i + was.length, insert: is }, userEvent: "input.type" }); return i >= 0; };
  const byHand = (s: number) => {
    const here = [...now().matchAll(/^ {2}(\w+)\[([^\]]*)\]$/gm)].map(m => ({ id: m[1], t: m[2] })), x = here[Math.floor(roll() * here.length)];
    if (!x) return;
    if (roll() < 0.6 || here.length < 5) { if (swap(`${x.id}[${x.t}]`, `${x.id}[我写的${s}]`)) mine.set(x.id, `我写的${s}`); return; }
    const lines = now().split("\n").filter(l => !new RegExp(`\\b${x.id}\\b`).test(l)).join("\n"), a = e.anchors.find(y => y.talk === talk)!;
    const old = e.doc.slice(a.from, a.to); // (its line and its arrows, one after the other, as you would)
    for (const l of old.split("\n").filter(l => new RegExp(`^ {2}(?:\\w+ --> )?${x.id}\\b`).test(l))) swap(l + "\n", "");
    if (!lines.includes("```")) return;
    away.add(x.id); mine.delete(x.id);
  };
  for (let s = 0; s < steps; s++) {
    const id = `S${s}`, there = [...now().matchAll(/^ {2}(\w+)\[([^\]]*)\]$/gm)].map(m => ({ id: m[1], t: m[2] })), next = there[1 + Math.floor(roll() * (there.length - 1))], at = Math.max(1, ai.findIndex(x => x.id === next.id)), ask = `在「${next.t}」前面加一步第${s}步`; // (you name it as it is called now)
    ai = [...ai.slice(0, at), { id, t: `第${s}步` }, ...ai.slice(at)];
    k.tasks.followUp(e.view, talk, ask); await many();
    if (roll() < 0.3) byHand(s);
    await reply(k, draw(ai)); k.tasks.put(e.view, talk);
    if (changeOf(e.view.state)) takeChange(e.view);
    await many();
    for (const [n, t] of mine) if (!now().includes(`${n}[${t}]`)) wrong.push(`${s} ${ask}: ${n} is not “${t}” any more`);
    for (const n of away) if (new RegExp(`\\b${n}\\b`).test(now())) wrong.push(`${s} ${ask}: ${n} is back`);
    if (e.doc.split("```mermaid").length !== 2) wrong.push(`${s} ${ask}: ${e.doc.split("```mermaid").length - 1} drawings`);
    if (!now().includes(`${id}[第${s}步]`)) wrong.push(`${s} ${ask}: not done`);
    if (wrong.length > 3) break;
    if (roll() < 0.6) byHand(s + 100);
  }
  k.tasks.stop();
  return wrong;
}
for (const seed of [5, 23, 77, 404, 1123, 1287, 2026]) eq(`a flowchart changed 20 times (${seed}): your words stay, the boxes you took out stay out, one drawing`, await flowTalk(seed, 20), []);
