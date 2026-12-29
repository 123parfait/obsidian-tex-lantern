// Keeping discussions: export, import with a choice per difference, another folder, old request lines tidied, lamps grouped.
// variants: zh en dark
import { start } from "../kit.mjs";
const { sleep, eq, EN, open, finish } = await start("plugin", { width: 790, height: 640 });
const doc = EN ? "# Limits\n\nThe epsilon-delta definition: for every ε > 0 there is a δ > 0.\n\nThe squeeze theorem finds limits that are hard to compute.\n\nLast line." : "# 第一章 极限与连续\n\n函数极限的 ε-δ 定义：对任意 ε > 0，总存在 δ > 0。\n\n夹逼定理可以用来求某些不好直接算的极限。\n\n最后一行。";
const A = EN ? ["δ > 0.", "hard to compute."] : ["δ > 0。", "的极限。"];
const Q = EN ? ["Why does it tend to 0?", "What does the squeeze theorem need?", "Another one"] : ["为什么 x 趋于无穷时它等于 0？", "夹逼定理要哪些条件", "再问一个"];
async function seed(L) {
  await L("set", doc); await sleep(120);
  const end = s => doc.indexOf(s) + s.length;
  await L("ask", end(A[0]), Q[0], true); await L("ask", end(A[1]), Q[1], false); await L("ask", end(A[1]) - 3, Q[2], false);
  await L("ok", Q[0], EN ? "Because the terms get small." : "因为每一项都越来越小。");
  await L("ok", Q[1], EN ? "Two bounds with the same limit." : "两边夹住，两边极限相等。");
  await L("ok", Q[2], EN ? "Answer." : "回答。"); await sleep(100);
  await L("flush"); await sleep(80);
}
{ // the panel list with 导出讨论记录
  const { page, L } = await open(); await seed(L);
  await L("cur", 0); await L("past", true); await sleep(200);
  const tabs = await page.$$(".tl-panel-tab"); await tabs.at(-1).click(); await sleep(150);
  eq("panel: the backup button says what it is", await L("q", ".tl-panel-export"), [EN ? "Export discussions" : "导出讨论记录"]);
  eq("panel foot: where they are kept", (await L("q", ".tl-past-foot"))[0].startsWith(EN ? "Kept on this device" : "记录保存在：这台设备"), true);
  await page.hover(".tl-panel-export"); await sleep(100);
  await page.shot("");
  await page.click(".tl-panel-export"); await sleep(200);
  const n = await L("notices");
  eq("panel: export writes one backup file", /TeX Lantern\/(讨论备份|Discussion backups)\//.test(n.at(-1) ?? ""), true);
  await page.close();
}
{ // import with differences: the modal
  const { page, L } = await open(); await seed(L);
  eq("import: asks when some differ", await L("importDemo"), "asked");
  await sleep(150);
  const m = await L("modal");
  eq("import modal: title", m?.title, EN ? "Import discussions from a backup" : "从备份导入讨论");
  eq("import modal: one row per different discussion, keep mine by default", await page.evaluate(() => [...document.querySelectorAll(".tl-import-pick")].map(s => s.value)), ["mine", "mine"]);
  await page.shot("");
  const before = await L("hist");
  await page.select(".tl-import-pick", "both");
  await page.evaluate(() => [...document.querySelectorAll(".modal button")].find(b => b.classList.contains("mod-cta")).click()); await sleep(150);
  const after = await L("hist");
  eq("import: one new + one kept both → two more; nothing replaced", [after.length - before.length, after.filter(h => h.key.endsWith("-copy")).length], [2, 1]);
  eq("import: the notice says what came in and what was skipped", (await L("notices")).at(-1), EN ? "2 discussions imported from the backup; 1 identical to yours, skipped" : "从备份导入了 2 段讨论，1 段和你这里的一模一样，已跳过");
  await page.close();
}
{ // three on one line: one lantern with a number; a click lists them
  const { page, L } = await open();
  await L("set", doc); await sleep(120);
  const e = doc.indexOf(A[1]) + A[1].length;
  const qs = EN ? ["Why squeeze?", "Give an example", "Is it needed?"] : ["为什么要夹逼", "举个例子", "一定要两边吗"];
  for (let i = 0; i < 3; i++) await L("ask", e - i * 3, qs[i], true);
  for (const q of (EN ? ["Why squeeze?", "Give an example"] : ["为什么要夹逼", "举个例子"])) await L("ok", q, EN ? "Answer." : "回答。");
  await L("cur", 0); await sleep(150);
  eq("group: one lantern with 3", [await L("q", ".tl-lamp-at.is-group .tl-lamp-n"), (await L("q", ".cm-content .tl-lamp-at")).length], [["3"], 1]);
  await page.shot("");
  const at = await L("at", ".tl-lamp-at.is-group");
  await page.mouse.click(at[0], at[1]); await sleep(150);
  eq("group: the click lists the three", (await L("q", ".menu-item")).length, 3);
  await page.shot("");
  await page.evaluate(() => document.querySelectorAll(".menu-item")[1].click()); await sleep(200);
  eq("group: an item opens that discussion", await L("open"), 1);
  await page.close();
}
{ // the content of a clash
  const { page, L } = await open(); await seed(L);
  await L("importDemo"); await sleep(150);
  await page.evaluate(() => document.querySelector(".tl-import-look").click()); await sleep(150);
  eq("import: show content lists both sides round by round", await page.evaluate(() => [...document.querySelectorAll(".tl-import-side-col")].map(c => c.querySelectorAll(".tl-import-round").length)), [1, 2]);
  eq("import: summary as three lines", (await L("q", ".tl-import-sum li")).length, 3);
  await page.shot("");
  await page.close();
}
{ // S6: tidy old requests (preview first, never sends)
  const { page, L } = await open();
  const old = EN ? "# Notes\n\nThe squeeze theorem finds limits.\n\n;;;why does squeezing work\n\nNext paragraph.\n;;give an example of the squeeze theorem\n> ;;;this is a syntax example\nend" : "# 笔记\n\n夹逼定理可以用来求极限。\n\n;;;夹逼为什么成立\n\n下一段。\n;;举一个夹逼定理的例子\n> ;;;这是一个语法示例\nend";
  const marks = await L("oldDemo", old, EN ? ";;;why does squeezing work" : ";;;夹逼为什么成立", EN ? "Because both sides meet." : "因为两边的极限相同。");
  eq("S6: the old line's discussion is back on its line", marks, 1);
  await L("tidy"); await sleep(150);
  eq("S6: defaults per row (discussion → discussion, question → keep text, unsure → unticked)", await page.evaluate(() => [...document.querySelectorAll(".tl-old-row")].map(r => [r.querySelector("input").checked, r.querySelector("select").value, !!r.querySelector(".tl-old-unsure")])), [[true, "talk", false], [true, "strip", false], [false, "strip", true]]);
  await page.shot("");
  await page.evaluate(() => [...document.querySelectorAll(".modal button")].find(b => b.classList.contains("mod-cta")).click()); await sleep(200);
  eq("S6: discussion line out, question kept as text, the unsure one as it was", await L("doc"), EN ? "# Notes\n\nThe squeeze theorem finds limits.\n\nNext paragraph.\ngive an example of the squeeze theorem\n> ;;;this is a syntax example\nend" : "# 笔记\n\n夹逼定理可以用来求极限。\n\n下一段。\n举一个夹逼定理的例子\n> ;;;这是一个语法示例\nend");
  eq("S6: its lantern at the end of the paragraph above; nothing sent", [(await L("dots")).map(d => d.kind), (await L("sentAll")).length], [["tl-lamp is-fresh"], 0]);
  await page.shot("");
  await page.close();
}
{ // settings rows
  const { page, L } = await open(); await seed(L);
  eq("settings: the backup row is there", await L("settings", EN ? "Back up discussions" : "备份讨论记录"), true);
  await page.evaluate(() => document.querySelector(".tl-shot-settings").scrollBy(0, -170)); await sleep(100);
  await page.shot("");
  await page.close();
}
await finish();
