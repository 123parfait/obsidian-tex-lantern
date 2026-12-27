// An answer that shows stays where it is when you go elsewhere, and no line moves (user 12-27: 「点到下一行就没了」).
// And a long selection with ";;": the text is never lost, whatever the browser does with the second sign.
// variants: zh en
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, finish } = await start("plugin", { width: 900, height: 760 });
await L("aiOn");
const doc = "冲煮小结\n\n\n第二天换一种豆子。\n尾巴。", at = 5;
const state = () => page.evaluate(() => { const vis = e => !!e.getClientRects().length, line = [...document.querySelectorAll(".cm-line")].find(x => x.textContent.includes("尾巴"));
  return { answers: [...document.querySelectorAll(".tl-ans, .tl-rv-new")].filter(vis).map(e => e.textContent.replace(/\s+/g, " ").trim()), keys: [...document.querySelectorAll(".tl-ans-keys")].map(e => getComputedStyle(e).visibility === "visible"), tail: Math.round(line.getBoundingClientRect().top), words: [...document.querySelectorAll(".tl-lamp-word")].length }; });
const ask = async (q, answer) => { await L("set", doc); await sleep(100); await page.focus(".cm-content"); await L("cur", at); await page.keyboard.type(";;"); await sleep(200); await page.keyboard.type(q); await sleep(80); await page.keyboard.press("Enter"); await sleep(300); await L("ok", q, answer); await sleep(500); };
const line = async t => { const b = await page.evaluate(t => { const r = [...document.querySelectorAll(".cm-line")].find(x => x.textContent.includes(t)).getBoundingClientRect(); return [r.left + 30, r.top + r.height / 2]; }, t); await page.mouse.click(...b); await sleep(150); };

const words = "这个月试了手冲和法压，手冲更清爽，法压更厚，粉水比都是一样的，下次想把水温再提高一点看看，也许会更甜。";
await ask("写成一句", words);
const shown = await state();
eq("it shows, with its keys", [shown.answers, shown.keys], [[words], [true]]);
await line("第二天");
eq("a click elsewhere: it stays, only its keys go, nothing moves", await state(), { ...shown, keys: [false] });
await page.shot("1-elsewhere");
await page.keyboard.type("先"); await sleep(100);
eq("writing there: the same, and Tab is not for it", [(await state()).answers, (await L("doc")).includes(words)], [[words], false]);
await page.click(".tl-ans"); await sleep(150);
eq("a click on it: back, with its keys", [await L("cur"), (await state()).keys], [at, [true]]);
await page.keyboard.press("ArrowDown"); await sleep(100);
eq("↓: past it, to the next line", [await L("cur"), (await state()).keys], [at + 1, [false]]);
await page.keyboard.press("ArrowUp"); await sleep(100);
eq("↑: back to it", [await L("cur"), (await state()).keys], [at, [true]]);
await page.keyboard.press("Tab"); await sleep(200);
eq("Tab takes it", (await L("doc")).split("\n")[1], words);

await ask("列成表", "| 时段 | 粉 |\n|---|---|\n| 早上 | 多 |"); await sleep(300);
const table = await state(), same = await page.evaluate(() => { window.__t = document.querySelector(".tl-ans-under > .tl-ans"); return !!window.__t; });
await line("第二天");
eq("a table: the same, and it is not drawn again", [await state(), same && await page.evaluate(() => window.__t === document.querySelector(".tl-ans-under > .tl-ans"))], [{ ...table, keys: [false] }, true]);
await page.click(".tl-ans-under > .tl-ans"); await sleep(150); await page.keyboard.press("Escape"); await sleep(150);
eq("Esc puts it away", (await state()).answers, []);
await line("第二天"); eq("…and it stays away", (await state()).answers, []);

await L("set", doc); await sleep(100); await L("rewrite", 0, 4, "更短"); await sleep(200); await L("ok", "更短", "小结"); await sleep(200); await L("cur", 4); await sleep(300);
const change = await state(); await line("第二天");
eq("a rewrite stays too", await state(), { ...change, keys: [false] });
await page.shot("2-rewrite-elsewhere");

const all = async () => { await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control"); };
// 60 lines selected: the second sign never lands in the hint, the box opens; Enter after one sign takes nothing away
const long = Array.from({ length: 60 }, (_, i) => `第 ${i + 1} 天跑步，感觉不错。`).join("\n");
await L("set", long); await sleep(100); await page.focus(".cm-content");
for (const wait of [40, 120, 200]) {
  await all(); await sleep(100); await page.keyboard.type(";"); await sleep(wait); await page.keyboard.type(";"); await sleep(200);
  eq(`all selected, ;; (${wait} ms): the box opens, the text is there`, [await page.evaluate(() => !!document.querySelector(".tl-askbox")), await L("doc") === long], [true, true]);
  await page.keyboard.press("Escape"); await sleep(80); await page.keyboard.press("Escape"); await sleep(80);
}
await page.focus(".cm-content"); await all(); await page.keyboard.type(";"); await sleep(100); await page.keyboard.press("Enter"); await sleep(100);
ok("one sign, then Enter: the text is there", await L("doc") === long);
await all(); await page.keyboard.type(";"); await sleep(60); await page.keyboard.type("a"); await sleep(100);
eq("one sign, then another key: as in any editor", await L("doc"), ";a");
await finish();
