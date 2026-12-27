// An empty line has one tip at a time, and no tip takes the lantern away (first try on Windows, 12-26: a second after
// 「点这里…」 the typing tip came, and the lantern it had just pointed at was gone).
// variants: zh en phone
import { start } from "../kit.mjs";
const { page, L, sleep, eq, reload, EN, PHONE, shot, finish } = await start("plugin", { width: 760, height: 420, scale: 1.5 });
const see = () => page.evaluate(() => ({ lantern: !!document.querySelector(".tl-lantern"), line: !!document.querySelector(".tl-lantern-hint"), tip: document.querySelector(".tl-hint")?.textContent ?? "" }));
const tipWords = EN ? "On an empty line" : "空行可以直接写";
const text = (EN ? "Try it on the line below:" : "在下面一行试：") + "\n";
await reload(); await L("setting", "lanternTaught", false);
await L("set", ""); await page.evaluate(() => { window.lab.set(""); }); await L("set", text); await L("cur", 0); await L("cur", text.length);
if (PHONE) {
  await sleep(1800);
  const s = await see();
  eq("phone: no lantern on the line, the tip says what to tap", [s.lantern, s.tip.includes(tipWords), s.tip.includes("✓"), s.tip.includes("Tab")], [false, true, true, false]);
  await finish();
}
await sleep(700);
eq("first time: the lantern with its line", await see(), { lantern: true, line: true, tip: "" });
await sleep(1500);
eq("two seconds later: still there, no other tip", await see(), { lantern: true, line: true, tip: "" });
await shot("1-first-time");
const icon = () => page.evaluate(() => { const r = document.querySelector(".tl-lantern-icon").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await page.mouse.click(...await icon()); await sleep(200);
eq("a click opens its menu", await page.evaluate(() => !!document.querySelector(".tl-lmenu")), true);
await page.keyboard.press("Escape"); await sleep(100);
// Used once: the typing tip may come, beside the lantern
await L("setting", "lanternTaught", true); await L("cur", 0); await L("cur", text.length); await sleep(1900);
const later = await see();
eq("used once: the lantern stays, the typing tip comes under the line", [later.lantern, later.line, later.tip.includes(tipWords)], [true, false, true]);
const over = await page.evaluate(() => { const a = document.querySelector(".tl-lantern-icon").getBoundingClientRect(), b = document.querySelector(".tl-hint").getBoundingClientRect(); return a.right > b.left && a.bottom > b.top && a.top < b.bottom; });
eq("they do not lie on each other", over, false);
await shot("2-with-tip");
await page.mouse.click(...await icon()); await sleep(1900);
eq("the menu open: the tip is gone and none comes behind it", [await page.evaluate(() => !!document.querySelector(".tl-lmenu")), (await see()).tip], [true, ""]);
await shot("3-menu");
await page.keyboard.press("Escape");
// Something was put in the typed way: you know it, the tip is over; the lantern still comes
await L("set", text); await page.keyboard.type(EN ? "3 todos" : "3个待办"); await sleep(500); await page.keyboard.press("Tab"); await sleep(200);
eq("taken with Tab", (await L("doc")).includes("- [ ]"), true);
await L("set", text); await L("cur", 0); await L("cur", text.length); await sleep(1900);
eq("used it: no typing tip any more, the lantern is there", await see(), { lantern: true, line: false, tip: "" });
// An empty table cell is a small editor of its own (Obsidian draws one there): nothing of ours in it
await L("setting", "learned", {}); await L("setting", "lanternTaught", false);
await page.evaluate(() => document.getElementById("ed").classList.add("table-cell-wrapper"));
await L("set", text); await L("cur", 0); await L("cur", text.length); await sleep(1900);
eq("an empty table cell: no lantern, no tip", await see(), { lantern: false, line: false, tip: "" });
await page.evaluate(() => document.getElementById("ed").classList.remove("table-cell-wrapper"));
// The card of a short formula fits: no scrollbar, no corner to drag; a table's card has the corner
const card = async t => { await L("set", text); await page.keyboard.type(t); await sleep(700); return page.evaluate(() => { const h = document.querySelector(".tl-hint.tl-has-preview"); return h && { corner: getComputedStyle(h).resize !== "none", scrolls: h.scrollHeight > h.clientHeight }; }); };
eq("the card of a small formula", await card(EN ? "x squared" : "x平方"), { corner: false, scrolls: false });
eq("the card of a table", (await card(EN ? "table 3x5" : "表格三行五列")).corner, true);
// The note gets narrower while the card is open (a smaller window, a side bar): the card moves back inside
const width = async w => { await page.evaluate(w => { document.getElementById("ed").style.width = w; }, w); await sleep(300); };
await width("420px");
eq("a narrower note: the card is inside, the note does not scroll sideways", await page.evaluate(() => { const h = document.querySelector(".tl-hint.tl-has-preview").getBoundingClientRect(), s = document.querySelector(".cm-scroller"), a = s.getBoundingClientRect(); return [h.right <= a.right && h.left >= a.left, s.scrollWidth - s.clientWidth <= 1]; }), [true, true]);
await shot("4-narrower");
// Typed there: the card of 三行五列表 is still the one for 三行五列表格, one character further on (retest 12-27: 8 px too wide)
await card(EN ? "3x5 table" : "三行五列表格");
eq("typed in the narrow note: inside, nothing scrolls sideways", await page.evaluate(() => { const h = document.querySelector(".tl-hint.tl-has-preview").getBoundingClientRect(), s = document.querySelector(".cm-scroller"), a = s.getBoundingClientRect(); return [h.right <= a.left + s.clientWidth && h.left >= a.left, s.scrollWidth - s.clientWidth]; }), [true, 0]);
await width("");
await finish();
