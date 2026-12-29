// 0.5.5 long discussions: which earlier rounds go along with a question (looked for on this device, pinned by you,
// put right later), and a discussion about a table: every requirement goes along, only the table in the note counts.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { chooseRounds, findRounds } from "../src/discuss/choose";
import { Talks } from "../src/discuss/talks";
import { recallOf } from "../src/discuss/recall";
import { roundCount, roundNo } from "../src/discuss/round-count";
import { mergeFlow, sameFlow } from "../src/core/flow";
import { mergeTable, wholeTable } from "../src/core/table";
import { changeOf, leaveChange } from "../src/editor/change-review";
import { anchorTalk } from "../src/editor/talk-anchors";
import { withoutThings } from "../src/core/thing-text";
import { changedValues } from "../src/context/earlier";
import { mergeCopy } from "../src/discuss/round-merge";
import { settleAdopt } from "../src/discuss/last-wins";
import { readTalk, type KeptTalk } from "../src/discuss/history-format";

const say = (request: string, answer = "好的。") => ({ request, answer, taken: false, task: 1, id: "r-" + request });
/** An answer long enough that only the first and the last five rounds go along by themselves. */
const FILL = "\n" + "慢慢写下去，".repeat(170);
const SHORT = [
  say("我在整理一份泡茶的笔记，先列个提纲"), say("绿茶的水温定成 95 ℃", "记下了，绿茶水温 95 ℃。"), say("茶叶用多少克", "3 g 茶叶。"),
  say("保温杯的容量是 450 mL"), say("再写一段开头", "喝茶的人都知道。"), say("水温不对，改成 80 ℃", "改好了，水温 80 ℃。"),
  say("杯垫用软木的"), say("第二段讲讲茶具"), say("壶的部分短一点"), say("加一句关于陶壶的话"), say("结尾怎么写"), say("结尾再轻松一点"), say("标题换一个"),
];
const TALK = SHORT.map(r => ({ ...r, answer: r.answer + FILL }));

{
  const at = (q: string) => chooseRounds(TALK, q).more.map(i => i + 1);
  eq("search: the round that has it comes back", at("保温杯多大容量"), [4]);
  eq("search: a value put right later brings the round that did it", at("绿茶的水温当时定的多少"), [2, 6]);
  eq("search: 第 N 轮 names it", at("按第 7 轮说的来"), [7]);
  eq("search: a short follow-up looks for nothing", [at("继续"), at("短一点"), at("shorter")], [[], [], []]);
  eq("search: nothing said about it → nothing comes along", at("帮我想想火车时刻"), []);
  eq("search: never one that goes along anyway", at("提纲怎么列的"), []);
  eq("search: at most two", findRounds(TALK, [1, 2, 3, 4, 5, 6], "水温 茶叶 保温杯容量 开头 软木杯垫").length, 2);
  eq("choose: a short discussion goes whole, however many rounds", chooseRounds(SHORT, "保温杯多大容量"), { go: SHORT.map((_, i) => i), more: [], near: [] });
  eq("choose: long ones, six rounds still go", chooseRounds(TALK.slice(0, 6), "x"), { go: [0, 1, 2, 3, 4, 5], more: [], near: [] });
  const pinned = TALK.map((r, i) => (i === 6 ? { ...r, pin: true } : r));
  eq("choose: a pinned round goes along with anything", chooseRounds(pinned, "继续").more, [6]);
  const back = recallOf(pinned, { ask: "保温杯多大容量" });
  eq("recall: real numbers, and what stays behind between them", back.map(r => [r.n, r.gap ?? 0]), [[1, 0], [3, 1], [4, 0], [5, 0], [7, 1], [9, 1], [10, 0], [11, 0], [12, 0], [13, 0]]);
  // AI said what it lacked and the same question went again: one round, under one number everywhere
  const again = [...TALK.slice(0, 2), { ...say("保温杯多大容量", "还缺：杯子的容量"), asked: true }, say("保温杯多大容量", "450 mL"), ...TALK.slice(4)];
  eq("numbers: a round that only led to the same question again has its number", [again.map((_, i) => roundNo(again, i)).slice(0, 6), roundCount(again)], [[1, 2, 3, 3, 4, 5], 12]);
  eq("recall: it does not go, and moves no number", recallOf(again, { ask: "保温杯多大容量" }).map(r => [r.n, r.request.slice(0, 3), r.gap ?? 0]).slice(0, 3), [[1, "我在整", 0], [2, "绿茶的", 0], [3, "保温杯", 0]]);
  const long = TALK.map((r, i) => ({ ...r, answer: "长".repeat(i === 6 || i === 3 ? 5000 : 2900), ...(i === 6 ? { pin: true } : {}) })), cut = recallOf(long, { ask: "保温杯多大容量" });
  eq("recall: too much → the older ones of the last few go first, a pinned one stays", [cut.some(r => r.n === 7), cut.some(r => r.n === 9), cut[0].n, cut[cut.length - 1].n], [true, false, 1, 13]);
}
{
  const t = new Talks({ now: () => 5 });
  for (let i = 1; i <= 5; i++) t.answered(1, "a.md", i, "q" + i, "a" + i);
  eq("pin: three at most, a fourth is refused, pressed again it is off", [t.pin(1, 0), t.pin(1, 1), t.pin(1, 2), t.pin(1, 3), t.pin(1, 1), t.pin(1, 3)], ["on", "on", "on", "full", "off", "on"]);
  eq("pin: kept with when it was changed", [t.get(1)?.rounds.map(r => !!r.pin), t.get(1)?.rounds[1].pinAt], [[true, false, true, true, false], 6]);
}
eq("changed values are named with their round", changedValues([{ was: "95 ℃", now: "80 ℃", round: 6 }]).includes("95 ℃ is now 80 ℃ (said in round 6)"), true);
eq("an answer without its table", withoutThings("看这个：\n| a |\n|---|\n| 1 |\n\n好了", "table", "[T]"), "看这个：\n[T]\n\n好了");
eq("an answer without its drawing", withoutThings("x\n```mermaid\nflowchart TD\nA-->B\n```\ny", "drawing", "[D]"), "x\n[D]\ny");

