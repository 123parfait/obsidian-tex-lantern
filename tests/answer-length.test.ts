// 0.5.0: a ";;" answer has a length limit (tokens cost money, and a quick answer is meant to be short). An answer
// that still gets too long is not thrown away and not put in half: its whole pieces are kept, and it says so.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { piecesOf, wholePieces } from "../src/tasks/pieces";
import { askPrompt } from "../src/services/ask";
import { aiHintText } from "../src/i18n/ai-errors";
import { setLang } from "../src/i18n";
import type { Suggestion } from "../src/core";

const warned = (e: { ghost?: Suggestion | null }) => e.ghost?.taskUi?.warns?.join() ?? "";

// What is kept of an answer that is not whole
const long = "## 推导\n\n第一步：\n\n$$\na = b\n$$\n\n第二步：先写到这";
eq("stopped at the limit: the unfinished last piece goes", wholePieces(long, Infinity, true), "## 推导\n\n第一步：\n\n$$\na = b\n$$");
eq("stopped inside a formula: the half formula goes", wholePieces("第一段。\n\n$$\na = b +", Infinity, true), "第一段。");
eq("stopped inside the only formula: nothing can be kept", wholePieces("$$\na = b +", Infinity, true), "");
eq("stopped inside the only code block: nothing can be kept", wholePieces("```python\nprint(1)", Infinity, true), "");
eq("stopped in the only paragraph: it stays (words can end anywhere)", wholePieces("这是一段话，写到一半", Infinity, true), "这是一段话，写到一半");
eq("too many characters: whole pieces from the start that fit", wholePieces("一一一一\n\n二二二二\n\n三三三三", 11), "一一一一\n\n二二二二");
eq("too many characters, first piece alone too long: nothing", wholePieces("一一一一一一\n\n二", 3), "");
eq("a whole answer within the limit is untouched", wholePieces("a\n\nb", 100), "a\n\nb");
eq("pieces still put together are the answer", piecesOf(long).join(""), long);

setLang("zh");
eq("the quick prompt names a length", /about 150 words/.test(askPrompt("三阶矩阵", "", false, [])), true);

{
  const { editor, sent, tasks } = setup();
  // a quick answer the service cut at the limit
  const e = editor(";;列出十条注意事项");
  tasks.send(e.view, 0, "列出十条注意事项");
  eq("limit: a quick request asks for a short answer, in tokens", sent[0].how.maxTokens, 1200);
  sent[0].how.onCut?.();
  sent[0].ok("- 第一条\n- 第二条\n\n- 第三条写到一"); await tick();
  eq("cut answer: the whole pieces are offered, and it says the rest is missing", [e.ghost?.id, e.ghost?.insert, /太长，后面的没写完/.test(warned(e)), tasks.board.list()[0].state], ["task", "- 第一条\n- 第二条", true, "ready"]);
  eq("cut answer: it says how to get the rest (0.5.1: go on in the same discussion)", /点灯笼写「继续」就接着写/.test(warned(e)), true);
  eq("cut answer: Tab takes what is there", [e.tab(), e.doc], [true, "- 第一条\n- 第二条"]);

  // an answer much longer than a quick one may be (a program without a token limit)
  const f = editor(";;写个介绍");
  tasks.send(f.view, 0, "写个介绍");
  const para = "总".repeat(1500);
  sent[1].ok(`${para}\n\n${para}\n\n${para}`); await tick();
  eq("too long: the pieces that fit are kept", [f.ghost?.insert.length, /太长/.test(warned(f))], [3002, true]);
  // a change asked on it: the new version is whole, so the note about the missing rest goes
  f.type(";;短一点"); f.tab();
  sent[2].ok("短的总结。"); await tick();
  eq("a later whole version does not say it is cut", [f.ghost?.insert, /太长/.test(warned(f))], ["短的总结。", false]);
  f.key("prev");
  eq("the cut version still says so", /太长/.test(warned(f)), true);

  // nothing whole to keep → the task fails with words, and can be tried again
  const g = editor(";;画个流程图");
  tasks.send(g.view, 0, "画个流程图");
  sent[3].how.onCut?.();
  sent[3].ok("```mermaid\ngraph TD\nA --> B"); await tick();
  eq("cut inside a code block: nothing is put in, it says why", [g.ghost?.id, /太长/.test(g.ghost?.hint ?? ""), g.doc], ["task-error", true, ";;画个流程图"]);
  eq("the words for it", [aiHintText("TOO_LONG").includes("TOO_LONG"), /分几次/.test(aiHintText("TOO_LONG"))], [false, true]);

  // text that takes the place of your own is never put in half
  const text = "今天天气很好，适合出门。";
  const h = editor(text);
  h.select(0, text.length);
  h.press(";"); h.press(";");
  h.type("翻译成英文"); h.tab();
  const last = sent[sent.length - 1];
  last.how.onCut?.();
  last.ok("The weather is nice today,\n\nsuitable for"); await tick();
  eq("selected text: a cut answer never replaces it", [h.ghost?.id, h.doc.startsWith(text)], ["task-error", true]);

  // a cut answer keeps its whole parts only, and says the rest is missing
  const p = editor(";;三步说明");
  tasks.send(p.view, 0, "三步说明");
  const n = sent.length - 1;
  sent[n].how.onCut?.();
  sent[n].ok("第一步。\n\n第二步。\n\n第三步写到"); await tick();
  eq("cut answer: whole parts only, said so", [p.ghost?.insert, /太长/.test(warned(p))], ["第一步。\n\n第二步。", true]);
}

