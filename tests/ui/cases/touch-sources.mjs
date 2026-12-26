// What an answer rests on (0.5.3), on a phone: each source is a row of its own with its sentence under it, and a tap
// goes there; the small number in a sentence has its own tap (the sentence itself is picked by one); a finger that
// starts on a row still scrolls. A quick answer has its line above the keyboard's bar.
// variants: zh en dark
import { start } from "../kit.mjs";
import { touchScreen } from "../touch.mjs";
const kit = await start("plugin", { width: 390, height: 780, isMobile: true, hasTouch: true });
const { page, L, sleep, eq, ok, EN, cdp, finish } = kit;
const S = await touchScreen(kit, { w: 390, h: 780, keys: 320 });
await page.evaluate(() => { const was = window.__md; window.__md = (md, el) => { if (/^\|/.test(md)) { const rows = md.trim().split("\n"); el.innerHTML = "<table>" + rows.filter((_, i) => i !== 1).map(r => "<tr>" + r.replace(/^\||\|$/g, "").split("|").map(c => `<td>${c.trim()}</td>`).join("") + "</tr>").join("") + "</table>"; } else was(md, el); }; });
await L("aiOn");
const H = "手冲三次，萃取率 19.8%、20.1%、20.4%。", P = "法压壶四分钟，萃取率 18.6%。";
await L("vault", [{ path: "手冲记录.md", text: "# 3 月测试\n\n" + H, headings: ["3 月测试"] }, { path: "法压壶记录.md", text: "# 4 月测试\n\n" + P, headings: ["4 月测试"] }]);
const doc = "冲煮小结\n\n这个月试了两种方法。\n\n";
const type = async (sign, q) => { await L("set", doc); await sleep(100); await page.focus(".cm-content"); await L("cur", await L("len")); await page.keyboard.type(sign); await sleep(250); await page.keyboard.type(q); await sleep(900); await S.tap(".tl-comp-go"); await sleep(500); };
const nOf = async name => new RegExp(`\\[(\\d+)\\] the note "${name}"`).exec((await L("sentAll")).at(-1))?.[1];
const swipe = async (x, y, by) => { const p = y => [{ x, y }]; await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: p(y) }); for (let i = 1; i <= 6; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: p(y + by * i / 6) }); await sleep(16); } await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(400); };

await type(";;", "手冲 法压 萃取率 做成表");
let a = await nOf("手冲记录"), b = await nOf("法压壶记录");
await L("ok", "做成表", `| 方法 | 萃取率 |\n|---|---|\n| 手冲 | 20.1% |\n| 法压壶 | 18.6% |\n<src n="${a}">${H}</src><calc>(19.8% + 20.1% + 20.4%) / 3 = 20.1%</calc><src n="${b}">${P}</src>`); await sleep(400);
await page.focus(".cm-content"); await L("cur", await L("len")); await sleep(400);
eq(";; the line under the preview", (await L("q", ".tl-src-quick"))[0], EN ? "✓Same as in the notes《手冲记录》《法压壶记录》" : "✓和原文一致《手冲记录》《法压壶记录》");
const line = await S.rect(".tl-src-quick"), bar = await S.rect(".tl-bar");
ok("…all of it above the bar", !!line && !!bar && line.b <= bar.t + 1 && line.l >= 0 && line.r <= 390, [line, bar]);
await page.shot("1-quick");
await S.tap(".tl-src-quick .tl-src-name", "法压壶"); await sleep(300);
eq("…a tap on a note goes to the sentence", (await L("opened")).at(-1), "法压壶记录.md → " + P);

await type(";;;", "手冲 法压 萃取率 差在哪");
a = await nOf("手冲记录"); b = await nOf("法压壶记录");
await L("ok", "差在哪", `手冲更高：平均 20.1%，法压壶 18.6%。<src n="${a}">${H}</src><calc>(19.8% + 20.1% + 20.4%) / 3 = 20.1%</calc><src n="${b}">${P}</src>\n\n差别可能来自水流：手冲一直有新水经过。<guess/>\n\n${"可以再试一次，把水温和研磨都记下来。\n\n".repeat(4)}<guess/>`); await sleep(500);
await page.evaluate(() => document.activeElement.blur()); await S.tap(".tl-lamp-at"); await sleep(600);
const rows = await page.evaluate(() => [...document.querySelectorAll(".tl-dock .tl-src-row")].map(e => { const [, n, q] = [...e.children].map(x => x.getBoundingClientRect()); return q ? [q.top >= n.bottom - 2, e.getBoundingClientRect().height >= 40, q.right <= 390] : e.className; }));
eq("a row for each source: its sentence under its name, room for a finger", rows.slice(0, 2), [[true, true, true], [true, true, true]]);
await page.shot("2-sheet");
const n0 = (await L("opened")).length;
await S.tap(".tl-dock .tl-src-n", "2"); await sleep(250);
eq("a tap on the small number: goes there, the sentence is not picked", [(await L("opened")).slice(n0), await S.count(".tl-dock .tl-talk-s.is-kept")], [["法压壶记录.md → " + P], 0]);
await S.tap(".tl-dock .tl-talk-s"); await sleep(250);
eq("a tap on the sentence: picked, nothing opens", [(await L("opened")).length, await S.count(".tl-dock .tl-talk-s.is-kept")], [n0 + 1, 1]);
await S.tap(".tl-dock .tl-talk-s"); await sleep(200);
// A finger that starts on a row scrolls the answer
const top = () => page.evaluate(() => document.querySelector(".tl-dock .tl-talk-body").scrollTop);
const room = await page.evaluate(() => { const b = document.querySelector(".tl-dock .tl-talk-body"); return b.scrollHeight - b.clientHeight; });
await page.evaluate(() => { document.querySelector(".tl-dock .tl-talk-body").scrollTop = 1e4; }); await sleep(100);
const r1 = await S.rect(".tl-dock .tl-src-row"), was = await top();
await swipe(195, r1.t + 10, 120); ok("a finger that starts on a row scrolls", room > 10 && await top() < was - 5, [room, was, await top()]);
await page.evaluate(() => { document.querySelector(".tl-dock .tl-talk-body").scrollTop = 1e4; }); await sleep(100);
eq("…and opens nothing", (await L("opened")).length, n0 + 1);
await S.tap(".tl-dock .tl-src-row", "手冲记录"); await sleep(250);
eq("a tap on a row: that sentence", (await L("opened")).at(-1), "手冲记录.md → " + H);
// That note is in front now; back again, Obsidian puts the cursor in the note by itself: the discussion is still up
const front = on => page.evaluate(on => { document.getElementById("ed").style.display = on ? "" : "none"; if (on) document.querySelector(".cm-content").focus(); }, on);
const up = () => page.evaluate(() => [...document.querySelectorAll(".tl-dock")].map(e => e.classList.contains("is-away")));
await front(false); await sleep(200); eq("another note in front: the sheet goes with its own", await up(), [true]);
await front(true); await sleep(300); eq("back: the discussion is there as it was", await up(), [false]);
await sleep(300); await page.evaluate(() => document.activeElement.blur()); await sleep(100); await page.focus(".cm-content"); await sleep(200);
eq("tapping into the note still closes it", await up(), []);
await finish();
