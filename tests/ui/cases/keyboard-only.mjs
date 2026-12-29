// The whole way without a mouse (user 12-26: 「对于全键盘用户怎么办」, and no extra keys): the arrows move, Enter does it,
// Esc goes back, Delete takes away. Notes that could go along, back into a question left open, what AI asks for, the ?
// table, deleting a discussion from its box and from the list.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, EN, finish } = await start("plugin", { width: 860, height: 640 });
await page.evaluate(() => { document.getElementById("ed").style.height = "610px"; });
await L("aiOn");
await L("vault", [
  { path: "手冲记录.md", text: "# 3 月测试\n\n手冲三次，萃取率 19.8%、20.1%、20.4%。", headings: ["3 月测试"] },
  { path: "旧笔记/法压壶记录.md", text: "# 4 月测试\n\n法压壶四分钟，萃取率 18.6%。", headings: ["4 月测试"] },
]);
const doc = "# 冲煮小结\n\n这个月试了两种方法。\n\n", press = async (k, ms = 90) => { await page.keyboard.press(k); await sleep(ms); };
const lantern = async () => { await page.keyboard.down("Alt"); await page.keyboard.press("/"); await page.keyboard.up("Alt"); await sleep(250); };
const at = s => L("focusIn").then(f => f.includes(s)), chips = () => L("q", ".tl-found-chip"), on = async () => (await chips()).filter(c => c.startsWith("✓")).length;
const shown = s => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length && getComputedStyle(e).visibility === "visible").map(e => e.textContent), s);
const modal = () => page.evaluate(() => { const m = document.querySelector(".modal"); return m && { title: m.querySelector(".modal-title").textContent, on: document.activeElement?.textContent }; });
const NO = EN ? "Cancel" : "取消", DEL = EN ? "Delete" : "删除";

// ── the notes that could go along
await L("set", doc); await sleep(100);
await page.keyboard.type(";;;"); await sleep(150);
await page.keyboard.type("手冲和法压的萃取率差多少"); await sleep(900);
eq("two notes offered, the way to them said beside them", [(await chips()).length, await shown(".tl-askbox-found .tl-keyto"), await shown(".tl-askbox-found .tl-keyon")], [2, [EN ? "press ↓ to choose" : "按 ↓ 键选"], []]);
await press("ArrowDown");
eq("↓ at the end of the question: onto the first; now what works here", [await at("tl-found-chip"), await shown(".tl-askbox-found .tl-keyon")], [true, [EN ? "Enter: do it · Esc: back" : "回车 选它 · Esc 回去"]]);
await page.shot("1-chips");
await press("Enter"); eq("Enter: it goes along, nothing sent", [await on(), (await L("sentAll")).length], [1, 0]);
await press("ArrowRight"); await press("ArrowRight"); eq("→ →: 以后都不用问 can be reached, no further", [await at("tl-found-never"), (await press("ArrowRight"), await at("tl-found-never"))], [true, true]);
await press("ArrowLeft"); await press("Enter"); eq("the second too", await on(), 2);
await press("Delete"); eq("Delete: not that one", [await on(), await at("tl-found-chip")], [1, true]);
await press("Delete"); eq("Delete on one that does not go: nothing", await on(), 1);
await press("ArrowUp"); eq("↑: back in the question", await at("tl-askbox-input"), true);
await press("ArrowDown"); await press("Escape"); eq("Esc: back in the question too, the request stays", [await at("tl-askbox-input"), (await L("q", ".tl-askbox")).length === 1], [true, true]);

// ── left open, and back
await page.mouse.click(...(await L("at", ".cm-line", 0))); await sleep(300);
eq("a click elsewhere: it waits, and says the key back", [await shown(".tl-askbox-back"), await at("cm-content")], [[EN ? "Not sent · Alt+/ to go on" : "还没发 · Alt+/ 回来写"], true]);
await page.shot("2-waits");
await lantern();
eq("the lantern key: back in it, one note still chosen, the words under it gone", [await at("tl-askbox-input"), await on(), await shown(".tl-askbox-back")], [true, 1, []]);
await press("Enter", 300);
eq("Enter: sent with the one note", (await L("sentAll")).map(p => [p.includes("19.8%"), p.includes("18.6%")].filter(Boolean).length), [1]);

// ── what AI asks for
await L("ok", "手冲和法压的萃取率差多少", "<need>法压壶 萃取率</need>"); await sleep(600);
await L("cur", (await L("doc")).length); await sleep(100); await lantern();
eq("the lantern key at the discussion: into its line", await at("tl-talk-input"), true);
eq("the way to what AI asks for is said in the line", await page.evaluate(() => document.activeElement.placeholder), EN ? "Tell AI more… (↑ to choose above)" : "补充信息…（↑ 选上面的）");
await press("?", 200);
const table = () => shown(".tl-talk-ask .tl-keytable kbd");
eq("?: only the keys that work here", await table(), ["Enter", "Shift+Enter", "Esc", "↑", "Delete", "Alt+↓", ...((await table()).includes("[[") ? ["[["] : [])]);
await page.shot("3-keys-need");
await press("?"); eq("? again: gone", await table(), []);
await press("ArrowUp"); eq("↑: onto its first button", await at("tl-found-chip"), true);
await page.shot("4-need");
await press("ArrowRight"); await press("ArrowRight"); eq("→ →: 不带，直接答", await page.evaluate(() => document.activeElement.textContent), EN ? "Answer without it" : "不带，直接答");
await press("Escape"); eq("Esc: back in the line, nothing sent", [await at("tl-talk-input"), (await L("sentAll")).length], [true, 1]);
await press("ArrowUp"); await press("Enter", 500);
eq("↑ Enter: asked again with that note, the keys in the line", [(await L("sentAll")).length, (await L("sentAll")).at(-1).includes("18.6%"), await at("tl-talk-input")], [2, true, true]);
await L("ok", "You said you lacked: 法压壶", "手冲三次都比法压壶高。口感也更清爽。\n\n想再确认，可以同一天各冲一次。"); await sleep(400);

