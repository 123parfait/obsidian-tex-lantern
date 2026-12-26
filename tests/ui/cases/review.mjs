// T4 逐处审阅 in a real editor: the bar, hover 保留原文 / 接受, going to another note and back, after a restart.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, reload, EN, DARK, finish } = await start("plugin", { width: 900, height: 520 });
await page.evaluate(() => localStorage.clear());
const press = async (k, ms = 100) => { await page.keyboard.press(k); await sleep(ms); };
const old = "实验中准确率为 94.2%，模型运行很快，数据也很干净。";
const neu = "实验中准确率为 95.2%，模型运行非常快，数据同样很干净。";
const doc = "# 结果\n\n" + old + "\n\n下一段。";
const from = doc.indexOf(old), to = from + old.length;
await L("set", doc); await sleep(80);
await L("rewrite", from, to, "改得更通顺"); await sleep(80);
await L("ok", "改得更通顺", neu); await sleep(200);
await L("cur", to); await sleep(80);
await press("Tab", 250);
const bar = () => page.evaluate(() => document.querySelector(".tl-rv-bar")?.textContent ?? null);
eq("Tab: the review bar, 1/3, an important change named", [/1 \/ 3/.test(await bar() ?? ""), /重要变化|important/.test(await bar() ?? "")], [true, true]);
eq("nothing written yet", await L("doc"), doc);
await page.shot("1-bar");
// 看对照: the sentence of this change, before and after, under the bar
await page.evaluate(() => { const b = document.querySelector(".tl-rv-b.is-compare"); b.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); }); await sleep(150);
eq("看对照: 原文 / 修改后 of this sentence (a number AI made up goes in as 数字待查, 0.5.3)", await page.evaluate(() => [...document.querySelectorAll(".tl-rv-side-t")].map(e => e.textContent)), ["实验中准确率为 94.2%，模型运行很快，数据也很干净。", `实验中准确率为 [${EN ? "number?" : "数字待查"}]，模型运行很快，数据也很干净。`]);
await page.shot("1b-compare");
await page.evaluate(() => { const b = document.querySelector(".tl-rv-b.is-compare"); b.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); }); await sleep(100);
// hover on another change → 保留原文 / 接受
const other = await page.evaluate(() => { const r = document.querySelector(".tl-rv-new.is-other").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await page.mouse.move(...other); await sleep(150);
eq("hover: 保留原文 / 接受 over that change", await page.evaluate(() => [...document.querySelectorAll(".tl-rv-new.is-other .tl-rv-acts")].some(a => getComputedStyle(a).display !== "none")), true);
await page.shot("2-hover");
const take = await page.evaluate(() => { const a = [...document.querySelectorAll(".tl-rv-new.is-other .tl-rv-act.is-take")].find(x => x.getBoundingClientRect().width > 0); const r = a.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await page.mouse.click(...take); await sleep(150);
eq("接受 there: that one taken, the review goes on", [await page.evaluate(() => document.querySelectorAll(".tl-rv-new.is-taken").length), await bar() !== null], [1, true]);
// another note in the same tab, then back: it goes on by itself
await L("note", "# 别的笔记\n\n随便写写。", "b.md"); await sleep(150);
eq("another note: no review there", await bar(), null);
await L("note", doc, "a.md"); await sleep(250);
eq("back: the review goes on where it was (the one taken still taken)", [await bar() !== null, await page.evaluate(() => document.querySelectorAll(".tl-rv-new.is-taken").length)], [true, 1]);
// a restart: a new page with the same note → only a line to click
await reload();
await L("set", doc); await sleep(250);
eq("after a restart: no review by itself, one line offered", [await bar(), await page.evaluate(() => document.querySelector(".tl-rv-offer")?.textContent ?? null)], [null, EN ? "🏮 A review was not finished · 1/3Go onDrop" : "🏮 有一轮修改尚未审完 · 1/3继续审阅放弃"]);
eq("…and nothing written", await L("doc"), doc);
await page.shot("3-offer");
await page.evaluate(() => document.querySelector(".tl-rv-offer .tl-pending-b.is-put").dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))); await sleep(200);
eq("继续审阅: back in it, with what was taken", [await bar() !== null, await page.evaluate(() => document.querySelectorAll(".tl-rv-new.is-taken").length)], [true, 1]);
await press("Escape", 200);
eq("Esc: what was taken goes in, once", (await L("doc")).includes("非常快") || (await L("doc")).includes("95.2%") || (await L("doc")).includes("同样"), true);
// a second restart: nothing offered any more
await reload();
await L("set", doc); await sleep(250);
eq("ended → not offered again", await page.evaluate(() => !!document.querySelector(".tl-rv-offer")), false);
await finish();
