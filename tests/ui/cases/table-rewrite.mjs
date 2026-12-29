// A rewrite of a table among other words goes in as a whole (a table alone is looked at cell by cell: lantern cases): numbers of yours it changes are named first (user 12-26: 千万不能擅自
// 改内容). 先不写 has the focus, Esc writes nothing, 照样写进去 writes it.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, EN, finish } = await start("plugin", { width: 790, height: 560 });
await L("aiOn");
const T = "配方：\n\n| 方法 | 粉 | 用时 |\n|---|---|---|\n| 手冲 | 15 g | 2 分 30 秒 |\n| 法压壶 | 18 g | 4 分钟 |", doc = T + "\n\n后文。\n", N = T.replace("15 g", "18 g").replace("2 分 30 秒", "150 秒").replace("方法", "冲煮方法");
await L("set", doc); await sleep(100); await page.focus(".cm-content");
await L("cur", 0); await page.keyboard.down("Shift"); for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowDown"); await page.keyboard.press("End"); await page.keyboard.up("Shift"); await sleep(400);
await page.keyboard.type(";;"); await sleep(300);
await page.keyboard.type("表头写清楚一点"); await page.keyboard.press("Enter"); await sleep(400);
await L("ok", "表头写清楚一点", `<new>\n${N}\n</new>`); await sleep(500);
const was = await L("doc");
await page.focus(".cm-content"); await page.keyboard.press("Tab"); await sleep(400);
const m = await L("modal");
eq("Tab: the numbers first, nothing written", [m?.title, await L("doc") === was], [EN ? "The rewrite has other numbers than your text" : "改写里的数字和原文不一样", true]);
eq("…15 g is gone, one more 18 g; 150 秒 for 2 分 30 秒 is no change", await L("q", ".tl-numbers-n"), ["15 g", "18 g"]);
eq("…先不写 has the focus", await page.evaluate(() => document.activeElement.textContent), EN ? "Not now" : "先不写");
await page.shot("1-numbers");
await page.keyboard.press("Escape"); await sleep(300);
eq("Esc: nothing", [await L("modal"), await L("doc") === was], [null, true]);
await page.keyboard.press("Tab"); await sleep(400);
await page.evaluate(() => document.querySelectorAll(".modal-button-container button")[0].click()); await sleep(400);
const now = await L("doc");
eq("照样写进去: written, the text after it stays", [now.includes("冲煮方法"), now.includes("150 秒"), now.includes("后文。")], [true, true, true]);
// a new number: said too
await L("set", doc); await sleep(100); await page.focus(".cm-content");
await L("cur", 0); await page.keyboard.down("Shift"); for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowDown"); await page.keyboard.press("End"); await page.keyboard.up("Shift"); await sleep(400);
await page.keyboard.type(";;"); await sleep(300); await page.keyboard.type("再简短一点"); await page.keyboard.press("Enter"); await sleep(400);
await L("ok", "再简短一点", `<new>\n${T.replace("15 g", "17 g")}\n</new>`); await sleep(500);
await page.focus(".cm-content"); await page.keyboard.press("Tab"); await sleep(400);
const rows = await page.evaluate(() => [...document.querySelectorAll(".tl-numbers-row")].map(r => [...r.querySelectorAll(".tl-numbers-n")].map(n => n.textContent)));
eq("15 g is gone, 17 g is new: both are said", [rows, (await L("q", ".tl-numbers-row .tl-stale-q"))[1]], [[["15 g"], ["17 g"]], EN ? "In the rewrite, not in your text" : "原文没有，改写里多出来"]);
await page.shot("2-unsure");
await page.keyboard.press("Escape"); await sleep(300);

// not clear which part is the new text: the tip wraps, stays in sight, and says first what to do
const LINE = "粉 15 g，水 240 g，用时 2 分 30 秒。", SAID = `<the note text is a brewing parameter line: coffee 15 g, water 240 g, time 2 min 30 s>\nShorter version: 粉 15 g，水 240 g，2'30". ` + "I kept every number and made the words around them shorter. ".repeat(4);
await L("set", LINE + "\n\n后文。\n"); await sleep(100); await page.focus(".cm-content");
await L("cur", 0); await page.keyboard.down("Shift"); await page.keyboard.press("End"); await page.keyboard.up("Shift"); await sleep(400);
await page.keyboard.type(";;"); await sleep(300); await page.keyboard.type("改得更简短"); await page.keyboard.press("Enter"); await sleep(400);
await L("ok", "改得更简短", SAID); await sleep(400);
await page.evaluate(a => { const l = window.lab; return l.okLast(a); }, SAID); await sleep(500);
await page.focus(".cm-content"); await L("cur", LINE.length); await sleep(400);
const tip = await page.evaluate(() => { const e = document.querySelector(".tl-ans-line"), r = e.getBoundingClientRect(), s = document.querySelector(".cm-scroller"); return { text: e.textContent, left: r.left, right: r.right, h: r.height, wide: e.scrollWidth - e.clientWidth, side: s.scrollWidth - s.clientWidth, win: innerWidth }; });
eq("the tip: inside the window, in lines, no sideways scroll", [tip.right <= tip.win && tip.left >= 0, tip.right - tip.left <= 702, tip.h > 30, tip.wide <= 1, tip.side <= 1], [true, true, true, true, true]);
const todo = tip.text.indexOf(EN ? "say again how to change it" : "再说一次要怎么改"), said = tip.text.indexOf("<the note text");
eq("…what to do first, then AI's words, cut short", [todo > 0 && todo < said, tip.text.endsWith("…"), tip.text.length < 420, (await L("doc")).startsWith(LINE)], [true, true, true, true]);
await page.shot("3-unclear");

// Letters of an input method that miss the open box go into the note: beside the text it is about, never over it (user 12-27)
const cdp = await page.createCDPSession(), ime = async t => { await cdp.send("Input.imeSetComposition", { text: t, selectionStart: t.length, selectionEnd: t.length }); await sleep(20); await cdp.send("Input.insertText", { text: t }); await sleep(60); };
const HEAD = "## 早上\n", noon = HEAD + LINE + "。\n\n后文。\n";
await L("set", noon); await sleep(100); await page.focus(".cm-content");
await L("cur", HEAD.length - 1); await page.keyboard.down("Shift"); for (let i = 0; i <= LINE.length; i++) await page.keyboard.press("ArrowRight"); await page.keyboard.up("Shift"); await sleep(400);
await page.keyboard.type(";;"); await sleep(300);
await page.evaluate(() => document.querySelector(".cm-content").focus()); await ime("·"); await ime("·");
eq("two letters that missed the box: the text it is about is all there", (await L("doc")).includes(HEAD + LINE), true);
await finish();
