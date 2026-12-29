// 0.5.5 long discussions: rounds in between folded to one line, a round pinned, what went along named and pressed,
// an old value said to be old, a table you changed by hand changed over it and not below.
// variants: zh en dark phone
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, PHONE, finish } = await start("plugin", { width: 760, height: 700 });
const press = async (k, ms = 150) => { await page.keyboard.press(k); await sleep(ms); };
const doc = "# 泡茶笔记\n\n开头。\n\n结尾。";
await L("aiOn"); await L("set", doc); await sleep(120);
const pos = doc.indexOf("开头。") + 3;
let n = 0;
// (a number found nowhere is asked about once more by itself: nothing better comes back)
const answer = async a => { await L("okAt", n++, a); await sleep(60); while ((await L("sentAll")).length > n) { await L("okAt", n++, ""); await sleep(60); } };
await L("ask", pos, "先列个提纲", true); await sleep(60); await answer("一、水温；二、杯子。");
await L("cur", pos); await sleep(100);
const talk = (await L("talks"))[0], go = async (q, a) => { await L("follow", talk, q); await sleep(40); await answer(a); };
if (!await page.evaluate(() => !!document.querySelector(".tl-talk.is-open"))) { await page.mouse.click(...(await L("dots"))[0].xy); await sleep(400); }
await go("绿茶的水温定成 95 ℃", "记下了，绿茶用 95 ℃ 的水。");
await go("保温杯的容量是 450 mL", "好，保温杯 450 mL。");
await go("以后都写得口语一点", "好，后面都写得口语一点。");
const rows = () => page.evaluate(() => [...document.querySelectorAll(".tl-talk-body > *, .tl-talk-midbox > *")].filter(e => /tl-talk-(round|mid)( |$)/.test(e.className)).map(e => (e.classList.contains("tl-talk-mid") ? e.textContent : (e.querySelector(".tl-talk-n")?.textContent ?? "") + (e.querySelector(".is-pinned") ? "*" : ""))));
eq("four rounds: every one has its line", await rows(), ["1", "2", "3", "4"]);
const pin = () => L("at", ".is-picked .tl-talk-keep");
const click = async (xy, ms = 250) => { if (PHONE) await page.touchscreen.tap(...xy); else await page.mouse.click(...xy); await sleep(ms); };
if (!PHONE) await page.hover(".is-picked .tl-talk-a");
await page.shot("1-pin-button");
await click(await pin());
const to = async sel => { await page.evaluate(q => document.querySelector(q)?.scrollIntoView({ block: "nearest" }), sel); await sleep(60); await click(await L("at", sel)); };
eq("pinned: its button says so", await L("q", ".is-picked .tl-talk-keep"), [EN ? "Pinned" : "已固定"]);
await go("水温不对，改成 80 ℃", "改好了，绿茶用 80 ℃ 的水。");
for (const [q, a] of [["茶叶放多少", "3 g 左右。"], ["杯垫用什么的", "软木的就好。"], ["第二段讲茶具", "先说壶，再说杯。"], ["壶的部分短一点", "壶保温就好。"], ["标题换一个", "《一杯绿茶》"], ["结尾怎么写", "慢慢喝。"]]) await go(q, a + "慢慢写下去，".repeat(190)); // (long ones: short discussions go along whole, 0.5.3 t-patch 0094)
const mid = m => (EN ? { shut: `▸ Show the other ${m} rounds`, open: `▾ Fold these ${m} rounds` } : { shut: `▸ 展开其余 ${m} 轮讨论`, open: `▾ 收起这 ${m} 轮` });
eq("eleven rounds: the first question, the pinned one, one line, the last three", await rows(), ["1", "4*", mid(6).shut, "9", "10", "11"]);
await page.shot("2-folded");
eq("only the answer you look at is drawn, folded or not", await page.evaluate(() => document.querySelectorAll(".tl-talk-body .tl-talk-a").length), 1);
await to(".tl-talk-mid");
eq("a press shows them", await rows(), ["1", "4*", mid(6).open, "2", "3", "5", "6", "7", "8", "9", "10", "11"]);
const [, high, whole] = await L("boxTop");
ok("the box scrolls, it does not grow", PHONE || (high < 330 && whole > high), { high, whole });
await page.shot("3-open");
await to(".tl-talk-mid");
eq("again: put away", (await rows()).length, 6);
// Asked about something said long ago: that round goes along, and is named
await L("follow", talk, "保温杯多大容量"); await sleep(60);
const p = (await L("sentAll")).at(-1);
ok("the round about it goes along with its number, the pinned one too", p.includes("[3] Asked: 保温杯的容量是 450 mL") && p.includes("[4] (the user pinned this round") && !p.includes("茶叶放多少"), p);
await answer("保温杯是 450 mL 的。");
const went = () => L("q", ".is-picked .tl-src-went");
// (5 = the one that changed a value of round 2, which stands beside round 3)
eq("under the answer: which rounds", await went(), [EN ? "Went along: round 3, round 4 (pinned), round 5 and the last 5Show all" : "带上了 第 3 轮、第 4 轮（固定）、第 5 轮和最近 5 轮看全部"]);
await page.evaluate(() => document.querySelector(".is-picked .tl-src-went").scrollIntoView({ block: "nearest" })); await sleep(80);
await page.shot("4-went");
const all = () => page.evaluate(() => [...document.querySelectorAll(".is-picked .tl-src-rounds > div")].map(e => e.querySelector(".tl-talk-link").textContent.replace(/\D/g, "")));
await click(await L("at", ".is-picked .tl-src-all"));
eq("a press shows every round that went along, as it was kept when it was sent", await all(), ["1", "2", "3", "4", "5", "7", "8", "9", "10", "11"]);
await page.evaluate(() => document.querySelector(".is-picked .tl-src-rounds").scrollIntoView({ block: "nearest" })); await sleep(80);
await page.shot("4b-all");
await to(".is-picked .tl-src-all");
eq("again: put away", await all(), []);
await to(".is-picked .tl-src-went .tl-talk-link");
eq("a press goes there: shown, in sight, lit", await page.evaluate(() => { const r = document.querySelector(".tl-talk-round.is-found"), b = r?.closest(".tl-talk-body").getBoundingClientRect(), q = r?.getBoundingClientRect(); return [r?.querySelector(".tl-talk-n")?.textContent, !!q && q.top >= b.top - 1 && q.bottom <= b.bottom + 1]; }), ["3", true]);
await page.shot("5-there");
// The old value
await go("写一句泡法", "用 95 ℃ 的水泡绿茶，水温刚好。");
eq("an old value is said to be old, with the round that changed it", await page.evaluate(() => [document.querySelector(".is-picked .tl-num-bad")?.textContent, document.querySelector(".is-picked .tl-src-row.is-warn .tl-src-q")?.textContent]),
  ["95 ℃", EN ? "95 ℃ is the old value: in round 5 you changed it to 80 ℃use 80 ℃" : "95 ℃ 是旧的，第 5 轮你改成了 80 ℃用 80 ℃"]);
