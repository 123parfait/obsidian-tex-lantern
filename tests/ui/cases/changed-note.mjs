// A note an answer rests on was changed after the answer came (user 12-26): a ;; answer that shows says so
// by itself, and no way in puts the old answer into the note before you chose. Nothing is asked
// of AI again by itself. And with no AI set up, ;; on selected words opens the request box and leaves the words alone;
// while that box is open, the bar over the selection stays away.
// variants: zh en dark
import { giveFound, start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, finish } = await start("plugin", { width: 820, height: 640 });
const H = "手冲三次，萃取率 19.8%、20.1%、20.4%。", NEW = "手冲三次，萃取率 21.8%、22.1%、22.4%。", doc = "冲煮小结\n\n";
const vault = text => L("vault", [{ path: "手冲记录.md", text: "# 3 月测试\n\n" + text, headings: ["3 月测试"] }]);
const OLD = EN ? "was changed" : "原文改过了";
const quick = async () => (await L("q", ".tl-ans-line")).join("");
const sent = async () => (await L("sentAll")).length;
const reset = async () => { await vault(H); await L("set", doc); await sleep(100); await page.focus(".cm-content"); await L("cur", await L("len")); };
const change = async () => { await vault(NEW); await L("changedNote"); await sleep(400); };
const button = i => page.evaluate(i => { document.querySelectorAll(".modal-button-container button")[i].click(); }, i);
/** AI's answer, with the sentence it rests on under the number that note had in the newest prompt. */
const answer = async (q, text) => { const n = /\[(\d+)\] the note "手冲记录"/.exec((await L("sentAll")).at(-1))?.[1]; await L("ok", q, `${text}<src n="${n}">${H}</src>`); await sleep(400); };
await L("aiOn"); await reset();

// ;; the gray answer
await page.keyboard.type(";;"); await sleep(200); await page.keyboard.type("手冲 萃取率多少"); await sleep(900); await giveFound(page); await page.keyboard.press("Enter"); await sleep(500);
await answer("手冲 萃取率多少", "第一次的萃取率是 19.8%。");
await L("cur", await L("len")); await sleep(300);
eq(";; nothing wrong: only the keys", (await quick()).replace(/\s/g, ""), EN ? "TabuseitEscleaveit" : "Tab用Esc不要");
await change();
ok("…changed: said by itself", (await quick()).includes(OLD), await quick());
await page.shot("1-line");
const before = await L("doc"), n = await sent();
await page.keyboard.press("Tab"); await sleep(400);
const m = await L("modal");
eq("Tab: asks first, nothing written, nothing sent", [m?.title, await L("doc") === before, await sent() - n], [EN ? "The note was changed" : "原文改过了", true, 0]);
ok("…with the sentence it rested on", m?.text.includes(H), m?.text);
eq("…the two choices, 重算 has the focus", [await L("q", ".modal-button-container button"), await page.evaluate(() => document.activeElement.textContent)],
  EN ? [["Put the old answer in", "Ask again on the new text"], "Ask again on the new text"] : [["仍插入旧答案", "按新内容重算"], "按新内容重算"]);
await page.shot("2-choice");
await page.keyboard.press("Escape"); await sleep(300);
eq("Esc: neither", [await L("modal"), await L("doc") === before, await sent() - n], [null, true, 0]);
await page.focus(".cm-content"); await L("cur", await L("len")); await sleep(300);
await page.keyboard.press("Tab"); await sleep(400); await button(1); await sleep(600);
eq("按新内容重算: one request, with the text as it is now", [await sent() - n, (await L("sentAll")).at(-1).includes(NEW), (await L("sentAll")).at(-1).includes("19.8%")], [1, true, false]);
eq("…nothing written meanwhile", await L("doc"), before);

// …and 仍插入旧答案
await reset(); await page.keyboard.type(";;"); await sleep(200); await page.keyboard.type("手冲 萃取率再写一次"); await sleep(900); await giveFound(page); await page.keyboard.press("Enter"); await sleep(500);
await answer("手冲 萃取率再写一次", "第一次的萃取率是 19.8%。"); await L("cur", await L("len")); await sleep(300); await change();
const n1 = await sent();
await page.keyboard.press("Tab"); await sleep(400); await button(0); await sleep(300);
eq("仍插入旧答案: written as it was, nothing sent", [(await L("doc")).includes("第一次的萃取率是 19.8%。"), await sent() - n1, await L("modal")], [true, 0, null]);

// ;;; the discussion's own button
await reset(); await page.keyboard.type(";;;"); await sleep(200); await page.keyboard.type("手冲 萃取率稳不稳"); await sleep(900); await giveFound(page); await page.keyboard.press("Enter"); await sleep(500);
await answer("手冲 萃取率稳不稳", "三次很接近。");
await L("show", "all"); await sleep(200); if (!(await page.$(".tl-talk.is-open"))) await page.mouse.click(...(await L("dots")).at(-1).xy); // it stays open while you wait
await sleep(500);
await change();
const was = await L("doc"), n2 = await sent();
await page.mouse.click(...(await L("at", ".tl-talk-insert"))); await sleep(400);
eq(";;; 放入笔记: asks first too", [!!(await L("modal")), await L("doc") === was, await sent() - n2], [true, true, 0]);
await button(0); await sleep(300);
ok("…仍插入旧答案 puts it in", (await L("doc")).includes("三次很接近。"));

// No AI set up: selected words stay, the box opens over them and says where to set AI up
const words = "原句保留，原句保留。";
for (const sign of [";", "；"]) {
  await L("noAi"); await L("set", words + "\n下一行。"); await sleep(100); await page.focus(".cm-content");
  await L("cur", 0); await page.keyboard.down("Shift"); await page.keyboard.press("End"); await page.keyboard.up("Shift"); await sleep(400);
  await page.keyboard.type(sign); await page.keyboard.type(sign); await sleep(400);
  eq(`no AI, ${sign}${sign} on selected words: the words stay, the box is open`, [await L("doc"), (await L("q", ".tl-askbox-input")).length > 0], [words + "\n下一行。", true]);
  eq("…no bar over the selection meanwhile", (await L("q", ".tl-selbar")).length, 0);
  if (sign === ";") await page.shot("3-no-ai");
}
await finish();
