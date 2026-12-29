// The bar above the keyboard (user 12-23): its buttons follow what you do, the keyboard never closes, a matrix is
// filled in cell by cell, and the request stands on the keyboard instead of in the note.
// variants: zh en
import { start } from "../kit.mjs";
import { touchScreen } from "../touch.mjs";
const kit = await start("plugin", { width: 390, height: 780, isMobile: true, hasTouch: true });
const { page, L, sleep, eq, ok, EN, finish } = kit;
const S = await touchScreen(kit, { w: 390, h: 780, keys: 320 });
const W = EN ? { no: "No", yes: "✓ Use it", done: "Done", cell: "Next cell ›", next: "Next ›", line: "New line" } : { no: "不要", yes: "✓ 用它", done: "完成", cell: "下一格 ›", next: "下一处 ›", line: "写下一行" };

await L("set", "矩阵可以把一组方程写得很紧凑。\n\n"); await sleep(100);
eq("plain writing: no bar, Obsidian's own toolbar", [await S.bar(), await page.evaluate(() => getComputedStyle(document.querySelector(".mobile-toolbar")).visibility)], [null, "visible"]);
await S.type("三阶矩阵");
eq("a gray text: no / use it", await S.bar(), ["三阶矩阵", W.no, W.yes]);
eq("in the note only the preview: no words, no buttons", await page.evaluate(() => [document.querySelectorAll(".tl-hint button").length, document.querySelector(".tl-hint").children.length]), [0, 1]);
const b = await S.rect(".tl-bar");
ok("the bar stands right above the keyboard, inside the screen, over Obsidian's toolbar", b.b <= 460 && b.b > 440 && b.l >= 0 && b.r <= 390 && await page.evaluate(() => getComputedStyle(document.querySelector(".mobile-toolbar")).visibility === "hidden"), b);
eq("an iPhone's own ✕ covers none of it", await S.underX(), []); await page.shot("1-gray");
await S.tap(".tl-bar-b", W.no);
eq("no: the words stay, the keyboard stays, the bar goes", [(await L("doc")).endsWith("三阶矩阵"), await S.focused(), await S.hides(), await S.bar()], [true, "note", 0, null]);
await page.keyboard.press("Backspace"); await S.type("阵"); await S.tap(".tl-bar-b", W.yes);
eq("use it: nine cells, the first one is where you are", [await S.bar(), await S.count(".tl-cell-half.is-now.is-left"), await S.count(".tl-cell-half.is-left"), await S.hides()], [["1 / 9", "‹", W.done, W.cell], 1, 9, 0]);
eq("…nor of the bar for a matrix", await S.underX(), []);
const room = async () => page.evaluate(() => document.querySelector(".tl-bar").getBoundingClientRect().top - [...document.querySelectorAll(".tl-mx-row")].pop().getBoundingClientRect().bottom);
await page.shot("2-matrix");
for (const n of ["1", "0", "2"]) { await S.type(n); await S.tap(".tl-bar-b", W.cell); }
eq("three cells written, now the fourth", [(await S.bar())[0], await L("doc")], ["4 / 9", "矩阵可以把一组方程写得很紧凑。\n\n$$\n\\begin{bmatrix}\n1 & 0& 2\\\\\n & & \\\\\n & & \n\\end{bmatrix}\n$$"]);
await page.shot("3-matrix-4");
const mid = await page.evaluate(() => { const s = document.getSelection(), n = s.anchorNode, at = s.anchorOffset, near = d => { let e = n.nodeType === 1 ? n.childNodes[at + (d < 0 ? -1 : 0)] : n; while (e && !(e.classList?.contains("tl-cell-half"))) e = d < 0 ? e.previousSibling : e.nextSibling; return e; }; return [near(-1)?.className, near(1)?.className]; });
eq("the cursor stands in the middle of its box", mid, ["tl-cell-half is-left is-now", "tl-cell-half is-right is-now"]);
const cols = await page.evaluate(() => [...document.querySelectorAll(".tl-mx-row")].map(r => [...r.querySelectorAll(".tl-cell, .tl-cell-half.is-left")].map(c => Math.round(c.getBoundingClientRect().left))));
eq("the columns stand under each other", [cols[1], cols[2]], [cols[0], cols[0]]);
await page.keyboard.press("Backspace"); await sleep(80);
eq("Backspace in an empty cell: back to the one before, nothing of the matrix is eaten", [(await S.bar())[0], (await L("doc")).split("\n").length], ["3 / 9", 9]);
await page.keyboard.press("Enter"); await sleep(80);
eq("Enter: the next cell, no new line in the matrix", [(await S.bar())[0], (await L("doc")).split("\n").length], ["4 / 9", 9]);
await S.tap(".tl-bar-b", "‹"); eq("‹: back, behind what is written", (await S.bar())[0], "3 / 9");
await S.type("x_1"); eq("typed on in that cell", (await L("doc")).split("\n")[4], "1 & 0& 2x_1\\\\");
for (let i = 0; i < 6; i++) await S.tap(".tl-bar-b", W.cell);
eq("the last cell: the button goes to a new line", await S.bar(), ["9 / 9", "‹", W.line]);
await S.type("7"); await S.tap(".tl-bar-b", W.line);
eq("under the matrix, on a line of its own; the keyboard never closed", [(await L("doc")).endsWith("7\n\\end{bmatrix}\n$$\n"), await S.bar(), await S.count(".tl-mx-row"), await S.focused(), await S.hides()], [true, null, 0, "note", 0]);

