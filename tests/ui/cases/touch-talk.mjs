// Reading a discussion on a phone and a tablet (user 12-23): a sheet from the bottom, or the panel at the right of the
// note or under it; a tap picks a sentence and the bunny goes there; the note is never pushed about.
// variants: zh en dark
import { start } from "../kit.mjs";
import { touchScreen } from "../touch.mjs";
const kit = await start("plugin", { width: 390, height: 780, isMobile: true, hasTouch: true });
const { page, L, sleep, eq, ok, EN, finish, open } = kit;
const NOTE = "矩阵可以把一组方程写得很紧凑。\n\n比如三个未知数的方程组，系数正好排成三行三列。\n\n图像里的每个点都是一个数，整张图就是一个大矩阵。";
const ANSWER = "矩阵是按行和列排列的数。它可以整理数据，也能把一组计算简洁地写在一起。\n\n$$\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}\\begin{bmatrix}x\\\\y\\end{bmatrix}=\\begin{bmatrix}5\\\\11\\end{bmatrix}$$\n\n矩阵还常用来处理图像、求解方程组，以及描述图形的旋转和缩放。";
const PUT = n => (EN ? `Put into note (${n})` : `放进笔记（${n} 句）`);
const asked = async () => { await L("aiOn"); await L("set", NOTE); await sleep(100); await L("ask", 41, "矩阵有什么用", true); await sleep(300); };
/** The bunny is beside the sentence that was tapped last (its row, left of its words). */
const beside = () => page.evaluate(() => { const p = document.querySelector(".tl-dock .tl-pet")?.getBoundingClientRect(), l = document.querySelector(".tl-dock .tl-talk-s.is-lit")?.getClientRects()[0]; return !!p && !!l && p.right <= l.left + 6 && Math.abs((p.top + p.bottom) / 2 - (l.top + l.bottom) / 2) < 14; });
const kept = () => page.evaluate(() => [...document.querySelectorAll(".tl-dock .tl-talk-s.is-kept")].map(e => e.dataset.k));

// ── a phone
let S = await touchScreen(kit, { w: 390, h: 780, keys: 320 });
await asked();
eq("asked: nothing opens, the lantern says how it is", [await S.count(".tl-dock"), await page.evaluate(() => document.querySelector(".tl-lamp-word").textContent)], [0, "矩阵有什么用" + (EN ? "thinking" : "正在想")]);
await L("ok", "矩阵有什么用", ANSWER); await sleep(400);
eq("ready: the lantern says so", [await S.count(".tl-dock"), await page.evaluate(() => document.querySelector(".tl-lamp-word").textContent)], [0, "矩阵有什么用" + (EN ? "ready" : "好了")]);
await page.shot("1-ready");
await S.tap(".tl-lamp-at"); await sleep(400);
const sheet = await S.rect(".tl-dock");
ok("a tap on it: the sheet at the bottom, about half the screen; the keyboard is down", Math.abs(sheet.b - 780) < 1 && sheet.t > 300 && sheet.t < 420 && await S.focused() !== "note", [sheet, await S.focused()]);
eq("the note is as it was, no box in it", [await S.count(".cm-content .tl-talk"), await L("doc")], [0, NOTE]);
await page.shot("2-sheet");
await S.tap(".tl-dock .tl-talk-s"); await sleep(250);
eq("a tap on a sentence: picked, the bunny beside it", [await kept(), await beside()], [["0"], true]);
await S.tap('.tl-dock .tl-talk-s[data-k="3"]'); await sleep(250);
eq("another one: two picked, the button counts them, the bunny went along", [await kept(), await beside(), await page.evaluate(() => [...document.querySelectorAll(".tl-dock .tl-talk-actions .tl-when-sel")].map(e => e.textContent))], [["0", "3"], true, EN ? ["Copy", "Quote", PUT(2)] : ["复制", "引用", PUT(2)]]);
await page.shot("3-picked");
await S.tap('.tl-dock .tl-talk-s[data-k="0"]'); eq("tapped again: let go", await kept(), ["3"]); await S.tap('.tl-dock .tl-talk-s[data-k="0"]');
await S.tap(".tl-dock .tl-talk-input"); await sleep(250);
const up = await S.rect(".tl-dock"), line = await S.rect(".tl-dock .tl-talk-line");
eq("an iPhone's own ✕ covers neither the line to ask in nor its buttons", await S.underX(), []);
ok("the line to ask in: the sheet stands on the keyboard, all of it on the screen", Math.abs(up.b - 460) < 1 && up.t >= 0 && line.b <= 460 && line.l >= 0 && line.r <= 390, [up, line]); await page.shot("4-asking");
await S.type("为什么"); await S.tap(".tl-dock .tl-talk-send"); await sleep(200);
eq("asked on, the keyboard stays", [(await L("sentAll")).length, await S.focused()], [2, "tl-talk-input"]);
await L("ok", "为什么", "因为乘法就是把变换接起来。"); await sleep(500); await page.evaluate(() => document.activeElement.blur()); await sleep(200); await page.shot("5-second");
await S.tap(".tl-dock-b.is-close"); await sleep(150);
eq("×: closed, the note untouched", [await S.count(".tl-dock"), await L("doc"), await page.evaluate(() => document.body.classList.contains("tl-keys-own"))], [0, NOTE, false]);
await page.evaluate(() => { document.querySelector(".tl-lamp-at") || window.lab.setting("lampShow", "all"); }); await L("redraw"); await sleep(100);
await S.tap(".tl-lamp-at"); await sleep(400);
const drag = async (x, y, by) => { const c = kit.cdp, at = v => [{ x, y: v }]; await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(y) }); for (let i = 1; i <= 5; i++) await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(y + by * i / 5) }); await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(250); };
let g = await S.rect(".tl-dock-grab"); await drag(195, g.t + 10, -80); ok("the handle pulled up: taller", (await S.rect(".tl-dock")).t < 150, await S.rect(".tl-dock"));
g = await S.rect(".tl-dock-grab"); await drag(195, g.t + 10, 100); ok("…pulled down: half again", (await S.rect(".tl-dock"))?.t > 300, await S.rect(".tl-dock"));
g = await S.rect(".tl-dock-grab"); await drag(195, g.t + 10, 120); eq("…and once more: closed", await S.count(".tl-dock"), 0);
await S.tap(".tl-lamp-at"); await sleep(600); await page.touchscreen.tap(150, 90); await sleep(200);
eq("a tap in the note: back to writing", [await S.count(".tl-dock"), await S.focused()], [0, "note"]);
await S.tap(".tl-lamp-at"); await sleep(400); await S.tap(".tl-dock .tl-talk-round.is-folded .tl-talk-q"); await sleep(200);
eq("the first round again: what was picked is still picked", await kept(), ["0", "3"]);
await S.tap(".tl-dock .tl-talk-insert"); await sleep(300);
ok("放进笔记: the two sentences, in their order", (await L("doc")).includes("矩阵是按行和列排列的数。") && (await L("doc")).includes("描述图形的旋转和缩放。") && !(await L("doc")).includes("整理数据"), await L("doc"));
await page.shot("6-put");

