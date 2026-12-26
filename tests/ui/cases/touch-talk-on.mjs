// 「展开聊」 on a phone (0.5.3): a button between 先收起 and 用它; the discussion comes up with the keyboard still there
// and the cursor in its line. Nothing is sent by it.
// variants: zh en
import { start } from "../kit.mjs";
import { touchScreen } from "../touch.mjs";
const kit = await start("plugin", { width: 390, height: 780, isMobile: true, hasTouch: true });
const { page, L, sleep, eq, ok, EN, finish } = kit, S = await touchScreen(kit, { w: 390, h: 780, keys: 320 });
await L("aiOn"); const doc = "冲煮小结\n\n这个月试了两种方法。\n\n"; await L("set", doc); await sleep(100);
await page.focus(".cm-content"); await L("cur", await L("len")); await page.keyboard.type(";;"); await sleep(250); await page.keyboard.type("写成一句"); await sleep(100);
await S.tap(".tl-comp-go"); await sleep(400); await L("ok", "写成一句", "这个月试了手冲和法压。"); await sleep(400);
await page.focus(".cm-content"); await L("cur", await L("len")); await sleep(400);
const bar = () => page.evaluate(() => [...document.querySelectorAll(".tl-bar .tl-bar-b")].map(b => b.textContent.trim()));
eq("three buttons, 展开聊 in the middle", await bar(), EN ? ["Close", "Discuss", "✓ Use it"] : ["先收起", "展开聊", "✓ 用它"]);
const fits = await page.evaluate(() => [...document.querySelectorAll(".tl-bar .tl-bar-b")].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth - 50 && b.scrollWidth <= b.clientWidth + 1 && r.height < 48; }));
ok("…all of them fit, clear of Obsidian's round button", fits);
await page.shot("1-bar");
const n = (await L("sentAll")).length;
await S.tap(".tl-bar .tl-bar-b", EN ? "Discuss" : "展开聊"); await sleep(500);
eq("tapped: the sheet is up, the cursor in its line, nothing sent, the note as it was", [await S.count(".tl-dock"), (await L("focusIn")).includes("tl-talk-input"), (await L("sentAll")).length, await L("doc")], [1, true, n, doc]);
await page.shot("2-sheet");
await page.keyboard.type("为什么更短"); await sleep(150); await S.tap(".tl-dock .tl-talk-send"); await sleep(400);
eq("the next sentence is asked like ;;;", [(await L("sentAll")).length - n, (await L("hows")).at(-1)], [1, "high"]);
await finish();
