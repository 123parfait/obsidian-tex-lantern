// Two menus, each for its own (user 12-27): the lantern at the start of the line = writing and asking; the light at the
// bottom right = finding and settings. By keys alone: arrows, Enter, Esc. This note's discussions are in both, counted.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, EN, shot, finish } = await start("plugin", { width: 900, height: 640, scale: 1.5 });
const press = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await sleep(80); } };
const items = sel => page.evaluate(s => [...document.querySelectorAll(s)].map(e => [...e.querySelectorAll("span")].map(x => x.textContent.trim()).filter(Boolean).join(" ") || e.textContent), sel);
const lit = sel => page.evaluate(s => document.querySelector(s)?.textContent ?? null, sel);
const light = () => page.evaluate(() => { const e = document.querySelector(".tl-light"); return { text: e.textContent.trim(), say: e.getAttribute("aria-label"), off: e.classList.contains("is-off"), drawn: !!e.querySelector("svg") }; });
const panel = () => page.evaluate(() => !!document.querySelector(".tl-panel"));
const doc = "# 咖啡记录\n\n水温 92 ℃。\n\n磨得细一点。\n\n";
const end = s => doc.indexOf(s) + s.length;

await L("set", doc); await sleep(100);
await L("ask", end("92 ℃。"), "水温高一点会怎样", true); await L("ask", end("细一点。"), "细一点会更苦吗", true);
await L("cur", 0); await L("cur", doc.length); await sleep(700);

// 1. the lantern's menu
await page.mouse.click(...(await L("at", ".tl-lantern-icon"))); await sleep(200);
eq("lantern menu: ask (with what you type), six things to insert, this note's discussions (counted)", await items(".tl-lmenu-item"),
  EN ? ["Ask the lantern ;;", "Heading", "To-do list", "Table", "Formula", "Quote", "Note link", "This note's discussions 2"] : ["问灯笼 ;;", "标题", "待办清单", "表格", "数学公式", "引用", "笔记链接", "本篇的讨论 2"]);
await shot("1-lantern-menu");
await press("ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown");
eq("↓ to the last one", (await lit(".tl-lmenu-item.is-active")).includes(EN ? "discussions" : "讨论"), true);
await press("Enter"); await sleep(200);
eq("Enter: the panel with this note's discussions is up", [await panel(), await L("doc") === doc], [true, true]);
await press("Escape"); await sleep(150);
eq("Esc: gone, the keys are in the note", [await panel(), (await L("focusIn")).includes("cm-content")], [false, true]);

// 2. the light's menu
eq("the light: the lantern and TeX, its name only", await light(), { text: "TeX", say: "TeX Lantern", off: false, drawn: true });
await page.evaluate(() => { const ws = window.lab.workspace(); ws.activeEditor = { editor: { cm: window.lab.view() }, getMode: () => "source" }; });
await page.click(".tl-light"); await sleep(150);
eq("a click opens its menu, nothing is paused", [await items(".menu-item"), (await light()).off], [EN ? ["This note's discussions 2", "Search discussions", "Lantern marks All", "Quota", "Pause TeX Lantern", "Settings"] : ["本篇的讨论 2", "搜索讨论", "灯痕 全部", "额度", "暂停 TeX Lantern", "设置"], false]);
await shot("2-light-menu");
await press("Enter"); await sleep(250);
eq("Enter on the first: the panel", await panel(), true);
await page.click(".tl-light"); await sleep(150); await press("Enter"); await sleep(250);
eq("asked for again: still up (the menu opens it, it does not switch it)", await panel(), true);
await page.keyboard.press("Escape"); await sleep(150);
await page.click(".tl-light"); await sleep(150); await press("ArrowDown", "Enter"); await sleep(250);
eq("搜索讨论", await page.evaluate(() => !!document.querySelector(".modal .tl-find, .modal input")), true);
eq("…with a way back at its top left", await lit(".modal .tl-back"), EN ? "Back" : "返回");
await page.click(".modal .tl-back"); await sleep(250);
eq("返回: the window is closed, the menu it came from is open", [await page.evaluate(() => document.querySelectorAll(".modal").length), (await items(".menu-item")).length], [0, 6]);
await press("Escape"); await sleep(100);
await page.click(".tl-light"); await sleep(150); await press("ArrowDown", "ArrowDown", "Enter"); await sleep(100);
eq("灯痕: three choices, the current one ticked", await page.evaluate(() => [...document.querySelectorAll(".menu-item")].map(e => e.classList.contains("mod-checked"))), [true, false, false]);
await press("ArrowDown", "ArrowDown", "Enter"); await sleep(200);
eq("不显示: no small lantern in the text, the note as it was", [(await L("q", ".cm-content .tl-lamp-at")).length, await L("doc") === doc], [0, true]);
await page.click(".tl-light"); await sleep(150);
eq("the menu says what is chosen now", (await items(".menu-item"))[2], EN ? "Lantern marks None" : "灯痕 不显示");
await press("ArrowDown", "ArrowDown", "Enter"); await sleep(100); await press("ArrowUp", "Enter"); await sleep(200);
eq("back to those still open", (await L("q", ".cm-content .tl-lamp-at")).length, 2);
await page.click(".tl-light"); await sleep(150); await press("ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "Enter");
eq("paused: said by its colour and its name", await light(), { text: "TeX", say: EN ? "TeX Lantern (paused)" : "TeX Lantern（已暂停）", off: true, drawn: true });
await page.click(".tl-light"); await sleep(150);
eq("…and the menu offers to go on", (await items(".menu-item"))[4], EN ? "Resume TeX Lantern" : "继续 TeX Lantern");
await press("ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "Enter");
eq("on again", (await light()).off, false);
await page.evaluate(() => { window.lab.workspace().activeEditor = null; });
await page.click(".tl-light"); await sleep(150);
eq("no note open: this note's discussions cannot be chosen", await page.evaluate(() => [...document.querySelectorAll(".menu-item")].map(e => e.classList.contains("is-disabled"))), [true, false, false, false, false, false]);
await press("Escape");
await finish();
