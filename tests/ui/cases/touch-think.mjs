// 思考 on a phone (0.5.3): under ··· and only for ";;;"; ";;" has nothing about it.
// variants: zh en
import { start } from "../kit.mjs";
import { touchScreen } from "../touch.mjs";
const kit = await start("plugin", { width: 390, height: 780, isMobile: true, hasTouch: true });
const { page, L, sleep, eq, EN, finish } = kit, S = await touchScreen(kit, { w: 390, h: 780, keys: 320 });
await L("aiOn"); await L("set", "冲煮小结\n\n这个月试了两种方法。\n\n"); await sleep(100);
await page.focus(".cm-content"); await L("cur", await L("len")); await page.keyboard.type(";;"); await sleep(250); await page.keyboard.type("翻译成英文"); await sleep(100);
const menu = async () => { await S.tap(".tl-comp-more"); await sleep(150); const rows = await page.evaluate(() => [...document.querySelectorAll(".menu .menu-item")].map(e => e.textContent)); return rows; };
const close = async () => { await page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))); await page.keyboard.press("Escape"); await sleep(100); };
const T3 = EN ? ["✓ Thinking · Auto", "Thinking · Quick", "Thinking · Deep"] : ["✓ 思考 · 自动", "思考 · 快", "思考 · 深入"];
const quick = await menu(); eq(";; : ··· has nothing about 思考", quick.filter(x => /思考|Thinking/.test(x)), []);
await page.shot("1-quick-more"); await page.evaluate(() => document.querySelector(".menu .menu-item")?.isConnected); await close();
await S.tap(".tl-comp-mode:last-child"); await sleep(150);
const deep = await menu(); eq(";;; : three choices, 自动 ticked", deep.slice(0, 3).map((x, i) => x.startsWith(T3[i])), [true, true, true]);
await page.shot("2-ask-more");
await finish();
