// A click on the lantern of a ";;" answer that shows opens the discussion it is (user 12-27, before: 「展开聊」).
// Nothing is sent by that; what is said there is asked like ";;;"; it stays one discussion, kept whole.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, finish } = await start("plugin", { width: 900, height: 760 });
await L("aiOn");
const doc = "冲煮小结\n\n这个月试了两种方法。\n\n", lamp = async () => { await page.mouse.click(...(await L("dots")).at(-1).xy); await sleep(400); };
const ask = async q => { await L("set", doc); await sleep(100); await page.focus(".cm-content"); await L("cur", await L("len")); await page.keyboard.type(";;"); await sleep(200); await page.keyboard.type(q); await sleep(80); await page.keyboard.press("Enter"); await sleep(400); };
const ghosts = () => page.evaluate(() => [...document.querySelectorAll(".tl-ans")].filter(e => e.getClientRects().length).map(e => e.textContent.trim()));
const count = async () => (await L("sentAll")).length;

await ask("写成一句");
eq("still being written: only its lantern", [await ghosts(), await L("q", ".tl-ans-line"), (await L("dots")).length], [[], [], 1]);
await L("ok", "写成一句", "这个月试了手冲和法压。"); await sleep(400);
eq("written: the words behind the cursor, the keys behind them", [await ghosts(), (await L("q", ".tl-ans-line")).map(x => x.replace(/\s/g, ""))], [["这个月试了手冲和法压。"], [EN ? "TabuseitEscleaveit" : "Tab用Esc不要"]]);
await page.shot("1-answer");
const n = await count();
await lamp();
eq("its box is open", await L("open"), 1);
eq("…nothing sent, nothing written, the gray text gone", [await count(), await L("doc"), await ghosts()], [n, doc, []]);
eq("…the answer is there as its first round", (await L("q", ".tl-talk-a")).map(x => x.trim()), ["这个月试了手冲和法压。"]);
await page.shot("2-open");
await page.keyboard.press("Escape"); await sleep(100); await page.keyboard.press("Escape"); await sleep(300);
if ((await L("open")) > 0) { await page.keyboard.press("Escape"); await sleep(300); }
await L("cur", await L("len")); await sleep(200);
const before = (await L("hist")).length;
eq("folded again without a word: still one discussion, nothing sent", [await L("open"), await count(), before], [0, n, 1]);

await ask("写成两句"); await L("ok", "写成两句", "试了手冲。也试了法压。"); await sleep(400);
await lamp();
const m = await count();
await page.click(".tl-talk.is-open textarea"); await sleep(100);
await page.keyboard.type("为什么要分两句"); await page.keyboard.press("Enter"); await sleep(500);
eq("the next sentence: sent once, thought through, with the answer it is about", [await count() - m, (await L("hows")).at(-1), (await L("sentAll")).at(-1).includes("试了手冲。也试了法压。")], [1, "high", true]);
await L("ok", "为什么要分两句", "两件事分开说更清楚。"); await sleep(500);
const talks = await page.evaluate(() => document.querySelectorAll(".tl-talk.is-open").length);
eq("…one box, both rounds in it", [talks, (await L("hist")).filter(h => h.req === "写成两句").map(h => h.rounds)], [1, [2]]);
ok("…the first answer is still there to put in", (await page.evaluate(() => document.querySelector(".tl-talk.is-open").textContent)).includes("写成两句"));
await page.shot("3-asked");
eq("the note is as it was", await L("doc"), doc);

// A ";;;" is a talk already, and a request about selected text has it too
await L("set", doc); await sleep(100); await page.focus(".cm-content"); await L("cur", await L("len"));
await L("rewrite", 6, 16, "更短"); await sleep(200); await L("ok", "更短", "试了两种方法。"); await sleep(200); await L("cur", 16); await sleep(300);
eq("changed text: its changes show", (await L("q", ".tl-rv-old")).length > 0, true);
await page.shot("4-rewrite");
await lamp(); eq("…there as well", await L("open"), 1);
await finish();
