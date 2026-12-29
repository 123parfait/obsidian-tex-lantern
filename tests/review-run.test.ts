// 「复核」 from the click to what is kept (services/review.ts), with the stand-in AI: nothing is asked before the click,
// one request goes with the whole notes, it can be stopped, what comes back is kept with the round, and the answer and
// the note stay as they are until you choose otherwise.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import type { FoundPart } from "../src/context/find-parts";
import { forNote } from "../src/discuss/to-note";
import { reviewFor } from "../src/services/review";

const HERE = "# 咖啡\n\n## 想法\n\n想比较手冲和法压壶。粉 15 g。\n\n", THERE = "## 二月\n\n手冲两次，萃取率 18.0%、19.0%。\n\n## 三月\n\n手冲**三次**，萃取率 19.8%、20.1%、20.4%。\n\n豆子放了 9 天。\n";
const part: FoundPart = { key: "记录/手冲记录.md#三月", path: "记录/手冲记录.md", name: "手冲记录", heading: "三月", text: "手冲**三次**，萃取率 19.8%、20.1%、20.4%。\n\n豆子放了 9 天。", snippet: "", terms: [] };
const SAID = `手冲最高 20.9%。<src n="2">手冲三次，萃取率 19.8%、20.1%、20.4%。</src> 豆子放了 9 天。<src n="2">豆子放了 9 天。</src> 你用 15 g 粉。<src n="1">想比较手冲和法压壶。粉 15 g</src>`;
const ANSWER = "手冲最高 20.9%。豆子放了 9 天。你用 15 g 粉。";
const lines = (l: object[]) => l.map(x => JSON.stringify(x)).join("\n");
const REPLY = lines([
  { k: 1, words: "萃取率 19.8%、20.1%、20.4%", doc: 1, page: 0, why: "最高是 20.4%", verdict: "contradicted", fix: "手冲最高 20.4%。" },
  { k: 2, words: "豆子放了 9 天", doc: 1, page: 0, why: "", verdict: "supported", fix: "" },
  { k: 3, words: "粉 15 g", doc: 2, page: 0, why: "", verdict: "supported", fix: "" },
]);

const start = async () => {
  const k = setup();
  k.notes.set("记录/手冲记录.md", THERE); k.notes.set("咖啡.md", HERE);
  const e = k.editor(HERE, undefined, "咖啡.md"), t = k.tasks.sendAt(e.view, HERE.length, "手冲怎么样", true, undefined, undefined, { found: [part] });
  if (typeof t === "string") throw new Error(t);
  const wait = async () => { for (let i = 0; i < 8; i++) await tick(); };
  k.sent[0].ok(SAID); await wait(); await wait();
  const round = () => k.tasks.talks.get(t.talk)!.rounds[0], rv = reviewFor(k.tasks), id = round().id!;
  return { ...k, e, t, wait, round, rv, id, now: () => rv.of(t.talk, id) };
};

