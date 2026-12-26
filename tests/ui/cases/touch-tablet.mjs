// Discussions on a tablet (user 12-23): wide = at the right of the note or under it, a button changes sides and the
// choice stays; upright = under it; the on-screen keyboard leaves only the line to ask in of the lower one.
// variants: zh en dark
import { start } from "../kit.mjs";
import { touchScreen } from "../touch.mjs";
const kit = await start("plugin", { width: 1180, height: 820, isMobile: true, hasTouch: true });
const { page, L, sleep, eq, ok, finish } = kit;
const S = await touchScreen(kit, { w: 1180, h: 820, keys: 380, tablet: true });
const NOTE = "矩阵可以把一组方程写得很紧凑。\n\n比如三个未知数的方程组，系数正好排成三行三列。\n\n" + Array.from({ length: 30 }, (_, i) => `第 ${i + 1} 行：图像里的每个点都是一个数，整张图就是一个大矩阵。`).join("\n");
const near = (a, b, d = 2) => Math.abs(a - b) <= d;
await L("aiOn"); await L("set", NOTE); await L("cur", 17); await L("ask", 41, "矩阵有什么用", true); await sleep(200);
await L("ok", "矩阵有什么用", "矩阵是按行和列排列的数。它可以整理数据，也能把一组计算简洁地写在一起。\n\n矩阵还常用来处理图像、求解方程组，以及描述图形的旋转和缩放。"); await sleep(300);
await page.evaluate(() => { document.activeElement.blur(); document.querySelector(".cm-scroller").scrollTop = 0; }); await sleep(100);
await S.tap(".tl-lamp-at"); await sleep(300);
let d = await S.rect(".tl-dock"), n = await S.rect(".cm-scroller");
ok("wide: at the right, beside the note, not over it", near(d.r, 1180) && d.h > 800 && d.l > 700 && n.r <= d.l + 1, [d, n]); await page.shot("1-right");
await S.tap(".tl-dock .tl-talk-s"); await sleep(200);
eq("a tap picks there too", await S.count(".tl-dock .tl-talk-s.is-kept"), 1);
await page.touchscreen.tap(200, 60); await sleep(300);
eq("writing in the note beside it: it stays", [await S.focused(), await S.count(".tl-dock.is-right")], ["note", 1]);
d = await S.rect(".tl-dock .tl-talk-line"); ok("…its line above Obsidian's toolbar and the keyboard", d.b <= 820 - 380 - 44 + 1, d); await page.shot("2-right-keys");
await S.tap(".tl-dock-b.is-turn"); await sleep(300);
eq("the button: under the note; while the keyboard is up only its line is left", [await S.count(".tl-dock.is-below.is-line"), await page.evaluate(() => document.querySelector(".tl-dock .tl-talk-body").offsetHeight)], [1, 0]);
d = await S.rect(".tl-dock"); n = await S.rect(".cm-scroller"); ok("…above the toolbar, the note ends over it", d.b <= 396 + 1 && d.h < 90 && n.b <= d.t + 12, [d, n]); await page.shot("3-below-keys");
await page.evaluate(() => document.activeElement.blur()); await sleep(200);
d = await S.rect(".tl-dock"); n = await S.rect(".cm-scroller");
ok("the keyboard gone: the whole discussion under the note", near(d.b, 820) && d.h > 250 && d.h < 400 && near(n.b, d.t, 3), [d, n]);
eq("what was picked is still picked", await S.count(".tl-dock .tl-talk-s.is-kept"), 1); await page.shot("4-below");
const c = kit.cdp, g = await S.rect(".tl-dock-grab"), at = y => [{ x: 590, y }];
await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(g.t + 10) }); for (const y of [-40, -80, -120]) await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(g.t + 10 + y) }); await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(150);
const taller = (await S.rect(".tl-dock")).h; ok("its handle makes it taller", near(taller, d.h + 120, 4), taller);
await S.tap(".tl-dock-b.is-close"); await sleep(100); n = await S.rect(".cm-scroller"); ok("×: the note has all the room again", await S.count(".tl-dock") === 0 && near(n.b, 820), n);
await page.evaluate(() => window.lab.setting("lampShow", "all")); await L("redraw"); await S.tap(".tl-lamp-at"); await sleep(200);
ok("opened again: where you put it last, as high as you made it", await S.count(".tl-dock.is-below") === 1 && near((await S.rect(".tl-dock")).h, taller, 3), await S.rect(".tl-dock"));
await S.tap(".tl-dock-b.is-turn"); await sleep(200); eq("…and back to the right", await S.count(".tl-dock.is-right"), 1);
await page.setViewport({ width: 820, height: 1180, isMobile: true, hasTouch: true }); await page.evaluate(() => { document.querySelector("#ed").style.setProperty("height", "1180px", "important"); window.dispatchEvent(new Event("resize")); }); await sleep(400);
eq("turned upright: under the note, no button to change sides", [await S.count(".tl-dock.is-below"), await S.count(".tl-dock-b.is-turn")], [1, 0]); await page.shot("5-upright");
await S.tap(".tl-dock .tl-talk-insert"); await sleep(300); ok("放进笔记 works there", (await L("doc")).includes("\n矩阵是按行和列排列的数。\n"), (await L("doc")).slice(0, 90));
await finish();