// A table AI made, changed by hand; then some of it is selected and AI is asked
const T1 = "| 杯子 | 温度 |\n| --- | --- |\n| 甲 | 73.0 ℃ |\n| 乙 | 71.5 ℃ |";
await (async () => {
  const { tasks, sent, editor } = setup();
  const doc = "记录。\n" + T1.replace("73.0", "75.0") + "\n结束。", e = editor(doc), from = doc.indexOf("|"), to = doc.indexOf("\n结束");
  const talk = 77;
  tasks.talks.answered(talk, "note.md", 1000, "做个表，温度保留一位小数", T1);
  tasks.talks.taken(talk, 1000, T1);
  e.view.dispatch({ effects: anchorTalk.of({ talk, from, to }) });
  const t = tasks.sendAt(e.view, to, "加一列华氏度", false, undefined, { from, to });
  await tick();
  const p = sent[0]?.prompt ?? "";
  eq("table: the discussion it came from goes on", typeof t === "string" ? t : t.talk, talk);
  eq("table: what you asked for it before goes along", p.includes("保留一位小数"), true);
  eq("table: the old version does not, the one in the note does", [p.includes("73.0"), p.includes("75.0"), p.includes("as it was then]")], [false, true, true]);
  sent[0].ok("| 杯子 | 温度 | 华氏 |\n| --- | --- | --- |\n| 甲 | 75.0 ℃ | 167.0 ℉ |\n| 乙 | 71.5 ℃ | 160.7 ℉ |"); await tick(); await tick();
  eq("table: said how many of your requests went along", tasks.talks.get(talk)?.rounds[1]?.rules, 1);
  // Two at once: the second one, asked while the first waits, opens its own as before
  const u = tasks.sendAt(e.view, to, "再加一行", false, undefined, { from, to });
  eq("table: a request still there → a new discussion", typeof u !== "string" && u.talk !== talk, true);
})();
await (async () => {
  const { tasks, sent, editor } = setup();
  const doc = "记录。\n" + T1.replace("73.0", "75.0") + "\n结束。", e = editor(doc), from = doc.indexOf("|"), to = doc.indexOf("\n结束"), talk = 78;
  tasks.talks.answered(talk, "note.md", 1000, "做个表", T1);
  tasks.talks.taken(talk, 1000, T1);
  e.view.dispatch({ effects: anchorTalk.of({ talk, from, to }) });
  tasks.followUp(e.view, talk, "加一行丙"); await tick();
  eq("table: going on in its box, too", [sent[0].prompt.includes("73.0"), sent[0].prompt.includes("This is how it stands now"), sent[0].prompt.includes("75.0")], [false, true, true]);
  sent[0].ok(T1.replace("73.0", "75.0") + "\n| 丙 | 70.0 ℃ |"); await tick(); await tick();
  tasks.followUp(e.view, talk, "丙那行再改成大杯"); await tick();
  eq("table: an answer not in the note yet stays as it is", sent[1].prompt.includes("| 丙 | 70.0 ℃ |"), true);
  tasks.stop();
})();
await (async () => {
  const { tasks, sent, editor } = setup();
  const doc = "记录。\n" + T1 + "\n结束。", e = editor(doc), from = doc.indexOf("|"), to = doc.indexOf("\n结束"), talk = 79;
  tasks.talks.answered(talk, "note.md", 1000, "做个表", T1.replace("73.0", "70.0"));
  tasks.talks.taken(talk, 1000, T1.replace("73.0", "70.0"));
  e.view.dispatch({ effects: anchorTalk.of({ talk, from, to }) });
  tasks.followUp(e.view, talk, "改回原来的那版"); await tick();
  eq("table: asked to go back → the earlier version goes along", sent[0].prompt.includes("70.0"), true);
})();
// What went along beyond the usual rounds is kept with the answer
await (async () => {
  const { tasks, sent, editor } = setup();
  const e = editor("笔记。\n;;;q1");
  tasks.send(e.view, e.doc.indexOf(";;;"), "q1", true);
  const talk = tasks.board.list()[0].talk;
  sent[0].ok("a1"); await tick(); await tick();
  const go = async (q: string, a: string) => { tasks.followUp(e.view, talk, q); await tick(); sent[sent.length - 1].ok(a); await tick(); await tick(); };
  await go("保温杯的容量是 450 mL", "记下了。");
  for (let i = 3; i <= 9; i++) await go("step " + i, "Done." + FILL);
  await go("保温杯多大容量", "450 mL。");
  const r = tasks.talks.get(talk)!.rounds;
  eq("brought: the round that was looked up is kept by its id", [r[9].brought, r[8].brought], [[r[1].id], undefined]);
})();

