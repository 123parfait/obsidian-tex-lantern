// An answer ready in a note you do not see: the light at the bottom right turns green for a moment, a click goes there.
// variants: zh en
import { start } from "../kit.mjs";
const { sleep, eq, EN, open, finish } = await start("tab", () => ({ width: 1000, height: 560 }));
const { page, L } = await open();
const light = () => page.$eval(".tl-light", e => ({ on: e.classList.contains("is-answer"), text: e.textContent.trim(), say: e.getAttribute("aria-label") }));
const doc = "第一段。\n\n第二段。\n\n第三段。";
await L("set", doc); await sleep(100);
await L("ask", 4, "甲问题", true); await L("ask", 10, "乙问题", true); await L("ask", doc.length, "丙问题", true); await sleep(50);
await L("ok", "甲问题", "甲的回答。"); await sleep(800);
eq("the note is on screen: only its lantern says so", [(await light()).on, (await L("lamps")).map(l => l.kind)], [false, ["fresh", "think", "think"]]);
await L("away"); await L("ok", "乙问题", "乙的回答。"); await sleep(300);
eq("not at once: AI may ask again by itself", (await light()).on, false);
await sleep(500);
const lit = await light();
eq("in another note: the light is green, no words on it", [lit.on, lit.text], [true, "TeX"]);
eq("pointing at it: which note, which question", lit.say, EN ? "An answer is ready in “高等数学笔记”: 乙问题 (click to go there)" : "「高等数学笔记」里的回答好了：乙问题（点一下过去看）");
eq("nothing pops up", [(await L("notices")).length, await L("modal")], [0, null]);
await page.shot("1-lit");
await page.click(".tl-light"); await sleep(400);
const there = await light();
eq("a click goes there and opens that answer; the light is as before, hints not paused", [await L("open"), there.on, there.text], [[(await L("talks"))[1]], false, "TeX"]);
eq("read, not used: its lantern stays lit", (await L("lamps")).map(l => l.kind), ["fresh", "kept", "think"]);
await L("away"); await L("ok", "丙问题", "丙的回答。"); await page.mouse.move(300, 200); await sleep(1000);
eq("the next one lights it again", (await light()).on, true);
await sleep(8000);
eq("left alone: out by itself, and the answer still waits as new", [(await light()).on, (await L("lamps")).map(l => l.kind)], [false, ["fresh", "kept", "fresh"]]);
await finish();
