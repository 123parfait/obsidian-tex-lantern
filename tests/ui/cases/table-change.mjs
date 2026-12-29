// 0.5.5 灯笺 · tables: cells picked in the drawn table → ✦ → AI's change shown in green in its place → Enter / Esc.
// variants: zh en dark phone
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, PHONE, finish } = await start("plugin", phone => (phone ? { width: 390, height: 700, isMobile: true, hasTouch: true } : { width: 900, height: 560 }));
const press = async (k, ms = 120) => { await page.keyboard.press(k); await sleep(ms); };
const table = "| 杯子 | 开始 | 10 分钟后 |\n| --- | --- | --- |\n| 纸杯 | 90 ℃ | 68 ℃ |\n| 玻璃杯 | 90 ℃ | 73 ℃ |\n| 保温杯 | 90 ℃ | 86 ℃ |";
const doc = "# 冷却实验\n\n" + table + "\n\n下一段。";
const answer = "| 杯子 | 开始 | 10 分钟后 | 每分钟降温 |\n| --- | --- | --- | --- |\n| 纸杯 | 90 ℃ | 68 ℃ | 2.2 ℃/分钟 |\n| 玻璃杯 | 90 ℃ | 71 ℃ | 1.7 ℃/分钟 |\n| 保温杯 | 90 ℃ | 86 ℃ | 0.4 ℃/分钟 |\n<calc>(90 ℃ - 68 ℃)/10 分钟 = 2.2 ℃/分钟</calc><calc>(90 ℃ - 73 ℃)/10 分钟 = 1.7 ℃/分钟</calc><calc>(90 ℃ - 86 ℃)/10 分钟 = 0.4 ℃/分钟</calc>";
const from = doc.indexOf("|"), to = from + table.length;
const text = sel => page.evaluate(s => document.querySelector(s)?.textContent ?? null, sel);
const count = sel => page.evaluate(s => document.querySelectorAll(s).length, sel);
await L("aiOn"); await L("drawTables", true); await L("set", doc); await sleep(120);
eq("the drawn table is there (stand-in)", await count(".cm-table-widget td"), 9);

if (!PHONE) {
  const [a, b] = [await L("at", ".cm-table-widget td", 0), await L("at", ".cm-table-widget td", 2)];
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 8 }); await page.mouse.up(); await sleep(150);
  eq("cells dragged over: the bar with a chart and ✦", await page.evaluate(() => [...document.querySelectorAll(".tl-selbar-btn")].map(x => x.textContent)), EN ? ["Chart", "✦Lantern"] : ["画图", "✦灯笼"]);
  await page.shot("1-bar");
  await page.mouse.click(...await L("at", ".tl-selbar-btn", 1)); await sleep(150);
  await page.keyboard.type("加一列每分钟降温"); await sleep(80);
  eq("the request under the table", await page.evaluate(() => document.querySelector(".tl-askbox-input")?.value), "加一列每分钟降温");
  await page.shot("2-request");
  await press("Enter", 200);
  const sent = (await L("sentAll")).at(-1) ?? "";
  ok("sent: the whole table, and which cells were picked", sent.includes(table) && sent.includes("The user picked only the cells in row 1 below the header"));
} else { await L("rewrite", from, to, "加一列每分钟降温"); await sleep(100); }
await L("ok", "加一列每分钟降温", answer); await sleep(200);
await L("cur", to + 1); await sleep(250);
eq("ready: one table drawn, AI's; nothing written", [await count(".tl-tr"), await count(".cm-table-widget"), await L("doc")], [1, 0, doc]);
eq("new cells green", await count(".tl-tr .is-new"), 4);
eq("your 73: kept when not picked, else shown old and new", await page.evaluate(() => document.querySelectorAll(".tl-tr tr")[2].cells[2].textContent), PHONE ? "73 ℃ 71 ℃" : "73 ℃");
const under = (await text(".tl-tr .tl-ans-line") ?? "").replace(/\s+/g, "");
ok("under it the keys and what cannot be seen; a number found nowhere only when it goes in", under.includes("71") === PHONE && (PHONE || under === (EN ? "TabuseitEscleaveitAIalsotouched1cellyoudidnotpick:keptasyours" : "Tab用Esc不要没选中的1格AI也动了，已保持原样")), under);
await page.shot("3-review");
await press("Escape", 150);
eq("Esc: your table back, nothing written", [await count(".tl-tr"), await count(".cm-table-widget"), await L("doc")], [0, 1, doc]);
await L("cur", 0); await L("cur", to + 1); await sleep(100); await press("Tab", 250);
const now = await L("doc");
ok("Tab: written once", now.includes("| 纸杯 | 90 ℃ | 68 ℃ | 2.2 ℃/分钟 |") && now.includes(PHONE ? "| 71 ℃ | 1.7 ℃/分钟 |" : "| 73 ℃ | 1.7 ℃/分钟 |"), now);
await page.shot("4-taken");
await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control"); await sleep(150);
eq("one Ctrl+Z: as it was", await L("doc"), doc);
await finish();