// Two devices share one record: what was set last on either counts, whichever copy was used last
{
  const rec = (usedAt: number, more: object, round: object): KeptTalk => readTalk({ key: "k", mode: "deep", note: "a.md", paths: ["a.md"], source: ";;;q", seen: "", startedAt: 1, usedAt, ...more,
    rounds: [{ id: "r-1", request: "q", answer: "a", taken: false, ...round }, { id: "r-2", request: "q2", answer: "a2", taken: false }] })!;
  const pc = rec(100, { title: "旧名字", titleAt: 10 }, { pin: true, pinAt: 50, taken: true, takenAt: 60 }), phone = rec(200, { title: "新名字", titleAt: 20 }, { pin: false, pinAt: 40 });
  const a = mergeCopy(pc, phone)!, b = mergeCopy(phone, pc)!;
  const of = (t: KeptTalk) => [t.title, t.rounds[0].pin, t.rounds[0].taken, t.usedAt];
  eq("two devices: the later name, pin and 已在正文, on both of them", [of(a.rec), of(b.rec)], [["新名字", true, true, 200], ["新名字", true, true, 200]]);
  eq("two devices: put together once more changes nothing", [mergeCopy(a.rec, b.rec), mergeCopy(b.rec, a.rec)], [null, null]);
  eq("two devices: the file is written when it lacks the later one", [a.fresh, b.fresh], [true, true]);
  const off = rec(300, { titleAt: 30 }, { pin: false, pinAt: 70 });
  eq("two devices: a name or a pin taken away stays away", [mergeCopy(pc, off)!.rec, mergeCopy(off, pc)!.rec].map(t => [t.title, !!t.rounds[0].pin]), [[undefined, false], [undefined, false]]);
  const old = rec(100, { title: "名字" }, { taken: true }), used = rec(200, {}, {});
  eq("a record of before there were times: as it was, the copy used last", mergeCopy(old, used)!.rec.title, undefined);
  const w = { id: "x", note: "a.md", kind: "insert" as const, request: "q", parts: [], at: 5 };
  eq("已核对 on one device reaches the other, and taking it back too", [settleAdopt(w, { ...w, checked: 50 }).checked, settleAdopt({ ...w, checked: 50 }, { ...w, checkAt: 60 }).checked, settleAdopt({ ...w, checked: 70, checkAt: 70 }, { ...w, checkAt: 60 }).checked], [50, undefined, 70]);
}
await (async () => {
  const { tasks, sent, editor, hist } = setup();
  await tasks.loadHistory();
  const e = editor("笔记。\n;;;q1");
  tasks.send(e.view, e.doc.indexOf(";;;"), "q1", true);
  const talk = tasks.board.list()[0].talk;
  sent[0].ok("a1"); await tick(); await tick();
  eq("pin: kept on this device", [tasks.pin(talk, 0), await tasks.history.flush(), (JSON.parse(hist.text!) as { talks: KeptTalk[] }).talks[0].rounds[0].pin], ["on", undefined, true]);
})();

