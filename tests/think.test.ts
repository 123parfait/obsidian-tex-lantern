// 思考 (0.5.3): ";;" is always quick, ";;;" goes by 自动 unless you chose. What 自动 calls small, on this computer.
import { autoThink, thinkOf } from "../src/tasks/think";
import type { Task } from "../src/tasks/types";
import { eq } from "./harness";
import { setup, tick } from "./task-kit";

const say = (list: string[], want: "low" | "high", why: string) => eq(why, list.filter(q => autoThink(q) !== want), []);
say(["翻译成英文", "译成中文", "把这段翻成日文", "换成英文", "用英文说", "润色一下", "改错字", "语法有没有错", "缩短一点", "再短一点", "再正式一点", "精简这一段", "改成列表", "改成一句话", "写成表格", "更口语一些",
  "translate to English", "in Chinese", "polish this", "fix the typos", "make it shorter", "as a table", "more formal", "Rephrase this sentence."], "low", "wording only: quick");
say(["什么是萃取率", "萃取率是什么意思", "萃取率是什么", "TDS 的全称", "萃取率用英文怎么说", "「闷蒸」怎么写", "萃取率的英文是什么？", "what is TDS", "What does bloom mean?", "define extraction yield", "how do you say 萃取率"], "low", "one word: quick");
say(["手冲和法压的萃取率差在哪", "为什么手冲更高", "证明这个极限存在", "推导这个公式", "平均萃取率是多少", "算一下这三次的平均", "比较两种方法", "帮我分析这组数据", "这个结论对不对", "是不是水温太高", "给我一个方案", "总结这篇",
  "解释一下上面的公式", "再详细一点", "怎么提高萃取率", "why is it higher", "compare the two", "how does blooming work", "what is the difference between them", "is this right? check it", "summarize"], "high", "to work out, judge or look up: deep");
say(["这个数是什么意思", "上面那个是什么", "它的定义", "这一步是什么", "手冲和法压是什么", "what is this", "what does it mean", "what is A and B"], "high", "“this” points into the note: not a word to look up, deep");
say(["翻译并解释为什么", "翻译成英文，再比较两个版本", "换成矩阵推导", "translate it and explain why"], "high", "a small thing with a big one: deep");
say(["", "嗯", "萃取", "说说看", "手冲", "继续", "换个思路", "改一下", "go on", "x", "第一段\n第二段"], "high", "not clear: deep");
eq("a long one is never small", autoThink("把下面这一段翻译成英文，注意保留所有的专有名词，不要改动数字，也不要增加任何内容，语气要像论文一样"), "high");
eq("other notes, files or pictures go along: read with care", autoThink("翻译成英文", true), "high");

const t = (x: Partial<Task>): Task => ({ mode: "deep", asking: "翻译成英文", paths: ["a.md"], ...x }) as Task;
eq(";;: nothing chosen, nothing said, whatever stands in it", [thinkOf(t({ mode: "quick" })), thinkOf(t({ mode: "quick", think: "high" }))], [undefined, undefined]);
eq(";;;: what was chosen, and what it came to", [thinkOf(t({})), thinkOf(t({ think: "auto", asking: "为什么" })), thinkOf(t({ think: "high" })), thinkOf(t({ think: "low", asking: "为什么" }))],
  [{ chosen: "auto", used: "low" }, { chosen: "auto", used: "high" }, { chosen: "high", used: "high" }, { chosen: "low", used: "low" }]);
eq("自动 with a picture, a file, a passage of another note: deep; this note alone does not count", [thinkOf(t({}), true)?.used, thinkOf(t({ sent: [{ kind: "file", path: "", name: "x.txt", text: "x" }] }))?.used, thinkOf(t({ sent: [{ kind: "note", path: "b.md", name: "b", text: "x" }] }))?.used, thinkOf(t({ sent: [{ kind: "note", path: "a.md", name: "a", text: "x" }] }))?.used],
  ["high", "high", "high", "low"]);

// The whole way: what is really asked, with which model, and what the discussion keeps of it
const wait = async () => { for (let i = 0; i < 6; i++) await tick(); };
await (async () => {
  const k = setup(), e = k.editor("今天试了手冲。\n\n", undefined, "a.md"), how = (i: number) => [k.sent[i]?.how.effort, k.sent[i]?.how.model];
  k.tasks.host.settings().aiModel = "small"; k.tasks.host.settings().aiModelDeep = "big";
  const ask = async (deep: boolean, q: string, think?: "auto" | "low" | "high") => { const x = k.tasks.sendAt(e.view, e.view.state.doc.length, q, deep, undefined, undefined, think ? { think } : {}); await wait(); if (typeof x === "string") throw new Error(x); return x; };
  const a = await ask(false, "为什么手冲更高", "high");
  eq(";; with an old 深入 on it: quick all the same, with the quick model", how(0), ["low", undefined]);
  eq("…its prompt: writes what it can, a question back is the last way", [/Most of it can be written: write that/.test(k.sent[0].prompt), /at most one, small/.test(k.sent[0].prompt)], [true, false]);
  k.sent[0].ok("因为水流。"); await wait();
  eq("…nothing about 思考 is kept", k.tasks.talks.get(a.talk)?.rounds[0].think, undefined);
  k.tasks.followUp(e.view, a.talk, "为什么水流有影响"); await wait();
  eq("said in its box: a talk now, thought through", [how(1), k.tasks.board.get(a.id)?.mode], [["high", "big"], "deep"]);
  k.sent[1].ok("新水一直在换。"); await wait();
  eq("…and kept: 自动, deep; the same discussion with both rounds", [k.tasks.talks.get(a.talk)?.rounds.map(r => r.think), k.tasks.talks.get(a.talk)?.deep], [[undefined, { chosen: "auto", used: "high" }], true]);
  k.tasks.followUp(e.view, a.talk, "再短一点"); await wait();
  eq("a small thing said there: 自动 takes the quick one, and the quick model", how(2), ["low", undefined]);
  k.sent[2].ok("水在换。"); await wait();
  const b = await ask(true, "为什么法压更低", "low");
  eq(";;; with 快 chosen: quick, though it is a hard one", how(3), ["low", undefined]);
  eq("…its prompt: may ask back, and says when a diagram is right", [/Otherwise never ask questions back/.test(k.sent[3].prompt), /at most one, small/.test(k.sent[3].prompt)], [true, true]);
  k.sent[3].ok("浸泡。"); await wait();
  k.tasks.followUp(e.view, b.talk, "为什么浸泡更低"); await wait();
  eq("…what you chose stays for this discussion", [how(4), k.tasks.follow.thinkIn(b.talk)], [["low", undefined], "low"]);
  k.sent[4].ok("水不换。"); await wait();
  k.tasks.follow.hows.set(b.talk, { think: "high" }); k.tasks.followUp(e.view, b.talk, "再短一点"); await wait();
  eq("…until you choose another", how(5), ["high", "big"]);
  k.sent[5].ok("不换水。"); await wait();
})();
// A ";;" that asked back: the reply still gets the text written, quickly
await (async () => {
  const k = setup(), e = k.editor("a\n\n", undefined, "a.md"), x = k.tasks.sendAt(e.view, 3, "写一封信", false);
  if (typeof x === "string") throw new Error(x);
  await wait(); k.sent[0].ok("<ask>写给谁？</ask>"); await wait();
  k.tasks.followUp(e.view, x.talk, "写给老师"); await wait();
  eq("a reply to what AI asked about a ;; request: still ;;", [k.tasks.board.get(x.id)?.mode, k.sent[1]?.how.effort], ["quick", "low"]);
})();
