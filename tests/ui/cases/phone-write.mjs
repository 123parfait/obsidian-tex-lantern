// Writing on a phone (iPhone test 12-23): buttons instead of Tab and Esc that keep the keyboard, gray text whatever the
// input method does, no boxes left behind by a template, previews that show whole, nothing wider than the screen.
// variants: zh en
import { start } from "../kit.mjs";
import { touchScreen } from "../touch.mjs";
const kit = await start("plugin", { width: 390, height: 780, isMobile: true, hasTouch: true }), { page, L, sleep, eq, ok, EN, cdp, finish } = kit;
const S = await touchScreen(kit, { w: 390, h: 780, keys: 320, iphone: false }), TOOLBAR = 780 - 320 - 44; // (from its top on, the bar and the keyboard)
const yes = () => S.tap(".tl-bar-b.is-main"), no = () => S.tap(".tl-bar-b", EN ? "No" : "不要");
const type = async s => { await cdp.send("Input.insertText", { text: s }); await sleep(500); };
const rect = sel => page.evaluate(sel => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, sel);
const tapOn = async sel => { const r = await rect(sel); if (!r) throw new Error("not there: " + sel); await page.touchscreen.tap((r.l + r.r) / 2, (r.t + r.b) / 2); await sleep(120); };
const focused = () => page.evaluate(() => !!document.activeElement?.closest(".cm-content"));
// On touch a gray text of several lines shows as its preview alone; the buttons over the keyboard belong to it
const ghost = () => page.evaluate(() => document.querySelector(".tl-bar .is-main") ? document.querySelector(".tl-ghost")?.textContent || document.querySelector(".tl-hint")?.textContent || "" : null);
const boxes = () => page.evaluate(() => document.querySelectorAll(".tl-slot").length);
const whole = async () => { const r = await rect(".tl-hint"); return page.evaluate((r, top) => { const h = document.querySelector(".tl-hint"), m = h.querySelector(".katex-html"); return (m ? m.getBoundingClientRect().bottom <= r.b : h.scrollHeight <= h.clientHeight + 1) && r.b <= top && r.l >= 0 && r.r <= innerWidth; }, r, TOOLBAR); };

await L("set", ""); await type(EN ? "3 todos" : "3个待办");
eq("gray text: its two buttons above the keyboard, none in the note", [await S.bar(), await S.count(".tl-hint button")], [[EN ? "3 todos" : "3个待办", EN ? "No" : "不要", EN ? "✓ Use it" : "✓ 用它"], 0]);
eq("the box is whole: nothing cut off, above the toolbar", await whole(), true);
await page.shot("1-todos");
// Leaves the button to be gone by the end of the tap, as on iOS: the finger lifts, then the note still has the keyboard
await yes();
eq("✓: three to-dos, the keyboard stays, no box that names a key", [await L("doc"), await focused(), await page.evaluate(() => !!document.querySelector(".tl-hint")), await boxes()], ["- [ ] \n- [ ] \n- [ ] ", true, false, 2]);
await page.shot("2-taken");
// The user's own way out: the cursor to the last item, then Enter
await L("cur", (await L("doc")).length); await page.keyboard.press("Enter"); await sleep(100);
eq("Enter at the end: the dashed boxes go", await boxes(), 0);

await L("set", "第一行\n\n"); await type("三阶矩阵");
eq("matrix: the preview is whole", await whole(), true); await page.shot("3-matrix");
await yes(); await type("1"); ok("matrix: typing goes on in its first place", /\n ?1 ?& ?& ?\\\\/.test(await L("doc")) && await focused(), await L("doc"));

// (Obsidian leaves half a screen under a note; 394px here = the last line just above the bar with the note all the way up)
const low = async (under) => {
  await page.evaluate(u => { document.querySelector(".cm-content").style.setProperty("padding-bottom", u, "important"); }, under);
  await L("set", "字\n\n".repeat(14)); await type(EN ? "3 todos" : "3个待办"); await page.evaluate(() => { document.querySelector(".cm-scroller").scrollTop = 0; });
  await page.evaluate(top => { const l = [...document.querySelectorAll(".cm-line")].pop().getBoundingClientRect(); document.querySelector(".cm-scroller").scrollTop += l.bottom - top + 20; }, TOOLBAR); await sleep(200);
  await type("a"); await page.keyboard.press("Backspace"); await sleep(500);
  return [await whole(), await page.evaluate(() => !!document.querySelector(".tl-hint.tl-above"))];
};
eq("the line is just above the keyboard: the note goes up, the box stands under the line, whole, over nothing you wrote", await low("70vh"), [true, false]); await page.shot("4-up");
eq("the note cannot go up: the box goes over the line, whole", await low("394px"), [true, true]); await page.shot("4-above");
await no(); eq("✕: the gray text goes, the text and the keyboard stay", [await ghost(), (await L("doc")).endsWith(EN ? "3 todos" : "3个待办"), await focused()], [null, true, true]);

