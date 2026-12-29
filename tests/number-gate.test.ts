// 千万不能擅自改内容 (user 12-26): a rewrite that goes in as one piece (one with a table among other words, one put in from its discussion) names the
// numbers of yours it changes first; nothing is written before you say so.
import { eq } from "./harness";
import { numberChanges } from "../src/core/number-changes";
import { NumberGate, type NumbersAsk } from "../src/services/number-gate";
import { setup, tick } from "./task-kit";

const T = "| 方法 | 粉 | 用时 |\n|---|---|---|\n| 手冲 | 15 g | 2 分 30 秒 |\n| 法压 | 18 | 4 |";
const ch = (from: string, to: string, asked = "") => { const c = numberChanges(T, T.replace(from, to), asked); return c && [c.gone, c.came, c.moved]; };
eq("changed, gone, new, moved", [ch("15 g", "16 g"), ch("15 g", "15 mg"), ch("| 4 |", "| |"), ch("手冲 |", "手冲 7 分钟 |"), ch("| 手冲 | 15 g | 2 分 30 秒 |\n| 法压 | 18 | 4 |", "| 法压 | 18 | 4 |\n| 手冲 | 15 g | 2 分 30 秒 |")],
  [[["15 g"], ["16 g"], false], [["15 g"], ["15 mg"], false], [["4"], [], false], [[], ["7 分钟"], false], [[], [], true]]);
eq("one changed into a number that stands elsewhere too: not said to be moved", ch("15 g", "18 g"), [["15 g"], ["18 g"], false]);
eq("no change: the words around, the same amount, what you asked for", [ch("手冲", "手冲（V60）"), ch("2 分 30 秒", "150 秒"), ch("18", "20", "把 18 改成 20")], [null, null, null]);
{
  const asked: NumbersAsk[] = [], g = new NumberGate(() => a => { asked.push(a); });
  let wrote = 0;
  const way = (): boolean => { if (!g.pass({ old: "15 g", neu: "16 g", asked: "" }, way, () => { /* nothing */ })) return false; wrote++; return true; };
  eq("asked first; 先不写: nothing", [way(), asked.length, (asked[0].back(), wrote)], [false, 1, 0]);
  asked[0].anyway();
  eq("照样写进去: once; the next time it is asked again", [wrote, way(), asked.length], [1, false, 2]);
}

/** Selected text with a rewrite of it ready. */
async function rewrite(old: string, neu: string, deep: boolean) {
  const k = setup(), doc = old + "\n\n后文。", asked: NumbersAsk[] = [];
  Object.assign(k.tasks.host, { askNumbers: (a: NumbersAsk) => { asked.push(a); } });
  const e = k.editor(doc, 0), t = k.tasks.sendAt(e.view, old.length, "说得更清楚", deep, undefined, { from: 0, to: old.length });
  if (typeof t === "string") throw new Error(t);
  await tick(); k.sent[0].ok(neu); for (let i = 0; i < 8; i++) await tick();
  e.moveTo(old.length);
  return { e, t, asked, doc, put: () => k.tasks.put(e.view, t.talk) };
}
await (async () => {
  const x = await rewrite("粉 15 g，水 240 g。", "用了 16 g 粉和 240 g 水。", true), before = x.e.doc;
  eq("插入正文 of a rewrite: the numbers first, nothing written", [x.put(), x.e.doc === before, x.asked.map(a => [a.gone, a.came, a.unsure])], [false, true, [[["15 g"], [], ["16 g"]]]]); // (16 g is in none of the texts: it goes in with 〔待查〕 after it)
  x.asked[0].anyway();
  eq("照样写进去: it goes in, one Ctrl+Z gives your text back", [x.e.doc.startsWith("用了 16 g〔待查〕 粉和 240 g 水。"), x.asked.length, (x.e.undo(), x.e.doc)], [true, 1, x.doc]);
  const y = await rewrite("粉 15 g，水 240 g。", "用了 15 g 粉和 240 g 水。", true);
  eq("the same numbers: goes in at once", [y.put(), y.asked.length], [true, 0]);
  // A table alone is looked at cell by cell (0.5.5, editor/thing-over.ts): not asked a second time
  const w = await rewrite(T, T.replace("15 g", "240 g"), false), table = w.e.doc;
  eq("a table alone: shown over yours, what changes and what is in none of your texts said under it", [w.e.ghost?.thing?.title, w.e.doc === table, w.e.ghost?.taskUi?.warns], ["改了 1 格", true, ["你原文里没有 240 g"]]);
  eq("…one Tab takes it, no question", [w.e.tab(), w.e.doc.includes("240 g"), w.asked.length], [true, true, 0]);
  const both = "配方：\n\n" + T;
  const z = await rewrite(both, both.replace("15 g", "240 g").replace("2 分 30 秒", "150 秒"), false), was = z.e.doc;
  eq("a table among other words, Tab: taken as a whole, so the numbers first", [z.e.tab(), z.e.doc === was, z.asked.map(a => a.gone)], [true, true, [["15 g"]]]);
  z.asked[0].back();
  eq("先不写: yours stands", z.e.doc === was, true);
  z.e.tab(); z.asked[1].anyway();
  eq("照样写进去", [z.e.doc.includes("15 g"), z.e.doc.includes("150 秒"), z.asked.length], [false, true, 2]);
})();
