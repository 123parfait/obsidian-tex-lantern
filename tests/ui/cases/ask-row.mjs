// The row of words under the request box: 笔记范围 range, thinking, 发送预览, and what is really sent.
// variants: zh en
import { start } from "../kit.mjs";
const { page, L, sleep, eq, EN, finish } = await start("plugin", { width: 790, height: 560 });
await page.evaluate(() => { document.getElementById("ed").style.height = "530px"; });
await L("aiOn");
const doc = "# 第一章 极限与连续\n\n开头一段，离这里很远。\n\n## 夹逼定理\n\n夹逼定理可以用来求某些不好直接算的极限。\n\n";
await L("set", doc); await sleep(100);
await page.keyboard.type(";;;"); await sleep(150);
eq("request open with the row under it", [(await L("q", ".tl-askbox-ref")).length, (await L("q", ".tl-askbox-think"))[0], (await L("q", ".tl-askbox-sent")).length], [1, EN ? "Thinking · Auto ⌄" : "思考 · 自动 ⌄", 1]);
await page.keyboard.type("为什么成立"); await sleep(80);
const ref0 = (await L("q", ".tl-askbox-ref"))[0];
eq("auto label: 笔记范围：自动（先这一篇）", ref0, EN ? "Notes: auto (this note first) ⌄" : "笔记范围：自动（先这一篇） ⌄");
await page.keyboard.down("Alt"); await page.keyboard.press("ArrowDown"); await page.keyboard.up("Alt"); await sleep(80);
const rows = await page.evaluate(() => [...document.querySelectorAll(".menu .menu-item")].map(e => e.textContent));
eq("Alt+↓: the 笔记范围 menu alone (4 ranges, 先问我 / 不用问, + the AI-off words, no thinking in it), auto ticked", [rows.length, rows[0].startsWith("✓")], [9, true]);
await page.shot("scope-menu");
await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await sleep(80);
const ref1 = (await L("q", ".tl-askbox-ref"))[0];
eq("↓↓ Enter = 这个文件夹: label says so, menu closed, text kept", [ref1.includes(EN ? "this folder" : "这个文件夹"), (await page.evaluate(() => document.querySelectorAll(".menu").length)), (await page.evaluate(() => document.querySelector(".tl-askbox-input")?.value))], [true, 0, "为什么成立"]);
await page.mouse.click(...(await L("at", ".tl-askbox-think"))); await sleep(60);
const tm = await page.evaluate(() => [...document.querySelectorAll(".menu .menu-item")].map(e => e.textContent));
eq("click 思考: a menu opens (自动 / 快 / 深入), 自动 ticked, with what it does", tm, EN ? ["✓ Autoquick for small wording, translation or one word; deep for the rest", "Quick", "Deep"] : ["✓ 自动改几个字、翻译、问一个词用快，其余深入", "快", "深入"]);
await page.shot("think-menu");
await page.evaluate(() => document.querySelectorAll(".menu .menu-item")[1].dispatchEvent(new MouseEvent("click", { bubbles: true }))); await sleep(60);
eq("…快 chosen, the request still open", [(await L("q", ".tl-askbox-think"))[0], !!(await page.evaluate(() => document.querySelector(".tl-askbox-input")))], [EN ? "Thinking · Quick ⌄" : "思考 · 快 ⌄", true]);
await page.mouse.click(...(await L("at", ".tl-askbox-sent"))); await sleep(80);
const m = await L("modal");
eq("发送预览: this whole note is in", [!!m?.pre, m?.pre?.includes("夹逼定理可以用来"), m?.pre?.includes("开头一段"), m?.pre?.includes("为什么成立")], [true, true, true, true]);
await page.shot("sent");
await L("closeModal"); await sleep(80);
eq("closing it: request still open with its text, keys back in it", [(await L("focusIn")).includes("tl-askbox-input"), (await page.evaluate(() => document.querySelector(".tl-askbox-input")?.value))], [true, "为什么成立"]);
await page.focus(".tl-askbox-input");
await page.keyboard.press("Enter"); await sleep(150);
const all = await L("sentAll");
eq("Enter sends exactly what was shown", [all.length, all[0] === m?.pre], [1, true]);
await page.shot("after");
// A narrow note (user 12-27: 「页面收窄的话，enter 就在下面了」): one line, 发送 and × whole at its right end, the rest gives way
{
  await L("set", doc); await sleep(100); await page.keyboard.type(";;;"); await sleep(150); await page.keyboard.type("为什么成立"); await sleep(80);
  const row = () => page.evaluate(() => { const r = document.querySelector(".tl-askbox-ctl"), b = r.getBoundingClientRect(), of = s => r.querySelector(s).getBoundingClientRect(); return { line: Math.round(b.height) < 30 && Math.abs(of(".tl-askbox-go").top - of(".tl-askbox-kind").top) < 4, go: of(".tl-askbox-go").width > 0, end: of(".tl-askbox-x").right <= b.right + 1 && of(".tl-askbox-go").right <= of(".tl-askbox-x").left + 1 }; });
  const width = async w => { await page.evaluate(w => { document.getElementById("ed").style.width = w; }, w); await sleep(250); }, fine = { line: true, go: true, end: true };
  for (const w of [560, 400, 300, 220, 170]) { await width(w + "px"); eq(`${w} px wide: one line, 发送 and × at its end`, await row(), fine); await page.shot("narrow-" + w); }
  await page.click(".tl-askbox-more"); await sleep(150);
  const under = await page.evaluate(() => [...document.querySelectorAll(".menu .menu-item")].map(e => e.textContent));
  eq("what gave way is under ···: 笔记范围, 思考, 发送预览", (EN ? ["Notes · ", "Thinking · ", "Preview"] : ["笔记范围 · ", "思考 · ", "发送预览"]).map(x => under.some(y => y.includes(x))), [true, true, true]);
  await page.keyboard.press("Escape"); await sleep(100);
  await width("260px"); await page.evaluate(() => { document.activeElement.blur(); }); await sleep(100); await L("cur", 3); await sleep(300);
  eq("the cursor somewhere else: 还没发 does not push them out", [await row(), (await L("q", ".tl-askbox-back")).length], [fine, 1]);
  await page.shot("narrow-away"); await width("");
}
await finish();
