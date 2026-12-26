// The user's real-device test of 12-23: each issue again in a real editor.
// variants: zh en
import { start } from "../kit.mjs";
const { page, L, sleep, eq, reload, EN, shot, finish } = await start("plugin", { width: 900, height: 640, scale: 1.5 });
const fresh = async () => { await reload(); await page.evaluate(() => localStorage.clear()); };
const press = async (k, ms = 120) => { await page.keyboard.press(k); await sleep(ms); };
const mod = async (k, ms = 150) => { await page.keyboard.down("Control"); await page.keyboard.press(k); await page.keyboard.up("Control"); await sleep(ms); };
const alt = async (k, ms = 200) => { await page.keyboard.down("Alt"); await page.keyboard.press(k); await page.keyboard.up("Alt"); await sleep(ms); };
const n = sel => page.evaluate(s => document.querySelectorAll(s).length, sel);
await fresh();
// 1 the text is typed (so it is in the undo history), rewritten, reviewed, Ctrl+Z
const a = EN ? "The ball is let go from rest and then it falls freely." : "小球在静止的状态下被释放，然后开始自由下落。", b = EN ? "Record ends." : "记录结束。";
await L("set", ""); await page.keyboard.type(a); await page.keyboard.press("Enter"); await page.keyboard.type(b); await sleep(100);
const typed = await L("doc");
await L("rewrite", 0, a.length, "QQ"); await sleep(80);
await L("ok", "QQ", EN ? "The ball is let go from rest, then falls freely." : "小球从静止释放，自由下落。"); await sleep(200);
await L("cur", a.length); await sleep(120);
eq("1 the gray text says Tab reviews", await page.evaluate(() => /按 Tab 查看修改|Tab to review the changes/.test(document.querySelector(".tl-hint")?.textContent ?? "")), true);
await press("Tab", 250);
eq("1 the bar: not written yet", await page.evaluate(() => /原文还没改|not written yet/.test(document.querySelector(".tl-rv-bar")?.textContent ?? "")), true);
await shot("1-review");
await mod("z");
eq("1 Ctrl+Z: the review is gone, both lines are there", [await n(".tl-rv-bar"), await L("doc") === typed], [0, true]);
await mod("z");
eq("1 a second Ctrl+Z is the note's own undo again", await L("doc") !== typed, true);
await mod("y"); await mod("y");
eq("1 Ctrl+Y brings it back", await L("doc"), typed);
// 5 / 6 the lantern
await fresh(); await L("setting", "lanternTaught", false);
await L("set", "# T\n\n"); await sleep(700);
eq("5 the lantern with its first-time line on an empty line", [await n(".tl-lantern"), await n(".tl-lantern-hint")], [1, 1]);
await alt("/");
eq("5 Alt+/ there: the lantern menu, with the search in it", [await n(".tl-lmenu"), await n(".tl-lmenu-item[data-id=search]")], [1, 1]);
await shot("5-menu");
for (let i = 0; i < 5; i++) await press("ArrowDown", 30);
await press("Enter", 250);
eq("5 搜索讨论 in the menu opens the search", [await n(".tl-lmenu"), await page.evaluate(() => !!document.querySelector(".modal-container, .prompt"))], [0, true]);
await L("closeModal"); await fresh();
await L("set", "words here"); await sleep(100); await alt("/");
eq("5 Alt+/ on a line with text: the search as before", [await n(".tl-lmenu"), await page.evaluate(() => !!document.querySelector(".modal-container, .prompt"))], [0, true]);
await fresh(); await L("setting", "lanternTaught", false);
await L("set", "# T\n\n"); await L("ask", 5, "Q6", false); await sleep(700);
await L("ok", "Q6", "Free fall: $s=\\frac{1}{2}gt^2$, from rest."); await sleep(700);
eq("6 the answer as gray text: no lantern under it", [await n(".tl-hint") > 0, await n(".tl-lantern")], [true, 0]);
await shot("6-ghost");
// 2 a table cell is an editor of its own
await fresh(); await L("setting", "lanternTaught", false); await L("set", "text"); await L("cell"); await sleep(800);
eq("2 no lantern in an empty table cell", await n(".table-cell-wrapper .tl-lantern"), 0);
// 7 发送预览 → Esc → the request goes on
await fresh(); await L("aiOn"); await L("set", "Some text. "); await page.keyboard.type(";;"); await sleep(200);
await page.keyboard.type("my question"); await sleep(100);
await page.mouse.click(...(await L("at", ".tl-askbox-sent"))); await sleep(400);
eq("7 发送预览 is open", (await L("modal")) !== null, true);
await press("Escape", 400);
eq("7 Esc: only the preview closes; the words and the cursor are in the request", [await L("modal"), await page.evaluate(() => { const i = document.querySelector(".tl-askbox-input"); return [i?.value, document.activeElement === i]; })], [null, ["my question", true]]);
await page.keyboard.type("!"); await sleep(50);
eq("7 typing goes on", await page.evaluate(() => document.querySelector(".tl-askbox-input")?.value), "my question!");
await press("Escape", 300); await press("Escape", 300);
// 7 a follow-up in a panel column
await fresh(); await L("set", "## A\n\nfirst.\n\n## B\n\nsecond.");
await L("ask", 11, "QA", true); await L("ask", 25, "QB", true); await sleep(100);
await L("ok", "QA", "Answer A."); await L("ok", "QB", "Answer B."); await sleep(300);
await L("cur", 2); await L("past", true); await sleep(400);
const cols = () => n(".tl-panel-col");
eq("7 two columns", await cols(), 2);
const xy = await L("at", ".tl-panel-col .tl-talk-ask textarea, .tl-panel-col .tl-talk-input", 1);
if (xy) { await page.mouse.click(...xy); await sleep(150); await page.keyboard.type("FOLLOW"); await press("Enter", 400); }
eq("7 asked more in ②: still two columns while AI answers", await cols(), 2);
await shot("7-follow-wait");
await L("ok", "FOLLOW", "Answer to the follow-up."); await sleep(400);
eq("7 answered: two columns, the new answer in ②", [await cols(), await page.evaluate(() => [...document.querySelectorAll(".tl-panel-col")].at(-1)?.textContent.includes("Answer to the follow-up."))], [2, true]);
await shot("7-follow-done");
// 8 settings: the AI row
await fresh(); await L("setting", "enabled", true);
await L("settings", EN ? "Which AI" : "用哪个 AI"); await sleep(200);
const row = await page.evaluate(() => { const r = document.querySelector(".tl-ai-row"), c = r.querySelector(".setting-item-control"), i = r.querySelector(".setting-item-info"); const R = r.getBoundingClientRect(); return { out: [...c.children].some(e => e.getBoundingClientRect().right > R.right + 1), info: i.getBoundingClientRect().width / R.width > .8, h: R.height < 260 }; });
eq("8 the AI row: nothing outside the box, the words have the full width, no big empty space", row, { out: false, info: true, h: true });
await shot("8-settings");
await finish();