await page.evaluate(() => document.querySelector(".is-picked .tl-src-row.is-warn").scrollIntoView({ block: "nearest" })); await sleep(80);
await page.shot("6-old-value");
// Three pins at most
const texts = await rows();
ok("still folded or open as you left it, nothing lost", texts.length >= 5, texts);
await to(".tl-talk-tag.is-pinned");
eq("a press on the mark unpins", (await rows()).some(x => x.includes("*")), false);
eq("nothing of all this in the note", await L("doc"), doc);
if (!PHONE) {
  // A table changed by hand, then asked about in its box
  const table = "| 杯子 | 温度 |\n| --- | --- |\n| 纸杯 | 68.0 ℃ |\n| 保温杯 | 86.0 ℃ |", d2 = "记录。\n\n\n\n纸杯 68.0 ℃，保温杯 86.0 ℃，后来又量是 70.0 ℃。结尾。";
  await L("vault", [{ path: "a.md", text: d2 }]); await L("drawTables", true); await L("set", d2); await sleep(120);
  await L("ask", 5, "列成表，保留一位小数", false); await sleep(60); await answer(table); await L("cur", 5); await sleep(100); await press("Tab", 300);
  const put = await L("doc"), at = put.indexOf("| 68.0") + 2;
  ok("the table is in the note", put.includes(table), put);
  await L("change", at, at + 4, "70.0"); await sleep(100);
  const now = await L("doc");
  await L("cur", now.length); await sleep(100);
  const t2 = (await L("talks")).at(-1);
  await page.mouse.click(...(await L("dots")).at(-1).xy); await sleep(300);
  await L("follow", t2, "加一列杯盖"); await sleep(60);
  const q = (await L("sentAll")).at(-1);
  ok("the table goes as it stands now, the old one does not; what was asked before does", q.includes("| 纸杯 | 70.0 ℃ |") && !q.includes("| 纸杯 | 68.0 ℃ |") && q.includes("保留一位小数"), q.slice(-2500));
  await answer("| 杯子 | 温度 | 杯盖 |\n| --- | --- | --- |\n| 纸杯 | 70.0 ℃ | 无 |\n| 保温杯 | 86 ℃ | 有 |"); await sleep(200); // (and it wrote one of your cells another way)
  if (await page.evaluate(() => !document.querySelector(".tl-talk-body")?.getBoundingClientRect().height)) { await page.mouse.click(...await L("at", ".tl-steps")); await sleep(150); }
  eq("said: the table as it is now, one request of yours", await went(), [EN ? "Went along: the table as it stands now, and 1 earlier request of yoursShow all" : "带上了：现在这张表、你提过的 1 条要求看全部"]);
  eq("the button changes the table", await L("q", ".is-picked .tl-talk-insert .tl-when-all"), [EN ? "Change this table" : "改这张表"]);
  await page.shot("7-table");
  await page.mouse.click(...await L("at", ".is-picked .tl-talk-insert")); await sleep(300);
  eq("what changes is shown first, nothing written yet", [await L("doc"), await page.evaluate(() => document.querySelectorAll(".tl-tr .tl-tr-table th.is-new").length)], [now, 1]);
  eq("the cell nobody asked to change is marked, with what stood there", await page.evaluate(() => [...document.querySelectorAll(".tl-tr td.is-changed")].map(c => [c.querySelector(".tl-tr-was")?.textContent, c.querySelector(".tl-tr-now")?.textContent])), [["86.0 ℃", "86 ℃"]]);
  await page.shot("8-review");
  await press("Enter", 300);
  const after = await L("doc");
  ok("taken: over the table, not below it", after.includes("| 纸杯 | 70.0 ℃ | 无 |") && after.split("| 杯子 |").length === 2, after);
  await L("cur", after.length); await sleep(150);
  eq("one lantern, one discussion", (await L("dots")).length, 1);
  await L("cur", 0); await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control"); await sleep(150);
  eq("one undo gives yours back", await L("doc"), now);
}
await finish();
