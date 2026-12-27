// Only the changed text goes into the note (real Claude Code, 12-26: a rewrite came back inside <content>…</content>,
// then with an English remark and "Shorter version: …"; both went into the note).
import { eq } from "./harness";
import { setup } from "./task-kit";
import { newTag, newTextIn, onlyNewRule, partialText, unwrapped } from "../src/context/only-text";
import { untagged } from "../src/services/task-runner";
import type { Task } from "../src/tasks/types";

const LINE = "粉 15 g，水 240 g，用时 2 分 30 秒", REAL = `<the note text is a brewing parameter line: coffee 15 g, water 240 g, time 2 min 30 s>\nShorter version: 粉 15 g，水 240 g，2'30"`;
const ask = { selected: LINE, request: "改得更简短" }, read = (raw: string, a = ask) => { const r = newTextIn(raw, a); return r.sure ? r.text.trim() : null; };

eq("the pair asked for: only what is inside", [read("<new>粉 15 g</new>"), read("Here is it:\n<new>粉 15 g</new>\nI made it shorter."), read("<new>\n<content>\n粉 15 g\n</content>\n</new>")], ["粉 15 g", "粉 15 g", "粉 15 g"]);
eq("two versions, a remark, a lead-in, a note at the end: not clear", [read("<new>A</new> or <new>B</new>"), read(REAL), read("以下是改写后的文字：\n粉 15 g"), read("粉 15 g\n\n说明：去掉了用时"), read("I made the line shorter by using the short forms. 粉 15 g")], [null, null, null, null, null]);
eq("no pair, nothing around it: taken as it came", [read("粉 15 g，水 240 g"), read("<content>粉 15 g</content>"), read("**粉** 15 g：水 240 g"), read("Coffee fifteen grams and water two hundred grams", { ...ask, request: "翻译成英文" }), read("$$\\frac{a}{b}\\text{ of the water in the cup}$$")],
  ["粉 15 g，水 240 g", "粉 15 g", "**粉** 15 g：水 240 g", "Coffee fifteen grams and water two hundred grams", "$$\\frac{a}{b}\\text{ of the water in the cup}$$"]);
const had = { selected: "<content>\n标题甲\n</content>", request: "改" };
eq("the selected text has the tag itself: one layer stays", [read("<new><content>\n标题乙\n</content></new>", had), read("<content>\n<content>\n标题乙\n</content>\n</content>", had), read("<content>\n标题乙\n</content>", had)], Array(3).fill("<content>\n标题乙\n</content>"));
eq("…and one that has <new> gets another name", [newTag("a <new>b</new>"), read("<new-text>a <new>c</new></new-text>", { selected: "a <new>b</new>", request: "改" })], ["new-text", "a <new>c</new>"]);

const free = { request: "写一段" };
eq("a pair around an answer goes, whatever its name", ["content", "text", "answer", "output", "result", "Response", "final_answer"].map(n => unwrapped(`<${n}>\n一段。\n</${n}>`, free).trim()), Array(7).fill("一段。"));
eq("…also with a remark after it, and around two parts", [unwrapped("<content>一段。</content>\n\n再一段。", free), unwrapped("<answer>甲</answer>\n<answer>乙</answer>", free)], ["一段。\n\n再一段。", "甲\n乙"]);
const keep = ["<details><summary>看</summary>一段</details>", "H<sub>2</sub>O 和 <u>重点</u>", "```xml\n<content>\nx\n</content>\n```", "用 `<content>` 包起来", "a < b 而 c > d", "<content>没有结尾"];
eq("real HTML, code, a lone tag and < > stay", keep.map(x => unwrapped(x, free)), keep);
eq("…and a tag the request asks for", unwrapped("<content>x</content>", { request: "写一个 <content> 的例子" }), "<content>x</content>");

const cited = untagged(`<content>\n一共 240 g。<src n="1">水 240 g</src>\n</content>`, free), after = untagged(`<new>水 240 g。</new><src n="1">水 240 g</src>`, ask);
eq("source tags in and after the pair are read, and stand where they did", [[cited.answer, cited.tags.map(t => [t.text, t.at])], [after.answer, after.tags.map(t => [t.text, t.at])]], [["一共 240 g。", [["水 240 g", 6]]], ["水 240 g。", [["水 240 g", 5]]]]);

const steps = (raw: string, a: typeof ask | typeof free, must: boolean) => [...raw].map((_c, i) => partialText(raw.slice(0, i + 1), a, must)).filter(x => /[<>]|new|content|Here/.test(x));
eq("while it is written: never a tag, not even begun, nor what stands before the text", [steps("Here:\n<new>粉 <content>15 g</content></new> done", ask, true).filter(x => !x.includes("<content>")), steps("<content>\n一段。\n</content>", free, false)], [[], []]);

const wait = () => new Promise<void>(r => setTimeout(r, 15));
const rewrite = async (...replies: string[]) => {
  const k = setup(), body = "前。\n\n" + LINE + "\n\n后。", from = body.indexOf(LINE), to = from + LINE.length, e = k.editor(body, to);
  const t = k.tasks.sendAt(e.view, to, "改得更简短", false, undefined, { from, to }) as Task;
  await wait();
  for (const r of replies) { k.sent[k.sent.length - 1].ok(r); await wait(); }
  e.moveTo(to); e.tab(); await wait();
  return { k, e, t, body };
};
await (async () => {
  const one = await rewrite("<new>粉 15 g，水 240 g</new>");
  eq("prompt: the pair, and the language of the selected text", [one.k.sent[0].prompt.includes(onlyNewRule(LINE)), one.k.sent[0].prompt.includes("in the language of the selected text")], [true, true]);
  eq("a rewrite: the new text alone is offered", [one.k.sent.length, one.t.versions, one.t.asked], [1, ["粉 15 g，水 240 g"], ""]);
  const two = await rewrite(REAL, "<new>粉 15 g，水 240 g，2'30\"</new>");
  eq("AI's own words around it: asked once more, for the text alone", [two.k.sent.length, two.k.sent[1].prompt.includes(REAL), two.t.versions], [2, true, ["粉 15 g，水 240 g，2'30\""]]);
  const no = await rewrite(REAL, REAL);
  eq("still not clear: AI's words are said, Tab writes nothing, no third request", [no.k.sent.length, no.t.versions, no.t.asked.includes("Shorter version"), no.e.doc], [2, [], true, no.body]);
  const wrapped = await rewrite("<content>粉 15 g，水 240 g</content>");
  eq("the wrapper of the real case: gone, one request", [wrapped.k.sent.length, wrapped.t.versions], [1, ["粉 15 g，水 240 g"]]);
  // the same in a new text and in a discussion
  for (const deep of [false, true]) {
    const k = setup(), e = k.editor("粉 15 g。\n\n", 8), t = k.tasks.sendAt(e.view, 8, "写一句", deep) as Task;
    await wait(); k.sent[0].ok("<content>\n粉是 15 g。<src n=\"1\">粉 15 g。</src>\n</content>"); await wait();
    eq((deep ? "discussion" : "insert") + ": the wrapper is gone from the answer, its source stays", [t.versions, k.tasks.talks.get(t.talk)?.rounds[0].answer, k.tasks.talks.get(t.talk)?.rounds[0].sources?.length], [["粉是 15 g。"], "粉是 15 g。", 1]);
  }
})();