// Under a matrix, word by word through the input method; a cursor report after the text; an input method that never ends
const under = "$$\nx\n$$\n", table = "给我一个三行四列表格";
const ime = async (t, end) => { await cdp.send("Input.imeSetComposition", { text: t, selectionStart: t.length, selectionEnd: t.length }); if (end) await cdp.send("Input.insertText", { text: t }); await sleep(60); };
await L("set", under); for (const w of ["给我", "一个", "三行", "四列", "表格"]) { await ime(w.length + "abc", false); await ime(w, true); } await sleep(500);
ok("a table under a matrix, by pinyin: gray text", (await ghost())?.includes("|") && (await L("doc")) === under + table, await ghost());
await L("set", under); await cdp.send("Input.insertText", { text: table }); await sleep(100); await L("cur", (under + table).length); await sleep(500);
ok("the cursor reported again right after typing: the gray text still comes", (await ghost())?.includes("|"), await ghost());
await L("cur", (under + table).length); await sleep(60); ok("…and stays", (await ghost())?.includes("|"), await ghost());
await L("set", under); await ime(table, false); await sleep(600); eq("the input method may still be choosing: nothing yet", await ghost(), null);
await sleep(900); ok("it never said it was done: the gray text comes after a second", (await ghost())?.includes("|"), await ghost());
await cdp.send("Input.insertText", { text: table }); await sleep(100); // (the method lets go after all)
await L("set", ""); await type(" 给我一个表格"); ok("a space in front by mistake: gray text all the same", (await ghost())?.includes("|"), await ghost());
await yes(); ok("…and the space goes with the words", (await L("doc")).startsWith("| "), await L("doc"));

// A question asked on an empty line: no tip about what to type there, while it runs and when it is back
await L("aiOn"); await L("set", "第一行\n\n"); await L("cur", 5); await L("ask", 5, "矩阵有什么用", true); await L("cur", 5); await sleep(1900);
const tip = () => page.evaluate(() => /[#$]|\[\[/.test(document.querySelector(".tl-hint")?.textContent ?? ""));
eq("a question at work on this line: no tip over it", await tip(), false);
await page.evaluate(() => { document.querySelector(".tl-lamp-at").id = "lamp"; }); await tapOn("#lamp"); await sleep(1100);
const row = () => page.evaluate(() => { const m = s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.height ? [Math.round(r.top + r.height / 2), r.right, r.height] : null; }; return { status: m(".tl-dock-status"), stop: m(".tl-dock-b.is-stop"), close: m(".tl-dock-b.is-close"), head: m(".tl-dock-head"), send: m(".tl-talk-send"), clip: m(".tl-talk-clip"), box: m(".tl-dock") }; });
let r = await row(); await page.shot("5-thinking");
ok("the sheet while AI thinks: how long on one line, stop and close inside the screen", r.status?.[2] < 30 && r.head[2] < 60 && r.stop && r.close[1] <= r.box[1], r);
await L("ok", "矩阵有什么用", "矩阵是按行和列排列的数。它能表示线性变换。"); await sleep(1900); r = await row(); await page.shot("6-ready");
eq("the answer is there, no tip over it", [await page.evaluate(() => document.querySelectorAll(".tl-talk-s").length), await tip()], [2, false]);
ok("the line to ask in: a send button a finger can hit, level with 📎", r.send[2] >= 38 && Math.abs(r.send[0] - r.clip[0]) <= 2 && r.send[1] <= r.box[1], r);
await tapOn(".tl-talk-input"); await type("为什么"); await tapOn(".tl-talk-send"); await sleep(200);
eq("a question more is sent: the keyboard stays", await L("focusIn"), "tl-talk-input");
ok("the words in the empty line fit", await page.evaluate(() => { const i = document.querySelector(".tl-talk-input"), c = document.createElement("canvas").getContext("2d"); c.font = getComputedStyle(i).font; return c.measureText(i.placeholder).width <= i.clientWidth; }), await page.evaluate(() => document.querySelector(".tl-talk-input").placeholder)); await page.shot("7-more");

// The request, by ;;: on the keyboard, its controls in one row, all of it on the screen
await L("set", ""); await type(";;"); await sleep(300); await page.shot("8-box");
eq("the request box: one row under the line, all of it on the screen", await page.evaluate(() => { const k = [...document.querySelectorAll(".tl-comp-row > *")].map(e => e.getBoundingClientRect()); return [k.length > 3, new Set(k.map(b => Math.round((b.top + b.height / 2) / 4))).size, k.every(b => b.left >= 0 && b.right <= innerWidth)]; }), [true, 1, true]);

// The settings: no choice makes a row wider than the screen
await page.keyboard.press("Escape"); await L("settings", ""); await sleep(200);
eq("settings: nothing wider than the screen, whatever a choice says", await page.evaluate(() => { const box = document.querySelector(".tl-shot-settings"); box.style.cssText = "width:390px;box-sizing:border-box;padding:0 16px;overflow:visible"; const long = "No AI for now (formulas, tables and typing help work the same) and a few words more ▾", out = []; for (const b of box.querySelectorAll("button.tl-picker")) { const was = b.textContent; for (const t of [was, long, "暂时不用人工智能（公式、表格和打字帮助照常）".repeat(3)]) { b.textContent = t; const r = b.getBoundingClientRect(); if (r.width && r.right > 390) out.push(t.slice(0, 20)); } b.textContent = was; } return [box.querySelectorAll("button.tl-picker").length > 3, out]; }), [true, []]);
await page.shot("9-settings");
await finish();