// The user's bottom line (12-26): what is yours is never changed behind your back. What AI touched is marked before anything goes in
{
  const flow = "flowchart TD\n  A[倒水] --> B[等 5 分钟]\n  B -->|够热| C[喝]\n  A --> C";
  const m = mergeFlow(flow, "flowchart LR\n  A[倒水] --> B[等 8 分钟]\n  B -->|不烫| C[喝]\n  C --> D[洗杯子]")!;
  eq("flowchart: every kind of change is told", [m.added, m.was, m.changed, m.goneLines, m.otherLines, m.rest], [["D"], ["等 5 分钟"], ["B"], ["倒水 → 喝"], ["等 5 分钟 → 喝"], true]);
  const same = mergeFlow(flow, flow)!, into = mergeFlow(flow, flow.replace("  A[倒水] --> B[等 5 分钟]", "  A[倒水] --> N[盖盖子]\n  N --> B[等 5 分钟]"))!;
  eq("flowchart: nothing changed → nothing told; a box put into a line is no lost line", [same.goneLines, same.otherLines, same.rest, sameFlow(same), into.goneLines, into.rest], [[], [], false, true, [], false]);
  const t = wholeTable(T1)!, turned = mergeTable(t, wholeTable("| 杯子 | 温度 |\n| --- | --- |\n| 乙 | 71.5 ℃ |\n| 甲 | 73.5 ℃ |")!);
  eq("table: a cell nobody asked to change is marked with what stood there, and so is another order", [turned.changed, turned.moved, turned.grid.flat().filter(c => c.state === "changed")], [1, true, [{ text: "73.5 ℃", state: "changed", was: "73.0 ℃" }]]);
}
await (async () => {
  // 95 ℃ was changed to 90 ℃ in the discussion, but it stands in a table of yours: AI's answer about the table leaves it alone
  const { tasks, sent, editor } = setup();
  const mine = "| 茶 | 水温 |\n| --- | --- |\n| 红茶 | 95 ℃ |", doc = "记录。\n" + mine + "\n结束。", e = editor(doc), from = doc.indexOf("|"), to = from + mine.length, talk = 80;
  tasks.talks.answered(talk, "note.md", 1000, "绿茶水温 95 ℃，做个表", mine);
  tasks.talks.taken(talk, 1000, mine);
  tasks.talks.answered(talk, "note.md", 1001, "不对，绿茶水温改成 90 ℃", "好。");
  e.view.dispatch({ effects: anchorTalk.of({ talk, from, to }) });
  const t = tasks.sendAt(e.view, to, "加一列茶叶", false, undefined, { from, to }) as { id: number };
  await tick();
  sent[0].ok("| 茶 | 水温 | 茶叶 |\n| --- | --- | --- |\n| 红茶 | 95 ℃ | 3 g |"); await tick(); await tick();
  const r = tasks.talks.get(talk)!.rounds[2];
  eq("your own table: a value in it is never called old, never written over", [r.marks?.some(m => m.was), tasks.talks.forNote(talk, t.id, r.answer).includes("95 ℃")], [false, true]);
  eq("your own table: nothing written while the answer waits", e.doc.includes("茶叶 |"), false);
  tasks.put(e.view, talk);
  eq("your own table: put in from the box, what changes is shown first", [e.doc.includes("茶叶 |"), changeOf(e.view.state)?.title], [false, "新加 1 列"]);
  leaveChange(e.view);
  eq("your own table: left → as it was", e.doc.includes(mine) && !e.doc.includes("茶叶 |"), true);
})();
