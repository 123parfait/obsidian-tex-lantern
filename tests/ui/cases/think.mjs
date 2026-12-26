// 思考 (0.5.3): ";;" writes for you and is always quick, so there is nothing about thinking in its row; ";;;" thinks
// with you: 自动 (what it starts with), 快, 深入. What is chosen is for ";;;" only, also after going back and forth.
// variants: zh en
import { start } from "../kit.mjs";
const { page, L, sleep, eq, EN, finish } = await start("plugin", { width: 900, height: 700 });
await L("aiOn");
const open = async sign => { await L("set", "冲煮小结\n\n这个月试了两种方法。\n\n"); await sleep(100); await page.focus(".cm-content"); await L("cur", await L("len")); await page.keyboard.type(sign); await sleep(250); };
const row = () => page.evaluate(() => [...document.querySelectorAll(".tl-askbox-c")].filter(e => e.getClientRects().length).map(e => e.className.replace(/tl-askbox-c tl-askbox-| is-\w+/g, "")));
const word = () => page.evaluate(() => { const e = document.querySelector(".tl-askbox-think"); return e?.getClientRects().length ? e.textContent : null; });
const [AUTO, QUICK, DEEP] = EN ? ["Thinking · Auto ⌄", "Thinking · Quick ⌄", "Thinking · Deep ⌄"] : ["思考 · 自动 ⌄", "思考 · 快 ⌄", "思考 · 深入 ⌄"];

await open(";;");
eq(";; : no 思考 in its row", await row(), ["kind", "ref", "sent", "go", "x"]);
await page.shot("1-quick");
await page.keyboard.press("Tab"); await sleep(60);
const passed = []; for (let i = 0; i < 6; i++) { passed.push(await page.evaluate(() => document.activeElement.className.match(/tl-askbox-(\w+)(?: |$)/g)?.join(""))); await page.keyboard.press("ArrowRight"); await sleep(30); }
eq("…and the arrows never stop on it", passed.some(x => /think/.test(x ?? "")), false);
await page.keyboard.press("Escape"); await sleep(60); await page.keyboard.type(";"); await sleep(150);
eq("one more ; : a question, with 思考 on 自动", [await word(), await row()], [AUTO, ["kind", "ref", "think", "sent", "go", "x"]]);
await page.shot("2-ask");
await page.mouse.click(...(await L("at", ".tl-askbox-think"))); await sleep(80);
await page.evaluate(() => document.querySelectorAll(".menu .menu-item")[2].dispatchEvent(new MouseEvent("click", { bubbles: true }))); await sleep(60);
eq("深入 chosen", await word(), DEEP);
const kind = async i => { await page.evaluate(i => document.querySelectorAll(".tl-askbox-k")[i].click(), i); await sleep(100); };
await kind(0); eq("back to 插入: gone", await word(), null);
await page.keyboard.type("把上面写成一句"); await sleep(80); await page.keyboard.press("Enter"); await sleep(500);
eq("…sent as ;; : quick, whatever was chosen before", (await L("hows")).at(-1), "low");
await L("ok", "把上面写成一句", "这个月试了手冲和法压。"); await sleep(300);

const ask = async (q, by) => { await open(";;;"); if (by) { await page.keyboard.press("Tab"); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); for (let i = 0; i < by; i++) await page.keyboard.press("ArrowDown"); await sleep(60); await page.keyboard.press("Escape"); } const w = await word(); await page.keyboard.type(q); await sleep(80); await page.keyboard.press("Enter"); await sleep(500); const how = (await L("hows")).at(-1); await L("ok", q, "好。"); await sleep(250); return [w, how]; };
eq("自动: a hard question is thought through", await ask("为什么两次不一样"), [AUTO, "high"]);
eq("自动: a small one is quick", await ask("翻译成英文"), [AUTO, "low"]);
eq("↓ on it: 快, sent so", await ask("为什么第三次更高", 1), [QUICK, "low"]);
eq("↓↓: 深入, sent so", await ask("翻译成日文", 2), [DEEP, "high"]);
await finish();
