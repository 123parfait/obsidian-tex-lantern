// T5 AI 痕迹 in a real editor: hidden by default; 查看 AI 痕迹 shows 待核对 / 全部, the card, 已核对; 已插入 in the discussion.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, EN, DARK, finish } = await start("plugin", { width: 900, height: 560 });
await page.evaluate(() => localStorage.clear());
const doc = "# 第一章 结果\n\n这里是我自己写的一段话。\n\n最后一行。";
const end = s => doc.indexOf(s) + s.length;
await L("set", doc); await sleep(100);
await L("ask", end("一段话。"), "补一句总结", true);
await L("ok", "补一句总结", "总的来看，这个方法在三组数据上都更稳定。"); await sleep(150);
eq("put in", await L("put", "补一句总结"), true); await sleep(200);
const marks = () => page.evaluate(() => [...document.querySelectorAll(".cm-content .tl-trace")].map(e => [e.textContent, e.classList.contains("is-checked")]));
eq("by default the note looks like your own: nothing marked", await marks(), []);
await L("traces", true); await sleep(150);
const bar = () => page.evaluate(() => document.querySelector(".tl-trace-bar")?.textContent ?? null);
eq("查看 AI 痕迹: the bar (counts only) and the words AI wrote tinted", [await bar(), await marks()], [EN ? "AI tracesTo check 1All 1↑↓×" : "AI 痕迹待核对 1全部 1↑↓×", [["总的来看，这个方法在三组数据上都更稳定。", false]]]);
await page.shot("1-shown");
const xy = await page.evaluate(() => { const r = document.querySelector(".cm-content .tl-trace").getBoundingClientRect(); return [r.x + 30, r.y + r.height / 2]; });
await page.mouse.click(...xy); await sleep(200);
const card = () => page.evaluate(() => document.querySelector(".tl-trace-card")?.innerText.replace(/\s+/g, " ").trim() ?? null);
eq("click: the card says AI 插入, the date, what was asked", /AI 插入 · .*当时的要求：补一句总结.*查看讨论.*已核对/.test(await card() ?? "") || /AI insert · .*Asked: 补一句总结/.test(await card() ?? ""), true);
await page.shot("2-card");
await page.evaluate(() => [...document.querySelectorAll(".tl-trace-act")].find(b => /已核对|Checked/.test(b.textContent)).dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))); await sleep(200);
eq("✓ 已核对: gone from 待核对", [await marks(), await bar()], [[], EN ? "AI tracesTo check 0All 1↑↓×" : "AI 痕迹待核对 0全部 1↑↓×"]);
await page.evaluate(() => [...document.querySelectorAll(".tl-trace-b")].find(b => /全部|All/.test(b.textContent)).dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))); await sleep(150);
eq("全部: checked ones underlined", await marks(), [["总的来看，这个方法在三组数据上都更稳定。", true]]);
await page.shot("3-all");
await page.evaluate(() => document.querySelector(".tl-trace-b.is-x").dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))); await sleep(150);
eq("× : hidden again", [await bar(), await marks()], [null, []]);
// typing one word inside: that word is yours
const at = (await L("doc")).indexOf("三组");
await L("cur", at); await page.keyboard.type("全部"); await sleep(100);
await L("traces", true); await sleep(150);
await page.evaluate(() => [...document.querySelectorAll(".tl-trace-b")].find(b => /全部|All/.test(b.textContent)).dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))); await sleep(150);
eq("words you type inside are not marked", (await marks()).map(m => m[0]), ["总的来看，这个方法在", "三组数据上都更稳定。"]);
// the discussion says where it went
await L("traces", false);
await L("show", "all"); await sleep(150);
await page.mouse.click(...(await L("dots"))[0].xy); await sleep(300);
eq("the discussion says where its answer went", await page.evaluate(() => [...document.querySelectorAll(".tl-talk-used")].map(e => e.textContent)), [EN ? "Put in · under “第一章 结果”Go there" : "已插入 · 「第一章 结果」下跳过去"]);
await page.shot("4-used");
const go = await page.evaluate(() => { const r = document.querySelector(".tl-talk-used .tl-talk-link").getBoundingClientRect(); return [r.x + 5, r.y + 5]; }); await page.mouse.click(...go); await sleep(200);

eq("跳过去: the words it went in as are selected", await page.evaluate(() => getSelection().toString()), "总的来看，这个方法在");
// One line for one insertion, and none once an undo took the words back (retest 12-27)
{
  const used = () => page.evaluate(() => document.querySelectorAll(".tl-talk-used").length), body = "# 第二章 冲煮\n\n粉 15 g。\n\n";
  await L("set", body); await sleep(100);
  await L("ask", body.length - 1, "说两段", true); await L("ok", "说两段", "第一段说粉。\n\n第二段说水。"); await sleep(200);
  const open = async () => { if (!(await page.evaluate(() => !!document.querySelector(".tl-talk.is-open")))) { await page.mouse.click(...(await L("dots"))[0].xy); await sleep(300); } };
  await open(); await page.mouse.click(...(await L("at", ".tl-talk.is-open .tl-talk-actions .mod-cta, .tl-talk.is-open .tl-talk-insert"))); await sleep(400);
  await open();
  const n = [await used()]; await page.shot("5-once");
  await page.evaluate(() => document.querySelector(".cm-content").focus()); await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control"); await sleep(300);
  eq("Ctrl+Z: the note is as it was", (await L("doc")).includes("第二段说水"), false);
  await open(); n.push(await used());
  await page.shot("6-undone");
  await page.evaluate(() => document.querySelector(".cm-content").focus()); await page.keyboard.down("Control"); await page.keyboard.press("y"); await page.keyboard.up("Control"); await sleep(200);
  await open(); await sleep(1700); n.push(await used());
  eq("两段 put in: one line; undone: none; done again: back", [n, (await L("doc")).includes("第二段说水")], [[1, 0, 1], true]);
}
await finish();
