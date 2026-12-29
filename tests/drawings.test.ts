// 0.5.5 灯笺 ⑫: drawings in an answer: how they are asked for, found, looked at, and kept. (The SVG itself: tests/ui.)
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { drawingName, eachDrawing, fenceSvg, hasSvg, hideSvg, linkNear, onlyDrawing, splitSvg, versionName } from "../src/core/drawing";
import { drawingHint, wantsSvg } from "../src/context/drawings";
import { buildNew } from "../src/context/request";
import { rewritePrompt } from "../src/context/prompts";
import { checkDrawings, mermaidDraws } from "../src/services/drawings";

const svg = "<svg viewBox=\"0 0 9 9\"><rect/></svg>", block = "```svg\n" + svg + "\n```";
eq("asked for as a sketch", ["画一个保温杯的剖面图，标出每一层", "帮我画一个茶壶", "保温杯的结构图", "draw a teapot", "a cross-section of a thermos cup"].map(wantsSvg), [true, true, true, true, true]);
eq("…and not: these are drawn in other ways, or are words", ["画一个流程图", "画一张对比表格", "画出 y=x^2 的曲线", "画思维导图", "做一个进度图", "组织结构图", "draw a flowchart", "总结上面", "这幅画风格如何", "写一段话"].map(wantsSvg), Array(10).fill(false));
const day = new Date(2027, 2, 1);
eq("a plan: a gantt with whole days, and today", [/gantt/.test(drawingHint("读书计划的时间线", day)), /Today is 2027-03-01/.test(drawingHint("画一个进度图", day)), /mindmap/.test(drawingHint("整理成思维导图", day)), drawingHint("写一段话", day)], [true, true, true, ""]);
{
  const note = { length: 0, sliceString: () => "" }, ask = (request: string, math = false) => buildNew(note, { request, deep: false, math, at: 0, to: 0, where: "text", rules: [], style: "" }).prompt;
  const p = ask("画一个茶壶");
  eq("said right before the request, never inside a formula or for other requests", [p.indexOf("```svg block and") > 0, p.trimEnd().endsWith("Request: 画一个茶壶"), ask("画一个茶壶", true).includes("```svg"), ask("写一段话").includes("```svg")], [true, true, false, false]);
}
eq("a whole gantt changed by AI: asked for whole", [rewritePrompt({ request: "晚一周", text: "```mermaid\ngantt\n  a :a, 2027-03-01, 2027-03-08\n```", deep: false, math: false }, "text", []).includes("of the same kind"), rewritePrompt({ request: "短一点", text: "一句话", deep: false, math: false }, "text", []).includes("of the same kind")], [true, false]);

