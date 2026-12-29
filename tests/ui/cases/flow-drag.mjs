// 0.5.5 灯笺 ⑧ · dragging a box of a flowchart: it stays where you let go, its lines follow, one line in the code.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, finish } = await start("plugin", { width: 900, height: 700 });
const flow = "flowchart TD\n  A[倒入热水] --> B[每分钟记温度]\n  B --> C[画出曲线]\n  B -->|顺便| D[记下室温]";
const doc = "# 冷却\n\n```mermaid\n" + flow + "\n```\n\n完";
const undo = async () => { await page.evaluate(() => document.querySelector(".cm-content").focus()); await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control"); await sleep(150); };
const boxes = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll(".cm-lang-mermaid .pele-node")].map(g => { const r = g.querySelector("rect").getBoundingClientRect(); return [g.dataset.id, [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height].map(Math.round)]; })));
// where a line starts and ends on the screen, by its two box ids
const ends = id => page.evaluate(id => { const g = document.querySelector(`.cm-lang-mermaid .pele-edge[data-id="${id}"]`), p = g.querySelector("path"), m = p.getScreenCTM(), at = l => { const q = p.getPointAtLength(l).matrixTransform(m); return [q.x, q.y]; }; const h = g.querySelector(".pele-marker").getBoundingClientRect(); return { s: at(0), e: at(p.getTotalLength()), head: [h.x + h.width / 2, h.y + h.height / 2] }; }, id);
const drag = async (id, dx, dy, shot) => { const b = (await boxes())[id]; await page.mouse.move(b[0], b[1]); await page.mouse.down(); await page.mouse.move(b[0] + dx / 2, b[1] + dy / 2, { steps: 4 }); await page.mouse.move(b[0] + dx, b[1] + dy, { steps: 4 }); await sleep(40); if (shot) await page.shot(shot); };
await L("aiOn"); await L("drawTables", true); await L("set", doc); await sleep(150);
const b0 = await boxes();
await drag("D", 150, b0.B[1] - b0.D[1] + 4, "1-drag");
ok("while dragging nothing is written", (await L("doc")) === doc);
await page.mouse.up(); await sleep(200);
const code = await L("doc"), m = /%% lantern-places: D (-?\d+),(-?\d+)\n```/.exec(code);
ok("let go: one line in the code", !!m && code.replace(/\n +%% lantern-places[^\n]*/, "") === doc, code);
const b1 = await boxes();
eq("it stays there, on the line of the box beside it", [b1.D[1] === b1.B[1], b1.D[0] - b1.B[0] > 130], [true, true]);
eq("the others stand as before", [b1.B[0] - b1.A[0], b1.C[1] - b1.B[1]], [b0.B[0] - b0.A[0], b0.C[1] - b0.B[1]]);
const e1 = await ends("L_B_D_0");
ok("its line goes from side to side, the arrow at the box", Math.abs(e1.s[0] - (b1.B[0] + b1.B[2] / 2)) < 2 && Math.abs(e1.head[0] - (b1.D[0] - b1.D[2] / 2)) < 8 && Math.abs(e1.head[1] - b1.D[1]) < 2, [e1, b1]);
const inside = await page.evaluate(() => { const s = document.querySelector(".cm-lang-mermaid svg").getBoundingClientRect(); return [...document.querySelectorAll(".cm-lang-mermaid .pele-node rect")].every(r => { const b = r.getBoundingClientRect(); return b.left >= s.left - 1 && b.right <= s.right + 1 && b.top >= s.top - 1 && b.bottom <= s.bottom + 1; }); });
ok("the picture grew: nothing cut off", inside);
const size = () => page.evaluate(() => document.querySelector(".cm-lang-mermaid svg").getAttribute("viewBox")), grown = await size();
await page.evaluate(() => { const s = document.querySelector(".cm-lang-mermaid svg"); s.setAttribute("viewBox", s.getAttribute("data-tl-was-viewBox")); }); await sleep(50);
eq("Obsidian sets it back to what it drew: ours again", await size(), grown); await page.shot("2-stays");
eq("no bar, nothing picked, the code stays shut", [await page.evaluate(() => document.querySelectorAll(".tl-selbar, .tl-flow-picked").length), await L("openedCode")], [0, false]);
const read = await L("reading", code), live = await page.evaluate(() => [...document.querySelectorAll(".cm-lang-mermaid .pele-node")].map(g => `${g.dataset.id} ${g.getAttribute("transform")}`));
eq("the reading view shows the same", read, live);
eq("a chart nobody moved: as Obsidian drew it", (await L("reading", doc)).join().includes("NaN"), false);
await undo(); eq("one Ctrl+Z", await L("doc"), doc);
await drag("C", -120, 60); await page.keyboard.press("Escape"); await page.mouse.up(); await sleep(120);
eq("Esc while dragging: as before", [await L("doc"), await boxes()], [doc, b0]);
// up over the first box, then a click still picks
await drag("D", -40, b0.A[1] - b0.D[1] - 90); await page.mouse.up(); await sleep(200);
ok("above the first box: the picture grows upwards", (await boxes()).D[1] < (await boxes()).A[1]); await page.shot("3-up");
const b3 = await boxes(); await page.mouse.click(b3.D[0], b3.D[1]); await sleep(150);
const bar = await page.evaluate(() => [...document.querySelectorAll(".tl-selbar-btn")].map(e => e.textContent));
eq("a click picks as before; moved boxes can go back", bar, EN ? ["Edit text", "Remove", "Auto layout", "✦Lantern"] : ["改字", "删除", "排回去", "✦灯笼"]);
await page.mouse.click(...await L("at", ".tl-selbar-btn", 2)); await sleep(200);
eq("back: the code is as it was", [await L("doc"), await boxes()], [doc, b0]);
await finish();