// Cut answers and code blocks (user review, 0.5.0)
{
  eq("cut: half of a ```` block with ``` inside is not kept", wholePieces("````md\n```js\nx", Infinity, true), "");
  eq("cut: a code block that closes right where it broke off is kept", wholePieces("说明\n\n```js\nlet a = 1\n```", Infinity, true), "说明\n\n```js\nlet a = 1\n```");
  eq("cut: a paragraph that broke off is dropped", wholePieces("说明\n\n第二段写到一半", Infinity, true), "说明");
  eq("cut: a whole ```` block is kept, the half one after it dropped", wholePieces("````md\n```js\nx\n```\n````\n\n```py\nprint", Infinity, true), "````md\n```js\nx\n```\n````");
  eq("pieces: a ```` block with ``` and an empty line inside stays one piece", piecesOf("````md\n```js\nlet a = 1\n```\n\nmore\n````\n\n结尾").length, 2);
}

// 0.5.1: a request about text that is already there (translate, polish, summarize what is above), and one that goes
// on with a discussion ("the English version"), get an answer as long as what they are about: not cut like a new one
await (async () => {
  const { editor, sent, tasks } = setup();
  const body = "原文。".repeat(1200); // 3600 characters
  const e = editor(body + "\n\n;;把上面这段翻译成英文");
  tasks.send(e.view, e.doc.indexOf(";;"), "把上面这段翻译成英文");
  const answer = ("Sentence. ".repeat(60) + "\n\n").repeat(12).trim(); // about 7000 characters
  // (4000 for the answer, and room for the tags that say where its sentences come from: those are taken out)
  eq("about the text above: the wide limit, like changing selected text", [sent[0].how.maxTokens, sent[0].prompt.includes("return that whole part, however long")], [6400, true]);
  sent[0].ok(answer); await tick();
  eq("about the text above: a long translation comes back whole", [e.ghost?.insert.length === answer.length, /太长/.test(e.ghost?.hint ?? "")], [true, false]);
  e.tab();
  e.type("\n;;再口语化一点"); e.tab(); await tick(); await tick();
  eq("going on with a discussion: the wide limit too, and the whole text is asked back", [sent[1].how.maxTokens, sent[1].prompt.includes("return the whole of it, however long")], [6400, true]);
  sent[1].ok(answer); await tick();
  eq("going on with a discussion: not cut", e.ghost?.insert.length === answer.length, true);
  const n = editor(";;三阶单位矩阵", undefined, "b.md");
  tasks.send(n.view, 0, "三阶单位矩阵");
  eq("a new short request keeps the short limit", sent[2].how.maxTokens, 1200);
})();
