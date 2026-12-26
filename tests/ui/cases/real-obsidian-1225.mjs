// Found by using the plugin in a real Obsidian (12-25): each issue again in a real editor.
// variants: zh en
import { start } from "../kit.mjs";
const { page, L, sleep, eq, reload, EN, shot, finish } = await start("plugin", { width: 900, height: 640, scale: 1.5 });
const press = async (k, ms = 120) => { await page.keyboard.press(k); await sleep(ms); };
const rect = sel => page.evaluate(s => { const e = document.querySelector(s), r = e?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom, height: r.height, right: r.right } : null; }, sel);
const win = () => page.evaluate(() => document.querySelector(".cm-scroller").getBoundingClientRect().bottom);
await reload();
// 10 no AI set up: the box says so, and what it says opens the setup (a click, or Enter once more); the question stays
await L("noAi"); await L("set", ""); await page.keyboard.type(";;"); await sleep(300); await page.keyboard.type(EN ? "a plan for the week" : "一周的安排怎么写"); await sleep(100);
await press("Enter", 300);
const setup = await page.evaluate(() => { const r = document.querySelector(".tl-askbox-setup")?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
eq("10 the box offers the AI setup", !!setup, true);
await shot("0-no-ai");
if (setup) {
  const open = () => page.evaluate(() => { const m = window.__modals?.at(-1); return !!m && document.body.contains(m.containerEl); });
  const words = () => page.evaluate(() => document.querySelector(".tl-askbox-input")?.value);
  await page.mouse.click(...setup); await sleep(200);
  eq("10 a click opens it, the question stays", [await open(), await words()], [true, EN ? "a plan for the week" : "一周的安排怎么写"]);
  await L("closeModal"); await sleep(250);
  eq("10 closed: the cursor is back in the box", (await L("focusIn")).includes("tl-askbox-input"), true);
  await press("Enter", 250); const first = await open(); await press("Enter", 250);
  eq("10 so does Enter once more", [first, await open()], [false, true]);
  await L("closeModal");
}
await reload(); await L("aiOn");
// 2 a request on the last line of a long note: the box, and what it grows to, stay in sight
const long = Array.from({ length: 60 }, (_, i) => (EN ? "Line " : "第几行 ") + i).join("\n\n") + "\n\n";
await L("set", long); await sleep(200);
await page.keyboard.type(";;"); await sleep(400);
const box = await rect(".tl-askbox"), bottom = await win();
eq("2 the whole box is in sight on the last line", !!box && box.bottom <= bottom + 1, true);
await shot("1-last-line");
await press("Escape", 200); await press("Escape", 200);
// 1 the box loses the keys for a moment (Obsidian draws a table anew): what you type is the box's, never over the selection
const text = EN ? "One sentence here. Another one." : "这里有一句话。还有一句。";
await L("set", text); await L("cur", 0); await page.keyboard.down("Shift"); for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight"); await page.keyboard.up("Shift"); await sleep(100);
await page.keyboard.type(";;"); await sleep(250);
await page.evaluate(() => document.querySelector(".cm-content").focus()); await sleep(60);
await page.keyboard.type("abc"); await sleep(100);
eq("1 the note is untouched, the words are in the box", [await L("doc"), await page.evaluate(() => document.querySelector(".tl-askbox-input")?.value)], [text, "abc"]);
await press("Escape", 200); await press("Escape", 200);
// 5 / 6 the head of a discussion box in a narrow pane; the 灯痕 button never over it
const body = EN ? "Some words." : "正文在这里。", ask = EN ? "which of the two ways is steadier and what did I miss" : "这两种做法哪种更稳定？我漏了什么没有想到";
await L("set", body + "\n\n" + long); await L("ask", body.length, ask, true); await sleep(100);
await L("ok", ask, (EN ? "The first one is steadier. " : "第一种更稳定。").repeat(12)); await sleep(250);
await page.mouse.click(...(await L("dots"))[0].xy); await sleep(300);
if (await rect(".tl-talk.is-open .tl-talk-head")) {
  const wide = (await rect(".tl-talk.is-open .tl-talk-head")).height, tall = [];
  for (const w of [560, 420, 330]) { await page.setViewport({ width: w, height: 640, deviceScaleFactor: 1.5 }); await sleep(200); tall.push(Math.round((await rect(".tl-talk.is-open .tl-talk-head")).height)); }
  await shot("5-narrow");
  eq("5 the head stays one line, however narrow", tall, [wide, wide, wide].map(Math.round));
  // 灯痕 at the top right: shown, and gone while the box is under it
  await page.setViewport({ width: 420, height: 640, deviceScaleFactor: 1.5 }); await sleep(200);
  const seen = async y => { await page.evaluate(t => { document.querySelector(".cm-scroller").scrollTop = t; }, y); await sleep(250); return page.evaluate(() => getComputedStyle(document.querySelector(".tl-lamp-switch")).visibility); };
  const box2 = await rect(".tl-talk.is-open .tl-talk-head"), sw = await rect(".tl-lamp-switch");
  eq("6 the 灯痕 button is out of the way over the box, back after it", [await seen(Math.max(0, box2.top - sw.top)), await seen(900)], ["hidden", "visible"]);
} else eq("5 the discussion box is open", false, true);
await finish();