// A long press on words (user's iPhone, 12-23): the system's own menu is there, no bar of ours under it; the buttons
// below act on those words and all fit. A diagram is one thing: a tap or a long press takes it whole
const FLOW = "```mermaid\nflowchart TD\n  A[写下一个任务] --> B{完成了吗？}\n```";
await L("set", "一行\n\n"); await L("cur", 4); await L("ask", 4, "流程图", true); await sleep(200); await L("ok", "流程图", "这是一个例子。\n\n" + FLOW + "\n\n照着改就行。"); await sleep(400);
await page.evaluate(() => document.activeElement.blur()); await S.tap(".tl-lamp-at"); await sleep(400);
const press = async (sel, ms) => { const r = await S.rect(sel), p = [{ x: (r.l + r.r) / 2, y: (r.t + r.b) / 2 }]; await kit.cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: p }); await sleep(ms); await kit.cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(150); };
await page.evaluate(() => { const n = document.querySelector(".tl-dock .tl-talk-s").firstChild, w = document.createTreeWalker(document.querySelector(".tl-dock .tl-talk-s"), 4).nextNode() ?? n, r = document.createRange(); r.setStart(w, 0); r.setEnd(w, 4); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.querySelector(".tl-dock .tl-talk-a").dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); }); await sleep(100);
const row = () => page.evaluate(() => { const b = [...document.querySelectorAll(".tl-dock .tl-talk-actions button")].filter(x => x.offsetWidth), fits = b.every(x => { const r = x.getBoundingClientRect(); return r.right <= innerWidth - 10 && [...x.children].every(c => c.scrollWidth <= c.clientWidth + 1); }); return [b.map(x => [...x.children].find(c => c.offsetWidth)?.textContent), fits]; });
eq("words selected: no bar of ours over them, the row below names what it takes, nothing cut off", [await S.count(".tl-talk-abar"), await row()], [0, [EN ? ["Copy", "Quote", "Put words in note"] : ["复制", "引用", "放进选中的字"], true]]); await page.shot("7-words");
await page.evaluate(() => getSelection().removeAllRanges());
await press(".tl-dock .mermaid", 700); eq("a long press on a diagram: all of it is picked", [await S.count(".tl-dock .tl-talk-s.is-kept .mermaid"), await S.count(".tl-dock .tl-talk-s.is-kept"), await page.evaluate(() => String(getSelection()))], [1, 1, ""]); await page.shot("8-diagram");
await S.tap(".tl-dock .mermaid"); eq("a tap lets it go", await S.count(".tl-dock .tl-talk-s.is-kept"), 0);
await S.tap(".tl-dock .mermaid"); eq("the row for one thing kept fits as well", (await row())[1], true);
await S.tap(".tl-dock .tl-talk-insert"); await sleep(300); eq("放进笔记: its Mermaid code, whole, and nothing else", [(await L("doc")).includes(FLOW), (await L("doc")).includes("照着改")], [true, false]);
await finish();
