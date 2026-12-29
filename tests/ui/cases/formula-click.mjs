// 0.5.5 灯笺 ⑤ · a click on a number in a drawn formula, typed over there (MathJax with its safe mode, as in Obsidian).
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, finish } = await start("plugin", { width: 900, height: 700 });
const F = "$$v = \\frac{s_2 - s_1}{t}$$", doc = "# 速度\n\n" + F + "\n\n平均 $y=2x$ 和完";
const frame = () => page.evaluate(() => { const r = document.querySelector(".tl-formula-input")?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height].map(Math.round) : null; });
// where a sign of the drawing is: the nth element drawn from this character
const at = (ch, i = 0) => page.evaluate((ch, i) => { const code = ch.codePointAt(0), italic = ch >= "a" && ch <= "z" ? (ch === "h" ? 0x210e : 0x1d44e + code - 97) : code, l = [...document.querySelectorAll(".cm-content mjx-c")].filter(e => e.classList.contains("mjx-c" + italic.toString(16).toUpperCase())); const r = l[i]?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, ch, i);
const undo = async () => { await page.evaluate(() => document.querySelector(".cm-content").focus()); await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control"); await sleep(150); };
await L("mathjax"); await L("aiOn"); await L("drawTables", true); await L("set", doc); await sleep(300);
const two = await at("2"); ok("the formula is drawn", !!two);
await page.mouse.click(...two); await sleep(150);
const f1 = await frame();
ok("a click on the 2: a small frame right there", !!f1 && Math.abs(f1[0] + f1[2] / 2 - two[0]) < 5 && f1[2] < 20 && f1[3] < 30, [f1, two]);
const bar = await page.evaluate(() => [...document.querySelectorAll(".tl-selbar-btn")].map(e => e.textContent));
eq("the bar; no curve for this one's letters", bar[0] + bar.at(-1), EN ? "Edit source✦Lantern" : "改公式✦灯笼");
eq("the source stays shut", await L("openedCode"), false); await page.shot("1-click");
await page.keyboard.type("3"); await sleep(200);
eq("3 typed: only that character", await L("doc"), doc.replace("s_2", "s_3"));
const f2 = await frame(); ok("the frame stays on it", !!f2 && Math.abs(f2[0] - f1[0]) < 4 && Math.abs(f2[1] - f1[1]) < 4, [f1, f2]); await page.shot("2-typed");
await page.keyboard.type("4"); await sleep(150);
eq("two signs: the { } LaTeX needs", await L("doc"), doc.replace("s_2", "s_{34}")); await page.shot("3-two");
await page.keyboard.press("Enter"); await sleep(150);
eq("Enter: the frame goes", [await frame(), await L("doc")], [null, doc.replace("s_2", "s_{34}")]);
await undo(); eq("one Ctrl+Z: all of it back", await L("doc"), doc);
await page.mouse.click(...await at("2")); await sleep(100); await page.keyboard.type("9"); await sleep(80); await page.keyboard.press("Escape"); await sleep(120);
eq("Esc: as it was", [await L("doc"), await frame()], [doc, null]);
// inside a line of text
await page.mouse.click(...await at("2", 1)); await sleep(120); await page.keyboard.type("0.5"); await sleep(150); await page.keyboard.press("Enter"); await sleep(100);
eq("a formula inside a line", await L("doc"), doc.replace("y=2x", "y=0.5x"));
// not sure: Obsidian's own click
const minus = await page.evaluate(() => { const r = [...document.querySelectorAll(".cm-content mjx-mo")].map(e => e.getBoundingClientRect()); return r.map(b => [b.x + b.width / 2, b.y + b.height / 2]); });
eq("nothing opened so far", await L("openedCode"), false);
await page.mouse.click(...minus[1]); await sleep(120);
eq("a click on the minus sign: the source, as before", [await L("openedCode"), await frame()], [true, null]);
// the bar: the source with the cursor there; a curve that follows what you type in the drawing
await L("set", "$$T = 20 + 70e^{-0.04t}$$"); await L("change", 0, 0, "前\n\n"); await L("cur", 0); await sleep(250);
await page.mouse.click(...await at("7")); await sleep(150); await page.shot("4-bar");
await page.mouse.click(...await L("at", ".tl-selbar-btn", 1)); await sleep(250);
ok("画曲线 from the drawing", (await L("doc")).includes("xychart-beta"), await L("doc"));
await L("cur", 0); await sleep(150); await page.mouse.click(...await at("7")); await sleep(120); await page.keyboard.type("40"); await sleep(150);
ok("70 to 40 in the drawing: the curve too", (await L("doc")).includes("line [60,"), await L("doc")); await page.shot("5-curve");
await page.keyboard.press("Enter"); await sleep(80); await undo();
ok("one Ctrl+Z: formula and curve", (await L("doc")).includes("70e") && (await L("doc")).includes("line [90,"));
await L("cur", 0); await sleep(150); await page.mouse.click(...await at("7")); await sleep(150); await page.mouse.click(...await L("at", ".tl-selbar-btn", 0)); await sleep(150);
eq("改公式: the cursor where you clicked", (await L("doc")).slice(await L("cur"), (await L("cur")) + 3), "70e");
await finish();