await (async () => {
  const x = await start();
  eq("before the click: one request, the answer as it came, nothing looked at", [x.sent.length, x.round().answer, x.now()], [1, ANSWER, {}]);
  const p = await x.rv.plan(x.t.talk, x.id);
  eq("what it would take: the notes the answer was written from, each once, and no request for saying so", [p?.read.map(r => r.name), p?.statements, p?.more, (p?.tokens ?? 0) > 300, p?.model, x.sent.length], [["手冲记录", "咖啡"], 3, 0, true, "sonnet", 1]);
  let told = 0;
  x.rv.watch(() => { told++; return true; });
  const run = x.rv.start(x.t.talk, x.id);
  await x.wait();
  const ask = x.sent[1];
  eq("the click: one request, at work, and it says what it does", [x.sent.length, x.now().run, told > 0], [2, "正在复核笔记…… 已读取 2 篇笔记，正在核对 3 条陈述。", true]);
  eq("…with the whole notes, the statements, the question; asked of the everyday model, beside your writing", [ask.prompt.includes('MATERIAL 1: "手冲记录" (a note)'), ask.prompt.includes("手冲两次，萃取率 18.0%、19.0%"), ask.prompt.includes('MATERIAL 2: "咖啡" (a note)'), ask.prompt.includes("1. 手冲最高 20.9%。\n2. 豆子放了 9 天。\n3. 你用 15 g 粉。"), ask.prompt.includes("THE QUESTION THAT WAS ASKED: 手冲怎么样"), ask.how.kind, ask.how.model, ask.how.parallel], [true, true, true, true, true, "manual", "sonnet", true]);
  void x.rv.start(x.t.talk, x.id); await x.wait();
  eq("a second click while it runs asks nothing more", x.sent.length, 2);
  ask.ok(REPLY); await run; await x.wait();
  const r = x.now().review!;
  eq("what came back is kept with the round", [x.now().run, r === x.round().review, r.model, r.items.map(i => [ANSWER.slice(i.from, i.to), i.is]), r.read.map(d => d.name)], [undefined, true, "sonnet", [["手冲最高 20.9%。", "no"], ["豆子放了 9 天。", "yes"], ["你用 15 g 粉。", "yes"]], ["手冲记录", "咖啡"]]);
  eq("the passage is the note's own sentence, with its marks, under its heading", [r.items[0].src?.quote, r.items[0].src?.heading, r.items[0].src?.path, r.items[2].src?.quote], ["手冲**三次**，萃取率 19.8%、20.1%、20.4%。", "三月", "记录/手冲记录.md", "粉 15 g。"]);
  eq("the answer and the note are as they were", [x.round().answer, x.e.doc.includes("20.9%"), forNote(ANSWER, x.round())], [ANSWER, false, "手冲最高 20.9%〔待查〕。豆子放了 9 天。你用 15 g 粉。"]);
  await x.rv.settle(x.t.talk, x.id, r.items[0].from, "fix");
  eq("使用修改建议: kept as your choice, the answer still as AI wrote it", [x.now().review?.items[0].did, x.round().answer, forNote(ANSWER, x.round())], ["fix", ANSWER, "手冲最高 20.4%。豆子放了 9 天。你用 15 g 粉。"]);
  x.tasks.put(x.e.view, x.t.talk); await x.wait();
  eq("…and that is what goes into the note", [x.e.doc.includes("手冲最高 20.4%。豆子放了 9 天。"), x.e.doc.includes("20.9")], [true, false]);
  await x.rv.settle(x.t.talk, x.id, r.items[0].from);
  eq("taken back afterwards: what stands in the note stays", [x.now().review?.items[0].did, x.e.doc.includes("手冲最高 20.4%。")], [undefined, true]);
  // only what you selected
  const one = x.rv.start(x.t.talk, x.id, new Set([1])); await x.wait();
  eq("复核选中: only that statement is asked", [x.sent.length, x.sent[2].prompt.includes("1. 豆子放了 9 天。"), x.sent[2].prompt.includes("手冲最高")], [3, true, false]);
  x.sent[2].ok(lines([{ k: 1, words: "", doc: 0, page: 0, why: "没写", verdict: "not enough", fix: "" }])); await one; await x.wait();
  eq("…and takes the place of what was said of it; the others stay", x.now().review?.items.map(i => i.is), ["no", "open", "yes"]);
})();

await (async () => {
  const x = await start();
  const run = x.rv.start(x.t.talk, x.id); await x.wait();
  x.rv.stop(x.t.talk, x.id); await run; await x.wait();
  eq("取消: the request is stopped, nothing is kept, nothing is said to have failed", [x.sent[1].stopped, x.now()], [1, {}]);
  const again = x.rv.start(x.t.talk, x.id); await x.wait();
  x.sent[2].ok("我看完了，都对。"); await again; await x.wait();
  eq("a reply that cannot be read: said, nothing kept", [x.now().review, x.now().error], [undefined, "AI 的回复读不出来，什么都没有改。可以再点一次"]);
  const failed = x.rv.start(x.t.talk, x.id); await x.wait();
  x.sent[3].no(new Error("timeout")); await failed; await x.wait();
  eq("a request that fails: said in words", [x.now().review, typeof x.now().error, x.now().run], [undefined, "string", undefined]);
  x.may.ask = false;
  await x.rv.start(x.t.talk, x.id); await x.wait();
  eq("AI is off: nothing is sent", x.sent.length, 4);
})();

await (async () => {
  const x = await start();
  x.s.aiOffPaths = ["记录"];
  const p = await x.rv.plan(x.t.talk, x.id);
  eq("a note where AI is off now is not read, and named so", [p?.read.map(r => r.name), p?.skipped], [["咖啡"], ["手冲记录"]]);
  x.s.aiOffPaths = [];
  x.rv.setModel("haiku");
  const run = x.rv.start(x.t.talk, x.id); await x.wait();
  eq("another model chosen for it: this request asks that one, the discussion's stays", [x.sent[1].how.model, x.s.aiModel, x.s.aiReviewModel], ["haiku", "sonnet", { claude: "haiku" }]);
  x.sent[1].ok(REPLY); await run; await x.wait();
  eq("the result names the model that looked", x.now().review?.model, "haiku");
  x.rv.setModel("sonnet");
  eq("back to the everyday one: nothing is remembered", x.s.aiReviewModel, {});
  // the answer is asked again: what was said of the old one says nothing of the new one
  const r = x.round();
  x.tasks.talks.get(x.t.talk)!.rounds[0] = { ...r, answer: r.answer + "还有一句。" };
  eq("another answer: the look is of no use any more", [x.now().review, forNote(x.round().answer, x.round()).includes("20.4")], [undefined, false]);
})();
