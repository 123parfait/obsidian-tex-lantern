// What AI says by itself is no basis for what it says next (user, 12-26): a number it gave as general knowledge, or
// while nothing went along to compare with, has to be found or marked anew. And what goes back to AI of a discussion:
// pointing at an answer never takes the question away, and nothing is said to be cut that is not.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { Talks } from "../src/discuss/talks";
import { readRound, roundOut } from "../src/discuss/round-format";
import { wholeKind } from "../src/editor/source-marks";
import { wholeWords } from "../src/editor/source-rows";
import { pickItems } from "../src/tasks/pick";

const NOTE = "# 记录\n\n今天读数偏低，豆子 15 g，明天再测一次。\n\n";
const wait = async () => { for (let i = 0; i < 8; i++) await tick(); };
/** A discussion; every time AI is asked again only for some places, it answers `again` (or nothing that helps). */
async function talk(request: string, answer: string, note = NOTE) {
  const k = setup();
  k.notes.set("n.md", note);
  const e = k.editor(note, undefined, "n.md"), t = k.tasks.sendAt(e.view, note.length, request, true);
  if (typeof t === "string") throw new Error(t);
  const rounds = () => k.tasks.talks.get(t.talk)?.rounds ?? [], asked: string[] = [];
  const reply = async (n: number, a: string, again: string) => { k.sent[n].ok(a); await wait(); for (let i = n + 1; i < k.sent.length; i++) { asked.push(k.sent[i].prompt); k.sent[i].ok(again); await wait(); } };
  await reply(0, answer, "");
  return { ...k, t, e, rounds, asked, bad: (i: number) => rounds()[i]?.marks?.filter(m => m.is === "number").map(m => rounds()[i].answer.slice(m.from, m.to)),
    go: async (q: string, a: string, again = "", quote?: string) => { const n = k.sent.length; k.tasks.followUp(e.view, t.talk, q, undefined, quote); await wait(); const p = k.sent[n].prompt; await reply(n, a, again); return p; } };
}

await (async () => {
  const x = await talk("一般灵敏度多大", "灵敏度大约是 345 mV。<known/>");
  eq("general knowledge: said to be that, not asked again", [x.rounds()[0].marks?.map(m => m.is), x.sent.length], [["known"], 1]);
  const p = await x.go("那这台呢", "这台的灵敏度是 345 mV。<guess/>");
  eq("the next question says that such a number is no source", p.includes("Numbers you gave below as general knowledge or without a source are no source now either"), true);
  eq("the same number as a fact in the next round: marked", x.bad(1), ["345 mV"]);
  eq("…AI is asked again once, and told why", [x.asked.length, /345 mV stands in none of the texts[^\n]*an earlier answer of yours is no source for it/.test(x.asked[0])], [1, true]);
  await x.go("两倍是多少", "两倍是 690 mV。<calc>345 mV * 2 = 690 mV</calc>");
  eq("a sum on it does not count as worked out", [x.bad(2), x.rounds()[2].marks?.some(m => m.is === "sum")], [["690 mV"], false]);
  await x.go("再说一次", "灵敏度是 345 mV。<guess/>", `<fix k="1">灵敏度一般是 345 mV。<known/></fix>`);
  eq("asked again, AI says it is general knowledge: shown as that, no longer marked as missing", [x.bad(3), x.rounds()[3].marks?.map(m => m.is)], [[], ["known"]]);
  const n = x.sent.length;
  await x.go("常识再说一次", "灵敏度一般是 345 mV。<known/>");
  eq("general knowledge said again as general knowledge: not asked again", [x.sent.length - n, x.bad(4)], [1, []]);
  await x.go("我量出来就是 345 mV", "好，345 mV 是你量的。<guess/>");
  eq("once you say it yourself it is yours", x.bad(5), []);
})();
await (async () => {
  const x = await talk("豆子用多少", "豆子 15 g。<src n=\"1\">豆子 15 g</src>");
  await x.go("两倍呢", "两倍是 30 g。<calc>15 g * 2 = 30 g</calc>");
  const p = await x.go("再说一次", "是 30 g，原来 15 g。<guess/>");
  eq("nothing of the kind: that is not said", p.includes("are no source now either"), false);
  eq("numbers from the note, and worked out from it, stay a basis", [x.bad(0), x.bad(1), x.bad(2), x.sent.length], [[], [], [], 3]);
})();
await (async () => {
  // Nothing went along (a discussion of its own, no note): its numbers were compared with nothing
  const k = setup(), id = (k.tasks as unknown as { add(x: unknown): number }).add({ mode: "quick", note: "n.md", source: "", request: "灵敏度多大", prompt: "x\n\nRequest: 灵敏度多大", math: false, auto: false });
  k.sent[0].ok("灵敏度是 345 mV。"); await wait();
  const r = k.tasks.talks.list()[0]?.rounds[0];
  eq("nothing went along: said nowhere on the screen, but remembered as compared with nothing", [!!id, r?.marks, r?.loose, r?.loose?.map(([a, b]) => r.answer.slice(a, b))], [true, [], [[5, 11]], ["345 mV"]]);
  eq("…also after it was written and read again", readRound(JSON.parse(JSON.stringify(roundOut(r)))) ?.loose, [[5, 11]]);
})();