// ── the ? table with an answer there, and while picking
eq("one or two keys under the line, never a list", (await shown(".tl-talk-keys")).every(t => t.split("·").length <= 2), true);
await press("?", 200);
eq("? with an answer: ↑ picks, Tab puts in", [(await table()).includes("Tab"), await shown(".tl-talk-ask .tl-keyhead")], [true, EN ? ["With this line empty", "Also"] : ["这一行空着时", "其他"]]);
await page.shot("5-keys-ask");
await press("Escape"); eq("Esc: the table first", [await table(), await at("tl-talk-input")], [[], true]);
await press("ArrowUp"); await sleep(150);
eq("↑: in the answer, two keys and where all of them are", await shown(".tl-talk-roundkeys"), [EN ? "Enter keep · Tab put in · ? all keys" : "Enter 收下 · Tab 写入 · ? 全部按键"]);
await press("?", 200); await page.shot("6-keys-pick");
eq("? there: its own table", (await shown(".tl-talk-roundkeys kbd")).slice(0, 4), ["← →", "↑ ↓", "Enter", "Tab"]);
await press("?");
const spill = await page.evaluate(() => [...document.querySelectorAll(".tl-keygroup > kbd")].some(k => k.getBoundingClientRect().right > k.nextElementSibling.getBoundingClientRect().left)); eq("no key runs into its words", spill, false);

// ── deleting: from the answers, and from the line
const note = await L("doc");
await press("Enter"); await press("Delete");
eq("Delete on a sentence kept: only let go", [await modal(), (await shown(".tl-talk-s.is-kept")).length], [null, 0]);
await press("Delete", 200); eq("Delete: asked first, 取消 has the keys", await modal(), { title: EN ? "Delete this discussion?" : "删除这个讨论？", on: NO });
await press("ArrowLeft"); const l = (await modal()).on; await press("ArrowRight"); const r = (await modal()).on;
eq("← →: from one button to the other", [l, r].sort(), [NO, DEL].sort());
await press("Escape", 200); eq("Esc: nothing gone, back in the discussion", [await modal(), await at("tl-talk-body"), (await L("dots")).length], [null, true, 1]);
await press("Escape"); await page.keyboard.type("x"); await press("Delete"); eq("in a line with words Delete is the text's", await modal(), null);
await press("Backspace"); await press("Delete", 200); eq("…in the empty line it asks", (await modal())?.on, NO);
await press("Escape", 200); eq("…Esc: back in the line", await at("tl-talk-input"), true);
await press("Escape", 150);
await L("past", true); await sleep(250);
if (!(await at("tl-past-list"))) await press("l", 200); // the columns showed: L = all of them, as a list
for (let i = 0; i < 3 && !(await L("pastRows")).some(x => x.includes("⋯")); i++) await press("Tab", 150);
await press("ArrowRight"); await press("ArrowRight");
eq("the list: → → goes through what can be done with it", (await shown(".tl-past-act.is-at")).length, 1);
await page.shot("7-list");
await press("Escape"); await press("Delete", 200); eq("Delete there asks too", (await modal())?.on, NO);
await press("ArrowLeft"); if ((await modal()).on === NO) await press("ArrowRight"); await press("Enter", 250);
eq("Enter on 删除: gone, not a letter of the note changed; the tabs count anew", [await modal(), (await L("dots")).length, await L("doc"), (await L("pastTabs")).map(t => t.slice(-1))], [null, 0, note, ["0", "0", "0"]]);


// ── the first question failed: into what it says, Enter tries again, Delete asks
await press("Escape"); await L("set", doc); await sleep(100); await page.keyboard.type(";;;"); await sleep(150); await page.keyboard.type("为什么天是蓝的"); await press("Enter", 300);
await L("no", "为什么天是蓝的"); await sleep(400); await L("cur", (await L("doc")).length); await sleep(100); await lantern();
eq("a first question that failed: the lantern key goes into it, its keys said", [await at("tl-talk-body"), await shown(".tl-talk-held .tl-keyon")], [true, [EN ? "Enter: try again · Esc: back to the note" : "Enter 重试 · Esc 回正文"]]);
await page.shot("8-failed");
await press("Delete", 200); eq("Delete asks there too", (await modal())?.on, NO); await press("Escape", 200);
const n = (await L("sentAll")).length; await press("Enter", 400);
eq("Enter: asked again, the keys in the line", [(await L("sentAll")).length, await at("tl-talk-input")], [n + 1, true]);
await finish();
