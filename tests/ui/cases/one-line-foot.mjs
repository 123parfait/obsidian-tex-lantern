// One line about the whole answer (常识, 推断) stands on the row of the buttons, and above them only where there is no
// room for both; an answer with sources keeps its rows as they were (user 12-26).
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, eq, finish, sleep, EN } = await start("plugin", { width: 900, height: 700 });
const text = "第一段。\n\n";
await L("set", text); await sleep(200); await page.click(".cm-content"); await L("cur", text.length);
const ask = async (q, reply) => {
  await L("cur", await L("len")); await page.keyboard.press("Enter"); await page.keyboard.press("Enter");
  await page.keyboard.type(";;;"); await sleep(150); await page.keyboard.type(q); await sleep(900); await page.keyboard.press("Enter"); await sleep(500);
  await L("ok", q, reply); await sleep(400);
  const d = (await L("dots")).find(x => (x.say ?? "").includes(q.slice(-4))) ?? (await L("dots")).at(-1);
  if (!(await page.$(".tl-talk.is-open"))) await page.mouse.click(...d.xy); // it stays open while you wait
  await sleep(400);
};
/** Is the line on the row of the buttons, left of them, with nothing over anything or outside? */
const foot = () => page.evaluate(() => {
  const r = [...document.querySelectorAll(".tl-talk-round.is-picked")].at(-1), at = s => r.querySelector(s).getBoundingClientRect(), a = at(".tl-talk-a"), s = at(".tl-srcs"), b = at(".tl-talk-actions"), box = r.getBoundingClientRect();
  const mid = x => (x.top + x.bottom) / 2, row = s.bottom > b.top && b.bottom > s.top;
  const fits = s.width + b.width + parseFloat(getComputedStyle(r).columnGap) + (parseFloat(getComputedStyle(r).paddingLeft) * 2) <= box.width;
  return { row: row === fits ? "right" : [row, fits], level: !row || Math.abs(mid(s) - mid(b)) < 3, clear: (row ? s.right <= b.left : s.bottom <= b.top + 1) && a.bottom <= Math.min(s.top, b.top) + 1, inside: s.left >= box.left - 1 && b.right <= box.right + 1 };
});
await ask("导数是什么意思", "导数描述的是函数在某一点处的瞬时变化率，也就是自变量发生很小变化时，函数值随之变化的快慢。<known/>");
const said = () => page.$eval(".tl-talk-round.is-picked .tl-srcs", e => e.textContent);
eq("all common knowledge: said", await said(), EN ? "This one is common knowledge; it was not compared with your notes" : "这一条来自常识，没有对照笔记");
eq("…on the row of the buttons", await foot(), { row: "right", level: true, clear: true, inside: true });
await page.shot("1-known");
const wide = w => page.evaluate(w => { document.querySelector("#ed").style.width = w + "px"; }, w);
/** How many rows the line and the buttons take. */
const rows = () => page.evaluate(() => { const r = [...document.querySelectorAll(".tl-talk-round.is-picked")].at(-1), [s, b] = [".tl-srcs", ".tl-talk-actions"].map(x => r.querySelector(x).getBoundingClientRect()); return s.bottom > b.top ? 1 : 2; });
await wide(340); await sleep(400);
eq("a narrow pane: above the buttons, nothing over anything", [await foot(), await rows()], [{ row: "right", level: true, clear: true, inside: true }, 2]);
await page.shot("2-narrow");
await wide(880); await sleep(400);
if (!EN) eq("wide: one row", await rows(), 1);
await page.keyboard.press("Escape"); await sleep(200);
await ask("为什么这样写", "可能是为了读着顺。<guess/>");
eq("a short answer: the line is under it, never beside it", [await foot(), (await said()).slice(0, 8)], [{ row: "right", level: true, clear: true, inside: true }, EN ? "This one" : "这一条是 AI "]);
await page.shot("3-guess");
await finish();
