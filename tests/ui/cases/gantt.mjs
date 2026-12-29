// 0.5.5 灯笺 ⑨ · a progress chart: drag a bar and only that one changes; the later ones come along when you ask.
// variants: zh en dark phone
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, PHONE, cdp, finish } = await start("plugin", phone => (phone ? { width: 390, height: 700, isMobile: true, hasTouch: true } : { width: 900, height: 620 }));
const code = "gantt\n  dateFormat YYYY-MM-DD\n  axisFormat %m月\n  做实验 :a, 2027-03-01, 2027-04-01\n  写论文 :b, after a, 2027-05-01\n  修改 :c, after b, 14d";
const doc = "# 计划\n\n```mermaid\n" + code + "\n```\n\n完";
const bars = () => page.evaluate(() => [...document.querySelectorAll(".cm-lang-mermaid .pele-task rect")].map(r => { const b = r.getBoundingClientRect(); return { l: b.left, r: b.right, y: b.top + b.height / 2, w: b.width }; }));
const lines = async () => (await L("doc")).split("\n").filter(l => /:[abc],/.test(l)).map(l => l.trim());
const text = sel => page.evaluate(s => document.querySelector(s)?.textContent ?? null, sel), count = sel => page.evaluate(s => document.querySelectorAll(s).length, sel);
const undo = async () => { await page.evaluate(() => document.querySelector(".cm-content").focus()); await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control"); await sleep(150); };
await L("aiOn"); await L("drawTables", true); await L("set", doc); await sleep(150);
const b0 = await bars(), day = b0[0].w / 31;
eq("three bars drawn", b0.length, 3);
if (PHONE) {
  const at = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const x = b0[1].r - 6, y = b0[1].y;
  await at("touchStart", x, y); for (let k = 1; k <= 7; k++) { await at("touchMove", x + day * 2 * k, y); await sleep(20); } await at("touchEnd"); await sleep(250);
  eq("a finger on its right end: longer by 14 days", await lines(), ["做实验 :a, 2027-03-01, 2027-04-01", "写论文 :b, 2027-04-01, 2027-05-15", "修改 :c, 2027-05-01, 14d"]);
  await page.shot("1-finger");
  const o = await L("at", ".tl-gantt-offer"); await page.touchscreen.tap(...o); await sleep(200);
  eq("a tap on the small button: the later one moves too", (await lines())[2], "修改 :c, after b, 14d");
  await page.shot("2-later");
  const b = (await bars())[0]; await page.touchscreen.tap(b.l + 30, b.y); await sleep(250);
  eq("a tap picks a bar: its buttons stand in the bar at the bottom", await page.evaluate(() => [[...document.querySelectorAll(".tl-bar .tl-bar-b")].map(e => e.textContent), document.querySelectorAll(".tl-selbar").length]), [["改名", "删除", "✦ 让 AI 改"], 0]);
  await page.shot("3-picked"); await finish();
} else {
  const drag = async (x, y, days, shot) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + day * days, y, { steps: 6 }); await sleep(40); if (shot) await page.shot(shot); };
  await drag(b0[1].r - 3, b0[1].y, 14, "1-drag");
  eq("while dragging: the days are said, nothing is written", [await text(".tl-gantt-tip"), await L("doc") === doc], [EN ? "Apr 1 to May 14 · 44 days" : "4月1日 到 5月14日 · 44 天", true]);
  await page.mouse.up(); await sleep(200);
  eq("let go: only that bar changes, the next one stays and they overlap", await lines(), ["做实验 :a, 2027-03-01, 2027-04-01", "写论文 :b, 2027-04-01, 2027-05-15", "修改 :c, 2027-05-01, 14d"]);
  const b1 = await bars(); ok("…on the screen too", b1[1].r > b1[2].l + 5, b1);
  eq("a small button offers the rest", await text(".tl-gantt-offer"), EN ? "Move the later ones 14 days too" : "后面的也往后 14 天");
  await page.shot("2-overlap");
  await page.mouse.click(...await L("at", ".tl-gantt-offer")); await sleep(200);
  eq("a click: the later ones come along, still written as after", [await lines(), await count(".tl-gantt-offer")], [["做实验 :a, 2027-03-01, 2027-04-01", "写论文 :b, 2027-04-01, 2027-05-15", "修改 :c, after b, 14d"], 0]);
  await page.shot("3-along");
  await undo(); await undo(); eq("two undos: as it was", await L("doc"), doc);
  await drag((b0[2].l + b0[2].r) / 2, b0[2].y, -10); await page.mouse.up(); await sleep(150);
  eq("its middle: moved, as long as before; nothing later, no button", [(await lines())[2], await count(".tl-gantt-offer")], ["修改 :c, 2027-04-21, 14d", 0]);
  await undo();
  await drag(b0[0].l + 3, b0[0].y, 5); await page.keyboard.press("Escape"); await page.mouse.up(); await sleep(120);
  const b2 = await bars(); eq("Esc: as before", [await L("doc") === doc, Math.round(b2[0].l - b0[0].l)], [true, 0]);
  const mid = async i => { const b = (await bars())[i]; return [(b.l + b.r) / 2, b.y]; };
  await page.mouse.click(...await mid(1)); await sleep(150);
  eq("a click: its bar, the code stays shut", [await page.evaluate(() => [...document.querySelectorAll(".tl-selbar-btn")].map(e => e.textContent)), await L("openedCode")], [EN ? ["Rename", "Remove", "✦Lantern"] : ["改名", "删除", "✦灯笼"], false]);
  await page.shot("4-bar");
  await page.mouse.click(...await L("at", ".tl-selbar-btn", 1)); await sleep(200);
  eq("removed: the one after it keeps its day", await lines(), ["做实验 :a, 2027-03-01, 2027-04-01", "修改 :c, 2027-05-01, 14d"]);
  await undo();
  await page.mouse.click(...await mid(2), { count: 2 }); await sleep(120);
  await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control"); await page.keyboard.type("再改两周"); await page.keyboard.press("Enter"); await sleep(200);
  eq("double click: another name", (await lines())[2], "再改两周 :c, after b, 14d");
  await page.shot("5-name"); await finish();
}