await L("set", ""); await S.type(EN ? "3 todos" : "3个待办"); await S.tap(".tl-bar-b", W.yes);
await S.type("买菜"); await S.tap(".tl-bar-b", W.next); await S.type("写信"); await page.shot("4-todos");
eq("a list: the same bar", [await S.bar(), await L("doc")], [["2 / 3", "‹", W.done, W.next], "- [ ] 买菜\n- [ ] 写信\n- [ ] "]);
await S.tap(".tl-bar-b", W.done); await S.type("正文");
eq("done: out of the list, one line free between", await L("doc"), "- [ ] 买菜\n- [ ] 写信\n- [ ] \n\n正文");

// Low on the screen: the note goes up until the whole matrix stands over the bar, with room between
await page.addStyleTag({ content: "#ed .cm-content{padding-bottom:70vh!important}" });
await L("set", "字\n\n".repeat(5)); await S.type("三阶矩阵"); await S.tap(".tl-bar-b", W.yes); await sleep(200);
ok("a matrix low on the screen: all of it over the bar, with room", await room() >= 24, await room()); await page.shot("4b-low-matrix");
await S.tap(".tl-bar-b", W.done);

// A real keyboard: the bar at the bottom, its buttons say their keys
await page.evaluate(() => { window.__real = true; document.activeElement.blur(); }); await sleep(50);
await L("set", ""); await S.type("三阶矩阵"); await sleep(600);
eq("a real keyboard: the keys are on the buttons", await S.bar(), ["三阶矩阵", W.no + "Esc", W.yes + "Tab"]);
const low = await S.rect(".tl-bar"); ok("…at the bottom of the screen", low.b > 760 && low.b <= 780, low); await page.shot("5-real-keys");
await page.keyboard.press("Tab"); await sleep(100); await page.keyboard.press("Tab"); await sleep(100);
eq("Tab takes it, Tab again goes to the next cell", (await S.bar())[0], "2 / 9");
await page.evaluate(() => { window.__real = false; });

await L("setting", "learned", {}); // the tip is for who has not put anything in this way yet
await L("set", "第一行\n\n"); await L("cur", 3); await L("cur", 5); await sleep(1900); const tip = () => page.evaluate(() => document.querySelector(".cm-content .tl-hint")?.textContent ?? null);
const before = await tip(); await L("aiOn"); await L("edCmd", "open-request"); await sleep(1900);
ok("the light tip on an empty line goes when the request opens there, and stays away", !!before && await tip() === null, [before, await tip()]);
await page.touchscreen.tap(200, 200); await sleep(200);

