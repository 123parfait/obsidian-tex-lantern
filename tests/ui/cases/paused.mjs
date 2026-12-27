// Paused at the light at the bottom right: every lantern beside the lines goes at once, and comes back as it was when
// TeX Lantern goes on (user 12-27). Nothing of a discussion, of a question not sent yet, or of the note is touched.
// variants: zh en
import { start } from "../kit.mjs";
const { page, L, sleep, eq, shot, finish } = await start("plugin", { width: 900, height: 640, scale: 1.5 });
const drawn = async () => ({ line: (await L("q", ".tl-lantern")).length, marks: (await L("q", ".cm-content .tl-lamp-at")).length, gray: (await L("q", ".cm-content .tl-ghost")).length });
const light = () => page.evaluate(() => { const e = document.querySelector(".tl-light"); return { off: e.classList.contains("is-off"), lit: e.classList.contains("is-answer") }; });
/** The fifth thing in the light's menu: 暂停 / 继续. */
const sw = async () => { await page.click(".tl-light"); await sleep(120); for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await sleep(60); };
const doc = "# 咖啡记录\n\n水温 92 ℃。\n\n磨得细一点。\n\n";
const end = s => doc.indexOf(s) + s.length;

await L("set", doc); await sleep(100);
await L("ask", end("92 ℃。"), "水温高一点会怎样", true); await L("ask", end("细一点。"), "细一点会更苦吗", true);
await L("cur", 0); await L("cur", doc.length); await sleep(700);
eq("before: the lantern of the empty line, two marks at line ends", await drawn(), { line: 1, marks: 2, gray: 0 });
await shot("1-on");
await sw(); await sleep(50);
eq("paused: all of them gone at once, no key or click in the note needed", [await drawn(), (await light()).off], [{ line: 0, marks: 0, gray: 0 }, true]);
await L("cur", 0); await L("cur", doc.length); await sleep(700);
eq("…and none comes when you move about", await drawn(), { line: 0, marks: 0, gray: 0 });
await shot("2-paused");
await sw(); await sleep(700);
eq("on again: everything back at once, no key or click in the note needed", [await drawn(), await L("kinds"), await L("doc") === doc], [{ line: 1, marks: 2, gray: 0 }, ["think", "think"], true]);
await shot("3-on-again");

// the setting 灯痕 is not changed by pausing
await L("show", "off"); await sw(); await sw(); await sleep(100);
eq("灯痕 不显示 stays so", (await drawn()).marks, 0);
await L("show", "open"); await sleep(50);

// a discussion you have open stays open, and what you typed in it stays
await page.mouse.click(...(await L("at", ".cm-content .tl-lamp-at"))); await sleep(300);
await page.click(".tl-talk textarea"); await page.keyboard.type("那 88 ℃ 呢"); await sleep(50);
const box = () => page.evaluate(() => { const t = document.querySelector(".tl-talk textarea"); return t && t.value; });
await sw(); await sleep(100);
eq("a discussion you have open stays open, with your unsent words", [await box(), (await drawn()).marks], ["那 88 ℃ 呢", 0]);
await sw(); await sleep(100);
eq("…and on again too", [await box(), (await drawn()).marks], ["那 88 ℃ 呢", 2]);
await page.keyboard.press("Escape"); await sleep(100);

// a question not sent yet
await L("cur", doc.length); await page.evaluate(() => window.lab.view().focus()); await sleep(50);
await page.keyboard.type(";;"); await sleep(200); await page.keyboard.type("写一句总结"); await sleep(50);
const ask = () => page.evaluate(() => { const t = document.querySelector(".tl-askbox-in, .tl-askbox textarea"); return t ? (t.value ?? t.textContent) : null; });
eq("the request box is up", await ask(), "写一句总结");
await sw(); await sleep(100); await sw(); await sleep(100);
eq("a question not sent yet is kept", [await ask(), await L("doc") === doc], ["写一句总结", true]);
await page.keyboard.press("Escape"); await sleep(100);

// an answer that comes while paused (its note is not on screen in this test: the light would have said so)
await sw();
await L("ok", "水温高一点会怎样", "会更苦一些。"); await sleep(800);
eq("an answer that comes meanwhile is quiet", [await drawn(), await light()], [{ line: 0, marks: 0, gray: 0 }, { off: true, lit: false }]);
await sw(); await sleep(100);
eq("on again: it waits as new, and the light says so now", [(await drawn()).marks, await L("kinds"), await light()], [2, ["fresh", "think"], { off: false, lit: true }]);
await finish();