await (async () => {
  // Pointing at an answer (引用) is not saying it yourself (GPT's review of 12-26)
  const x = await talk("一般灵敏度多大", "灵敏度大约是 345 mV。<known/>");
  await x.go("这台设备的实测值呢", "这台设备是 345 mV。<guess/>", "", "灵敏度大约是 345 mV。");
  await x.go("再说一次", "这台设备是 345 mV。<guess/>");
  eq("a quoted answer with a number AI knew by itself: still no basis, in this round and the next, and asked again", [x.bad(1), x.bad(2), x.asked.length], [["345 mV"], ["345 mV"], 2]);
  const y = await talk("豆子用多少", "豆子 15 g。<src n=\"1\">豆子 15 g</src>");
  await y.go("两倍呢", "两倍是 30 g。<calc>15 g * 2 = 30 g</calc>", "", "豆子 15 g。");
  await y.go("再说说", "是 30 g。<guess/>", "", "两倍是 30 g。");
  eq("a quoted answer whose numbers hold: they still do", [y.bad(1), y.bad(2), y.asked.length], [[], [], 0]);
})();
await (async () => {
  // AI does not say where an answer comes from, but its numbers are known from this discussion
  const x = await talk("我量过，这次就是 92 ℃", "好，这次水温是 92 ℃。"), is = (i: number) => x.rounds()[i].marks?.map(m => m.is), words = (i: number) => { const r = x.rounds()[i], k = wholeKind(r, pickItems(r.answer)); return k && wholeWords(k, r.answer); };
  eq("your own number: said to be yours, nothing about the rest", [is(0), words(0)], [["yours"], "92 ℃ 是你在这次讨论里说过的；别的内容 AI 没说从哪来"]);
  await x.go("豆子两倍", "30 g。<calc>15 g * 2 = 30 g</calc>");
  await x.go("再说说", "水温 92 ℃，豆子 30 g，共 3 条。");
  eq("one that was worked out before: said or checked before", [is(2), words(2)], [["before"], "92 ℃、30 g 是这次讨论里说过或核对过的；别的内容 AI 没说从哪来"]);
  await x.go("压力呢", "水温 92 ℃，压力 9 bar。");
  eq("one number found nowhere: no source, and that number is marked", [is(3), x.bad(3), words(3)], [["none", "number"], ["9 bar"], "没有依据：AI 没说这一条从哪来"]);
  await x.go("怎么办", "先降一点再试。");
  eq("no number in it: no source", is(4), ["none"]);
  await x.go("压力我调到 6 了", "压力是 6 bar。");
  eq("a number you typed without its unit is yours too", is(5), ["yours"]);
  eq("kept and read again it is the same", readRound(JSON.parse(JSON.stringify(roundOut(x.rounds()[0]))))?.marks?.map(m => m.is), ["yours"]);
})();
await (async () => {
  const x = await talk("电压 120 mV，记住", "记住了。<plain/>");
  await x.go("温度 25 ℃，记住", "记住了。<plain/>");
  await x.go("说说趋势", "趋势向上，第二天更明显。<guess/>");
  const p = await x.go("这条再说说", "好。<plain/>", "", "记住了。");
  eq("pointing at an answer others share the words of: every question still goes along", ["120 mV", "25 ℃", "说说趋势", "趋势向上，第二天更明显。"].map(w => p.includes(w)), [true, true, true, true]);
  eq("…the words themselves once, and nothing is said to be left out", [p.split(`"""记住了。"""`).length - 1, p.split("[the same words as the part quoted above]").length - 1, /left out here/.test(p)], [1, 2, false]);
  const q = await x.go("展开", "好。<plain/>", "", "趋势向上，第二天更明显。");
  eq("pointing at one whole answer: its question goes along", [q.includes("[3] Asked: 说说趋势"), q.split("趋势向上，第二天更明显。").length - 1], [true, 1]);
})();
{
  const t = new Talks();
  t.answered(1, "n", 1, "a".repeat(7000), "ok"); t.answered(1, "n", 2, "b".repeat(7000), "fine");
  eq("two long questions, short answers: nothing is said to be cut", t.recall(1).map(r => [r.answer, r.cut, r.gap]), [["ok", undefined, undefined], ["fine", undefined, undefined]]);
  const u = new Talks();
  u.answered(1, "n", 1, "a".repeat(7000), "x".repeat(2900)); u.answered(1, "n", 2, "b".repeat(4000), "fine");
  eq("a long answer that really is cut says so", [u.recall(1)[0].cut, u.recall(1)[0].answer.includes("[…]")], [true, true]);
}
