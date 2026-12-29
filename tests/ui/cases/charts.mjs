// 0.5.5 灯笺 · a formula with its curve, a table with its chart (drawn by Pele, as in Obsidian 1.15): made with one click,
// then they follow.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, finish } = await start("plugin", { width: 900, height: 900 });
const press = async (k, ms = 80) => { await page.keyboard.press(k); await sleep(ms); };
const ctrl = async k => { await page.keyboard.down("Control"); await page.keyboard.press(k); await page.keyboard.up("Control"); await sleep(120); };
const bar = () => page.evaluate(() => [...document.querySelectorAll(".tl-selbar-btn")].map(e => e.textContent));
const data = async () => (/(?:line|bar) \[([^\]]*)\]/.exec(await L("doc"))?.[1] ?? "").split(", ").map(Number);
const btn = async i => { await page.mouse.click(...await L("at", ".tl-selbar-btn", i)); await sleep(200); };
const drawn = () => page.evaluate(() => ({ n: document.querySelectorAll("svg.pele-xychart").length, broken: document.querySelectorAll(".broken").length }));
await L("aiOn"); await L("drawTables", true);

// ③ the curve
const F = "# 冷却\n\n$$\nT = 20 + 70e^{-0.04t}\n$$\n\n下一段。", num = F.indexOf("0.04") + 4;
await L("set", F); await L("cur", num); await sleep(80);
eq("not while the cursor only passes", await bar(), []);
await sleep(300);
eq("resting in the formula: the bar", await bar(), EN ? ["Draw curve", "✦Lantern"] : ["画曲线", "✦灯笼"]);
await press("ArrowLeft"); await press("ArrowUp");
eq("the arrows stay the cursor's", await page.evaluate(() => document.activeElement?.className.includes("cm-content")), true);
// a click beside the drawn formula: Obsidian selects what is between the $$, without their line breaks; a part of it is yours
await L("cur", F.length); await L("select", F.indexOf("T ="), F.indexOf("\n$$\n\n")); await sleep(350);
eq("the whole formula selected: the bar too", await bar(), EN ? ["Draw curve", "✦Lantern"] : ["画曲线", "✦灯笼"]);
await L("cur", F.length); await L("select", F.indexOf("T ="), num); await sleep(350);
eq("a part of it: no curve", (await bar()).some(t => /曲线|curve/.test(t)), false);
await L("cur", F.length); await sleep(50);
await L("cur", num); await sleep(350); await page.shot("1-bar");
await btn(0);
const d1 = await L("doc");
ok("the curve under the formula, plain Mermaid", d1.startsWith(F.slice(0, F.indexOf("$$\n\n") + 2) + "\n\n```mermaid\n") && d1.includes('x-axis "t" 0 --> 60') && d1.endsWith("]\n```\n\n下一段。"), d1);
eq("drawn", await drawn(), { n: 1, broken: 0 });
eq("starts at 90", (await data())[0], 90);
await page.shot("2-curve");
await L("cur", num); await press("Backspace");
const half = await data();
await page.keyboard.type("8"); await sleep(120);
ok("0.04 to 0.08: the curve falls faster at once", (await data()).at(-1) < 21 && (await L("doc")).includes("-0.08t"), await data());
eq("half written in between: it waited", half.at(-1), 26.35);
await page.shot("3-follows");
await ctrl("z"); if (!(await L("doc")).includes("-0.04t")) await ctrl("z");
eq("Ctrl+Z: formula and curve together", [(await L("doc")).includes("-0.04t"), (await data()).at(-1)], [true, 26.35]);
await ctrl("z"); eq("and the curve itself: one step", await L("doc"), F);
// the lantern key goes in, Enter draws
await L("cur", num); await page.keyboard.down("Alt"); await page.keyboard.press("Slash"); await page.keyboard.up("Alt"); await sleep(120);
eq("the lantern key: into the bar", await page.evaluate(() => document.activeElement?.textContent), EN ? "Draw curve" : "画曲线");
await press("Enter", 200); eq("Enter draws", (await drawn()).n, 1);
await L("cur", num); await sleep(50); await page.keyboard.down("Alt"); await page.keyboard.press("Slash"); await page.keyboard.up("Alt"); await sleep(120); await press("Enter", 200);
eq("again: no second curve", (await drawn()).n, 1);
// a range typed in the code
const at = (await L("doc")).indexOf("--> 60") + 6;
await L("change", at - 1, at, ""); await L("change", at - 2, at - 1, ""); await L("change", at - 2, at - 2, "3"); await L("change", at - 1, at - 1, "0"); await sleep(120);
ok("another range in its code: worked out again", Math.abs((await data()).at(-1) - (20 + 70 * Math.exp(-1.2))) < 0.02, await data());
// letters without a number; text formulas
await L("set", "$$\nT = T_0 + 70e^{-kt}\n$$\n\n价格 $x$ 和 $a=5$ 完"); await L("cur", 10); await sleep(350); await btn(0);
ok("letters without a number: said, nothing written", !(await L("doc")).includes("mermaid"));
await L("cur", (await L("doc")).indexOf("$x$") + 1); await sleep(350); eq("no bar over a small $x$", await bar(), []);

// ④ the chart of a table
const T = "| 杯子 | 开始 | 10 分钟后 |\n| --- | --- | --- |\n| 纸杯 | 90 ℃ | 68 ℃ |\n| 玻璃杯 | 90 ℃ | 71 ℃ |\n| 保温杯 | 90 ℃ | 86 ℃ |";
await L("drawTables", false); await L("set", T + "\n\n完"); await L("cur", 0);
const a = await page.evaluate(() => { const ls = document.querySelectorAll(".cm-line"), r = ls[0].getBoundingClientRect(), z = ls[4].getBoundingClientRect(); return [r.x + 8, r.y + 8, z.x + 420, z.y + 10]; });
await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(a[2], a[3], { steps: 6 }); await page.mouse.up(); await sleep(200);
const chart = EN ? "Chart" : "画图";
ok("the table selected: the bar has 画图", (await bar()).includes(chart), await bar());
await btn((await bar()).indexOf(chart));
eq("the chart under it", [(await L("doc")).split("\n").slice(-7, -3).map(l => l.trim()), await data()], [["xychart-beta", 'x-axis ["纸杯", "玻璃杯", "保温杯"]', 'y-axis "10 分钟后（℃）" 0 --> 100', "bar [68, 71, 86]"], [68, 71, 86]]);
await L("drawTables", true); await L("set", await L("doc")); await sleep(150);
eq("both drawn", await drawn(), { n: 1, broken: 0 }); await page.shot("4-chart");
const c71 = (await L("doc")).indexOf("71 ℃");
await L("change", c71, c71 + 2, "45"); await sleep(120);
eq("a cell changes: its bar too", await data(), [68, 45, 86]); await page.shot("5-follows");
await page.mouse.click(...await L("at", "svg.pele-xychart")); await sleep(200);
eq("a click on the chart: the other form", [await bar(), await L("openedCode")], [EN ? ["Line"] : ["折线"], false]); await page.shot("6-click");
await btn(0); ok("a line now, same numbers", (await L("doc")).includes("  line [68, 45, 86]")); await page.shot("7-line");
await L("change", c71, c71 + 2, "50"); await sleep(120); eq("it still follows", await data(), [68, 50, 86]);
await page.mouse.click(...await L("at", "svg.pele-xychart")); await sleep(100); await page.mouse.click(...await L("at", "svg.pele-xychart")); await sleep(100);
eq("a second click: its code, as Obsidian does", await L("openedCode"), true);
await finish();
