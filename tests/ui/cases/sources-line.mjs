// 「资料范围：11 篇」 (user 12-29): however many papers are looked in by themselves, one line; the list a press opens; your
// own notes keep a tag of their own.
// variants: zh dark phone
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, PHONE, finish } = await start("box", phone => (phone ? { width: 390, height: 800 } : { width: 900, height: 700 }));
const press = async (k, ms = 80) => { await page.keyboard.press(k); await sleep(ms); };
const see = () => page.evaluate(() => { const t = s => [...document.querySelectorAll(s)].map(e => e.textContent); return { line: t(".tl-found-line")[0] ?? "", chips: t(".tl-found-chip .tl-found-name").length, rows: t(".tl-found-row").length, off: [...document.querySelectorAll(".tl-found-row.is-off .tl-found-who")].map(e => e.textContent) }; });
const at = () => page.evaluate(() => document.activeElement.className.split(" ")[0]);
const line = (n, all = n) => `资料范围：${n} 篇${n < all ? `（共 ${all} 篇）` : ""} ⌄`;
const ask = async (n, q) => { await L("papers", n); await L("set", ""); await page.keyboard.type(";;", { delay: 30 }); await sleep(120); await page.keyboard.type(q); await sleep(700); };

await ask(11, "how warm");
eq("eleven papers: one line, no tags", await see(), { line: line(11), chips: 0, rows: 0, off: [] });
const h = await page.evaluate(() => document.querySelector(".tl-askbox-found").offsetHeight);
await page.click(".tl-found-line"); await sleep(120);
eq("a press opens the list", (await see()).rows, 11);
await (await page.$$(".tl-found-row"))[3].click(); await sleep(120);
eq("a press on a row takes that one out, in its place", await see(), { line: line(10, 11), chips: 0, rows: 11, off: ["Smith 2003"] });
ok("the list stays inside the question", await page.evaluate(() => { const b = document.querySelector(".tl-found-box").getBoundingClientRect(), f = document.querySelector(".tl-askbox").getBoundingClientRect(); return b.left >= f.left - 1 && b.right <= f.right + 1 && document.querySelector(".tl-found-rows").scrollWidth <= document.querySelector(".tl-found-rows").clientWidth; }));
if (!PHONE) {
  await page.focus(".tl-askbox-input"); await press("ArrowDown"); if ((await at()) !== "tl-found-line") { await press("ArrowLeft"); }
  eq("by keys: the line", await at(), "tl-found-line");
  await press("ArrowDown"); await press("ArrowDown"); await press("Enter");
  eq("↓ goes from row to row, Enter takes one out and stays there", [(await see()).off, await at()], [["Smith 2001", "Smith 2003"], "tl-found-row"]);
  await press("Enter"); eq("…and back", (await see()).off, ["Smith 2003"]);
  await press("Escape"); eq("Esc closes the list only", [(await see()).rows, await at(), !!(await L("box"))], [0, "tl-found-line", true]);
  await press("Escape"); eq("Esc again: back in the question", await at(), "tl-askbox-input");
} else { await page.click(".tl-found-line"); await sleep(120); }
await ask(400, "how warm");
eq("400 papers look just as simple", [(await see()).line, await page.evaluate(() => document.querySelector(".tl-askbox-found").offsetHeight) === h], [line(12, 400), true]);
await page.click(".tl-found-line"); await sleep(120); eq("…the list has those that are searched", (await see()).rows, 12);
await ask(11, "手冲记录 how warm");
eq("a note the question names keeps its own tag", [(await see()).chips, (await see()).line], [1, line(11)]);
await ask(0, "how warm"); eq("no papers: no line", (await see()).line, "");
await finish();