// ✦: the request on the keyboard
await L("aiOn"); await L("set", "矩阵可以把一组方程写得很紧凑。"); await sleep(100); await L("edCmd", "open-request"); await sleep(250);
eq("✦: the request stands on the keyboard, ready to write, nothing in the note but a small lantern", [await S.focused(), await S.count(".tl-comp .tl-askbox-input"), await S.count(".cm-content .tl-askbox"), await S.count(".tl-comp-here"), await S.hides()], ["tl-askbox-input", 1, 0, 1, 1]);
await S.type("矩阵有什么用"); eq("the request: the ✕ covers no button and no words", await S.underX(), []); await page.shot("6-ask");
const c = await S.rect(".tl-comp"), parts = await page.evaluate(() => [...document.querySelectorAll(".tl-comp-row > *")].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.width > 20; }));
ok("on the keyboard, all of it on the screen", c.b <= 460 && c.b > 440 && parts, c);
await S.tap(".tl-comp-mode"); eq("插入 | 提问 by a tap, the keyboard stays", [await page.evaluate(() => document.querySelector(".tl-comp-mode.is-on").textContent), await S.focused()], [EN ? "Insert" : "插入", "tl-askbox-input"]);
await S.tap(".tl-comp-mode", EN ? "Ask" : "提问");
await S.tap(".tl-comp-go"); await sleep(200);
eq("sent: the strip goes, the note is as it was, the keyboard stays", [await S.count(".tl-comp"), await L("doc"), await S.focused(), await L("sentAll").then(x => x.length)], [0, "矩阵可以把一组方程写得很紧凑。", "note", 1]);
await page.shot("7-sent");
await L("edCmd", "open-request"); await sleep(200); await S.type("还没写完"); await page.touchscreen.tap((await S.rect(".tl-lamp-word")).r + 24, 100); /* in the note, a finger's width past the lantern's words */ await sleep(300);
eq("a tap in the note: the request goes, its words stay as a draft", [await S.count(".tl-comp"), await S.focused()], [0, "note"]);

// One ； (an iPhone goes back to letters after it): the bar offers the request; written on, it is plain text
const ASK = EN ? "✦ Ask AI" : "✦ 提问", type = "速度变快了";
await L("set", ""); await S.type(type); await S.type("；"); await sleep(100);
eq("one ；: the bar has ✦ and nothing else; the ✕ covers none of it", [await S.bar(), await S.underX(), await L("doc")], [["", ASK], [], type + "；"]); await page.shot("8-one-sign");
await S.type("然"); eq("written on: the bar goes, the ； stays", [await S.bar(), await L("doc"), await S.focused()], [null, type + "；然", "note"]);
await page.keyboard.press("Backspace"); await sleep(50); eq("back at an old ；: nothing", await S.bar(), null);
await L("set", ""); await S.type("；"); await S.tap(".tl-bar-b", ASK); await sleep(250);
eq("a tap: the request opens, the ； is gone, the keyboard stays", [await S.focused(), await S.count(".tl-comp"), await L("doc"), await S.hides()], ["tl-askbox-input", 1, "", 1]);
await page.touchscreen.tap(200, 100); await sleep(300); eq("closed again without a word: nothing is written back", await L("doc"), "");
await L("set", ""); await S.type("；"); await S.type("；"); await sleep(250); eq("two ；；: the request as before", [await S.count(".tl-comp"), await L("doc")], [1, ""]);
await page.touchscreen.tap(200, 100); await sleep(300);
await L("set", "`代码"); await L("cur", 3); await S.type(";"); eq("in code: no request offered", (await S.bar() ?? []).includes(ASK), false);
await L("setting", "aiOffPaths", ["*"]); await L("set", ""); await S.type("；"); eq("a note AI is off for: nothing", await S.bar(), null); await L("setting", "aiOffPaths", []);
await page.evaluate(() => { window.__real = true; document.activeElement.blur(); }); await sleep(50);
await L("set", ""); await S.type("；"); await sleep(1000); eq("a real keyboard: nothing (it types the second one as easily)", await S.bar(), null); await page.evaluate(() => { window.__real = false; });
await finish();
