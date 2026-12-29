// 0.5.5 灯笺 ⑪ · AI asks back with answers to choose from: a click, a number, or your own words.
// variants: zh en dark phone
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, PHONE, finish } = await start("plugin", { width: 860, height: 620 });
const q = "定一个读书计划", raw = "<ask>多久写一次小结？<option>每天写</option><option>每周写一次</option><option>读完一章再写</option></ask>";
const prompts = async () => (await L("sentAll")).length, last = async () => (await L("sentAll")).at(-1);
for (const deep of [true, false]) {
  const how = deep ? ";;;" : ";;", note = "# 计划\n\n前面一段。\n\n后面一段。", at = note.indexOf("前面一段。") + 5;
  await L("set", note); await sleep(100);
  const before = await prompts();
  await L("ask", at, q, deep); await sleep(150);
  await page.evaluate(([n, t]) => window.lab.okAt(n, t), [before, raw]); await sleep(300);
  await page.mouse.click(...(await L("dots")).at(-1).xy); await sleep(300);
  eq(`${how}: three answers and your own words, in the box`, await L("q", "button.tl-option"), ["1每天写", "2每周写一次", "3读完一章再写", EN ? "Say it yourself…" : "自己说……"]);
  eq(`${how}: nothing in the note`, await L("doc"), note);
  await page.shot(deep ? "1-asks" : "4-quick");
  await page.mouse.click(...await L("at", "button.tl-option", 3)); await sleep(100);
  ok(`${how}: 自己说 goes to the line`, (await L("focusIn")).includes("tl-talk-input"));
  if (deep) await page.mouse.click(...await L("at", "button.tl-option", 1));
  else { await page.evaluate(() => document.querySelector(".tl-talk-body").focus()); await page.keyboard.press("2"); }
  await sleep(250);
  eq(`${how}: sent once, with that answer`, [await prompts() - before, (await last()).includes("Their reply: 每周写一次")], [2, true]);
  eq(`${how}: it is marked, the others cannot be clicked`, await page.evaluate(() => [...document.querySelectorAll("button.tl-option")].map(b => [b.classList.contains("is-on"), b.disabled])), [[false, true], [true, true], [false, true]]);
  ok(`${how}: says what it goes on with`, (await L("q", ".tl-talk-wait")).join("").includes(EN ? "Writing with “每周写一次”" : "正在按「每周写一次」写"), await L("q", ".tl-talk-wait"));
  await page.shot(deep ? "2-picked" : "5-quick-picked");
  await page.evaluate(([n, t]) => window.lab.okAt(n, t), [before + 1, "每周日晚上写一次小结。"]); await sleep(300);
  eq(`${how}: answered: no buttons left`, await L("q", "button.tl-option"), []);
  if (deep) await page.shot("3-answered");
}
// Tab at the question, then a number: chosen, never typed into the note (real Obsidian, 12-25)
if (!PHONE) {
  const note = "# 计划\n\n前面一段。\n\n", before = await prompts();
  await L("set", note); await L("cur", note.length); await L("ask", note.length, q, false); await sleep(150);
  await page.evaluate(([n, t]) => window.lab.okAt(n, t), [before, raw]); await sleep(250);
  await L("cur", note.length); await page.evaluate(() => document.querySelector(".cm-content").focus()); await sleep(100);
  await page.keyboard.press("Tab"); await sleep(200); await page.keyboard.press("3"); await sleep(250);
  eq("Tab, 3: that answer goes, the note is as it was", [await prompts() - before, (await last()).includes("Their reply: 读完一章再写"), await L("doc")], [2, true, note]);
  // With the arrows, as everywhere: ↑ from the empty line, ↑ ↓ from one to the other, Enter does it, Esc back to the line
  const n2 = await prompts(), k = async (...keys) => { for (const x of keys) { await page.keyboard.press(x); await sleep(60); } }, on = () => page.evaluate(() => document.activeElement.textContent || document.activeElement.className);
  await L("set", note); await L("ask", 4, q, true); await sleep(150);
  await page.evaluate(([n, t]) => window.lab.okAt(n, t), [n2, raw]); await sleep(300);
  await page.mouse.click(...(await L("dots"))[0].xy); await sleep(300);
  await page.evaluate(() => document.querySelector(".tl-talk-input").focus()); await page.keyboard.type("?"); await sleep(150);
  const keys = (await L("q", ".tl-keytable")).join("");
  ok("? says how to choose, and nothing about sentences that are not there", keys.includes(EN ? "choose one of its answers" : "选一个 AI 给的答案") && !keys.includes(EN ? "pick sentences" : "挑句子"), keys);
  await page.shot("6-keys"); await k("Escape", "ArrowUp");
  eq("↑: the first answer", await on(), "1每天写");
  await k("ArrowDown", "ArrowDown", "ArrowUp"); eq("↓ ↓ ↑: the second", await on(), "2每周写一次");
  await k("Escape"); ok("Esc: the line", (await on()).includes("tl-talk-input"), await on());
  await k("ArrowUp", "ArrowDown", "Enter"); await sleep(250);
  eq("Enter: sent once with that answer, the keys are in the line", [await prompts() - n2, (await last()).includes("Their reply: 每周写一次"), (await on()).includes("tl-talk-input"), await L("doc")], [2, true, true, note]);
}
await finish();
