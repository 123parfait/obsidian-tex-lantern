// T4: picking keys (←→ sentence, ↑↓ paragraph, Enter keep, Shift+Enter skip, Tab put in, Esc → 待插入 in the note).
// variants: zh en
import { start } from "../kit.mjs";
const { page, L, sleep, eq, finish } = await start("plugin", { width: 900, height: 640 });
await page.evaluate(() => localStorage.clear());
const press = async (k, ms = 80) => { await page.keyboard.press(k); await sleep(ms); };
const shift = async k => { await page.keyboard.down("Shift"); await page.keyboard.press(k); await page.keyboard.up("Shift"); await sleep(80); };
await page.evaluate(() => { document.getElementById("ed").style.height = "610px"; });
const doc = "# 第一章\n\n夹逼定理可以用来求某些不好直接算的极限。\n\n最后一行。";
const end = s => doc.indexOf(s) + s.length;
await L("set", doc); await sleep(100);
await L("ask", end("的极限。"), "夹逼定理要哪些条件", true);
await L("ok", "夹逼定理要哪些条件", "第一句甲。第二句乙。第三句丙。\n\n第二段丁。第二段戊。");
await sleep(200);
await page.mouse.click(...(await L("dots"))[0].xy); await sleep(250);
const lit = () => page.evaluate(() => [...document.querySelectorAll(".tl-talk-s.is-lit")].map(e => e.textContent.trim()));
const kept = () => page.evaluate(() => [...document.querySelectorAll(".tl-talk-s.is-kept")].map(e => e.textContent.trim()));
const hint = () => page.evaluate(() => document.querySelector(".tl-talk-roundkeys")?.textContent ?? "");
// into the answer: ↑ from the line to ask in
await page.focus(".tl-talk-input"); await press("ArrowUp", 150);
eq("in the answer: the last sentence lit", await lit(), ["第二段戊。"]);
await press("ArrowLeft"); eq("← the sentence before", await lit(), ["第二段丁。"]);
await press("ArrowUp"); eq("↑ lights its paragraph", (await lit()).length, 2);
await press("ArrowUp"); eq("↑ again: the paragraph before", await lit(), ["第一句甲。", "第二句乙。", "第三句丙。"]);
await press("ArrowRight"); eq("→ back to sentences", (await lit()).length, 1);
await press("ArrowLeft"); await press("ArrowLeft"); await press("ArrowLeft");
eq("at the first sentence", await lit(), ["第一句甲。"]);
await press("Enter"); eq("Enter keeps it, light goes on", [await kept(), await lit()], [["第一句甲。"], ["第二句乙。"]]);
await shift("Enter"); eq("Shift+Enter skips", [await kept(), await lit()], [["第一句甲。"], ["第三句丙。"]]);
await press("Enter");
eq("hint line: 已选 2 段 · 插入到 … · 预览", /已选 2 段.*插入到.*预览/.test(await hint()) || /2 kept.*goes to.*Preview/.test(await hint()), true);
await page.shot("1-kept");
await page.click(".tl-kept-look"); await sleep(150);
eq("预览: the list of kept items with ×", await page.evaluate(() => [...document.querySelectorAll(".tl-talk-basket-md")].map(e => e.textContent.trim())), ["第一句甲。", "第三句丙。"]);
await page.shot("2-preview");
// reorder (spec v0.9 T4 待插入): Alt+↓ on the first row, then ⠿ dragged back up
await page.focus(".tl-talk-basket-item"); await page.keyboard.down("Alt"); await page.keyboard.press("ArrowDown"); await page.keyboard.up("Alt"); await sleep(150);
const rows = () => page.evaluate(() => [...document.querySelectorAll(".tl-talk-basket-md")].map(e => e.textContent.trim()));
eq("Alt+↓: the first one goes down", await rows(), ["第三句丙。", "第一句甲。"]);
await page.shot("2b-reordered");
const g = await page.evaluate(() => { const gs = document.querySelectorAll(".tl-talk-grip"); const a = gs[1].getBoundingClientRect(), b = gs[0].getBoundingClientRect(); return [a.x + 3, a.y + a.height / 2, b.y - 4]; });
await page.mouse.move(g[0], g[1]); await page.mouse.down(); await page.mouse.move(g[0], g[2], { steps: 6 }); await page.mouse.up(); await sleep(150);
eq("⠿ dragged up: back on top", await rows(), ["第一句甲。", "第三句丙。"]);
await page.focus(".tl-talk-basket-item"); await page.keyboard.down("Alt"); await page.keyboard.press("ArrowDown"); await page.keyboard.up("Alt"); await sleep(150);
await page.click(".tl-talk-basket-item:last-child .tl-talk-x"); await sleep(150);
eq("× removes one", await kept(), ["第三句丙。"]);
await page.evaluate(() => [...document.querySelectorAll(".tl-talk-basket-b")].find(b => /返回摘选|Back/.test(b.textContent)).click()); await sleep(120);
eq("返回摘选: preview closed, focus in the answer", [await page.evaluate(() => !!document.querySelector(".tl-talk-basket")), await L("focusIn")], [false, "tl-talk-body"]);
for (let i = 0; i < 6; i++) await press("ArrowLeft", 40);
await press("ArrowDown"); await press("ArrowRight"); // stay in this answer: ↓ paragraph, → back to sentences
while (!(await lit()).includes("第一句甲。")) await press("ArrowLeft", 40);
await press("Enter");
eq("kept 2 again", await kept(), ["第一句甲。", "第三句丙。"]);
await press("Escape", 200);
eq("Esc: 待插入 waits in the note, faint, in the order you gave it", await page.evaluate(() => document.querySelector(".cm-content .tl-pending .tl-pending-md")?.textContent.replace(/\s+/g, "") ?? null), "第三句丙。第一句甲。");
eq("…and the note is unchanged", await L("doc"), doc);
await page.shot("3-pending");
eq("…the box folded, the cursor back in the note", [await page.evaluate(() => !!document.querySelector(".tl-talk.is-open")), (await L("focusIn")).includes("cm-content")], [false, true]);
await press("Tab", 250);
eq("Tab there: the two kept go in, once", [(await L("doc")).includes("第一句甲。"), (await L("doc")).includes("第三句丙。"), (await L("doc")).includes("第二句乙。"), await page.evaluate(() => !!document.querySelector(".tl-pending"))], [true, true, false, false]);
await page.shot("4-put");
await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control"); await sleep(200);
eq("Ctrl+Z: one undo takes it out", (await L("doc")).includes("第一句甲。"), false);
// again, and this time Esc twice: cleared, nothing written
await L("take", end("的极限。")); await press("Tab", 250); // Tab at the request opens its box again
await page.focus(".tl-talk-input"); await press("ArrowUp", 150);
await press("Enter");
await press("Escape", 200);
eq("待插入 again", await page.evaluate(() => !!document.querySelector(".cm-content .tl-pending")), true);
await press("Escape", 200);
eq("second Esc: cleared, note untouched", [await page.evaluate(() => !!document.querySelector(".tl-pending")), (await L("doc")).includes("第二段戊。")], [false, false]);
await finish();