eq("found", [hasSvg("a\n" + block + "\nb"), hasSvg("```js\nsvg\n```"), onlyDrawing(block)?.kind, onlyDrawing("字\n" + block), onlyDrawing("```mermaid\ngantt\n```")?.code, onlyDrawing(block + "\n字\n" + block)], [true, false, "svg", null, "gantt", null]);
eq("sent bare, or as xml: the block it should be", [fenceSvg(svg), fenceSvg("看：\n```xml\n" + svg + "\n```\n完"), fenceSvg("```html\n<p>x</p>\n```")], [block, "看：\n" + block + "\n完", "```html\n<p>x</p>\n```"]);
eq("while it is written: no code", [hideSvg("好的\n```svg\n<svg", "（正在画…）"), hideSvg("<svg vi", "…"), hideSvg("只有字", "…")], ["好的\n（正在画…）", "…", "只有字"]);
eq("words and drawings in order", splitSvg("前\n\n" + block + "\n\n后"), [{ md: "前" }, { svg }, { md: "后" }]);
const named = (title: string) => svg.replace("><rect", `><title>${title}</title><rect`);
eq("the file's name: what the drawing says it is, in one request", [drawingName(named("保温杯剖面图"), "把刚才说的画出来", "a.md", "示意图"), drawingName(named("Tea: a/b &amp; c."), "x", "a.md", "drawing")], ["保温杯剖面图", "Tea a b c"]);
eq("…else what was asked, else the note", [drawingName(svg, "画一个保温杯的剖面图，标出每一层", "a.md", "示意图"), drawingName(svg, "帮我画", "咖啡/手冲记录.md", "示意图"), drawingName(svg, "draw a tea/pot: [side]", "a.md", "drawing"), drawingName(svg.replace("<rect/>", "<g><title>杯盖</title></g>"), "帮我画", "", "示意图")], ["保温杯的剖面图", "手冲记录 示意图", "tea pot side", "示意图"]);
await (async () => {
  eq("each one replaced", await eachDrawing("a\n" + block + "\nb\n" + block, ["svg"], async () => "X"), "a\nX\nb\nX");
  const bad = "```mermaid\nflowchart LR\n  a --\n```", good = "```mermaid\nflowchart LR\n  a --> b\n```", draws = async (c: string) => c.includes("-->");
  const said = (p: Promise<string>) => p.catch((e: Error) => "! " + e.message);
  eq("Mermaid that cannot be drawn is no answer", [await said(checkDrawings(good, true, draws)), await said(checkDrawings(bad, true, draws)), await said(checkDrawings(bad, false, draws)), await said(checkDrawings("一句话", true, draws))], [good, "! DRAWING", "! DRAWING", "一句话"]);
  const long = await said(checkDrawings("第一段。\n\n" + bad + "\n\n第二段。", false, draws));
  eq("a long answer keeps its words, and says one is missing", [long.includes("第一段。"), long.includes("第二段。"), long.includes("```"), long.includes("画不出来")], [true, true, false, true]);
  const w = globalThis as unknown as { window?: Record<string, unknown> }, had = w.window; w.window = {};
  const drawer = { parse: (c: string) => { if (c === "bad") throw new Error("line 1"); return c; } };
  eq("Obsidian's drawer is asked; when it cannot be, yes", [await mermaidDraws("ok", async () => drawer), await mermaidDraws("bad", async () => drawer), await mermaidDraws("bad", async () => undefined), await mermaidDraws("bad", async () => { throw new Error("x"); }), await mermaidDraws("bad", async () => ({ parse: () => { throw new Error("another way to call it"); } }))], [true, false, true, true, true]);
  w.window = had;

  // through the tasks: broken = failed (Tab asks again, nothing to take); whole = seen first, then kept as a picture
  const { tasks, sent, editor } = setup(), saves: string[] = [];
  tasks.host.drawings = { check: (a, whole) => (a.includes("broken") ? Promise.reject(new Error("DRAWING")) : Promise.resolve(whole ? a : a)), save: async (t, note, q) => { saves.push(note + "|" + q); return t.replace(block, "![[壶.svg]]"); } };
  const e = editor(";;画一个茶壶");
  tasks.send(e.view, 0, "画一个茶壶");
  eq("more room for a drawing", (sent[0].how.maxTokens ?? 0) >= 8000, true);
  sent[0].ok("broken"); await tick(); await tick();
  eq("cannot be drawn: said so, Tab asks again", [e.ghost?.id, /画不出来/.test(e.ghost?.hint ?? ""), e.tab(), sent.length, e.doc], ["task-error", true, true, 2, ";;画一个茶壶"]);
  sent[1].ok(block); await tick(); await tick();
  eq("ready: the drawing itself, never its code", [e.ghost?.id, e.ghost?.thing?.title, typeof e.ghost?.thing?.save], ["task", "新的示意图", "function"]);
  const talk = tasks.board.list()[0].talk;
  eq("put in from its box: the picture is written first", [tasks.put(e.view, talk), e.doc], [true, ";;画一个茶壶"]);
  await tick(); await tick();
  eq("then its link is in the note", [e.doc, saves], ["![[壶.svg]]", ["a.md|画一个茶壶"]]);
})();

// the next version of a drawing, and its link in the note
{
  eq("the next version: the same name, numbered on", ["图/保温杯剖面图.svg", "图/保温杯剖面图-v2.svg", "图/实验装置 2.svg"].map(versionName), ["保温杯剖面图", "保温杯剖面图", "实验装置 2"]);
  const doc = "![[a b.svg|300]] 和 ![x](a%20b.svg) 和 ![](<a b.svg>) 和 | ![[a b.svg\\|80]] | ![[a b.svgx]] [[a b.svg]]", near = (pos: number) => { const r = linkNear(doc, "a b.svg", pos); return r && [doc.slice(r.from, r.to), r.wiki]; };
  eq("its link, however written: only the target", [near(0), near(22), near(45), near(62), linkNear(doc, "c.svg", 0)], [["a b.svg", true], ["a%20b.svg", false], ["<a b.svg>", false], ["a b.svg", true], null]);
}
