// 0.5.5 灯笺 ⑩ · a list → a mind map under it, which follows the list.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, finish } = await start("plugin", { width: 860, height: 700 });
const list = "- 水温\n  - 绿茶 80 ℃\n  - 红茶 95 ℃\n- 时间\n  - 绿茶 2 分钟\n  - 红茶 3 分钟";
const doc = "# 泡茶\n\n" + list + "\n\n完";
const labels = () => page.evaluate(() => [...document.querySelectorAll(".pele-mindmap .pele-node")].map(e => e.textContent).sort());
const undo = async () => { await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control"); await sleep(150); };
await L("drawTables", true); await L("set", doc); await sleep(150);
const [a, z] = await page.evaluate(() => { const l = [...document.querySelectorAll(".cm-line")], r = (e, end) => { const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(); return [end ? b.right - 1 : b.left + 1, b.top + b.height / 2]; }; return [r(l[2]), r(l[7], true)]; });
await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...z, { steps: 6 }); await page.mouse.up(); await sleep(300);
const btns = await page.evaluate(() => [...document.querySelectorAll(".tl-selbar-btn")].map(e => e.textContent)), i = btns.indexOf(EN ? "Mind map" : "导图");
ok("the bar offers it", i >= 0, btns);
await page.shot("1-bar");
await page.mouse.click(...await L("at", ".tl-selbar-btn", i)); await sleep(250);
const put = await L("doc");
eq("written under the list, the heading in the middle", put, "# 泡茶\n\n" + list + "\n\n```mermaid\nmindmap\n  root((泡茶))\n    水温\n      绿茶 80 ℃\n      红茶 95 ℃\n    时间\n      绿茶 2 分钟\n      红茶 3 分钟\n```\n\n完");
eq("drawn", await labels(), ["时间", "水温", "泡茶", "绿茶 2 分钟", "绿茶 80 ℃", "红茶 3 分钟", "红茶 95 ℃"].sort());
await page.shot("2-map");
const at = put.indexOf("3 分钟"); await L("change", at, at + 1, "4 到 5"); await sleep(200);
ok("a word in the list: the map says it too", (await labels()).includes("红茶 4 到 5 分钟"));
await page.shot("3-follows");
await undo(); eq("one Ctrl+Z takes both back", await L("doc"), put);
const end = put.indexOf("红茶 3 分钟") + 7; await L("cur", end); await page.keyboard.press("Enter"); await page.keyboard.type("  - 花茶", { delay: 15 }); await sleep(200);
ok("a new item at the end comes along", (await labels()).some(l => l.includes("花茶")), await L("doc"));
await finish();
