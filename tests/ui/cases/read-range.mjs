// 「会读：…▾」 (user 12-22): menu of four ranges, passages found on this computer listed under the request (×), what
// goes in 发送预览 and in the prompt, and 「读了：…」 under the answer.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, EN, DARK, finish } = await start("plugin", { width: 860, height: 600 });
await page.evaluate(() => { document.getElementById("ed").style.height = "570px"; });
await L("aiOn");
await L("vault", [
  { path: "手冲记录.md", text: "# 3 月测试\n\n手冲三次，萃取率 19.8%、20.1%、20.4%。", headings: ["3 月测试"] },
  { path: "旧笔记/法压壶记录.md", text: "# 4 月测试\n\n法压壶四分钟，萃取率 18.6%。", headings: ["4 月测试"] },
  { path: "私人/日记.md", text: "# 周末\n\n手冲 法压 萃取率 都试了。", headings: ["周末"] },
]);
await L("setting", "aiOffPaths", ["私人"]);
const doc = "# 冲煮小结\n\n这个月试了两种方法。\n\n";
await L("set", doc); await sleep(100);
await page.keyboard.type(";;"); await sleep(150);
eq("the row says 会读：这一篇 by default", (await L("q", ".tl-askbox-ref"))[0], EN ? "Reads: this note ⌄" : "会读：这一篇 ⌄");
await page.keyboard.type("把手冲和法压的萃取率做成对比表"); await sleep(900);
const rows = () => L("q", ".tl-askbox-found-row .tl-askbox-found-name");
eq("自动: the two passages found, never the AI-off folder", (await rows()).sort(), ["《手冲记录》 › 3 月测试", "《法压壶记录》 › 4 月测试"].sort());
eq("…the row counts them", (await L("q", ".tl-askbox-ref"))[0], EN ? "Reads: this note + 2 passages ⌄" : "会读：这一篇 + 2 段 ⌄");
eq("…where each is, and the words marked", [(await L("q", ".tl-askbox-found-where")).sort(), (await L("q", ".tl-askbox-found-snip mark")).length > 0], [EN ? ["folder “旧笔记”", "same folder"] : ["同一个文件夹", "文件夹「旧笔记」"], true]);
await page.shot("1-found");
// × takes one out
const xi = await page.evaluate(() => [...document.querySelectorAll(".tl-askbox-found-row")].findIndex(r => r.textContent.includes("法压壶")));
await page.mouse.click(...(await L("at", ".tl-askbox-found-x", xi))); await sleep(150);
eq("×: that one does not go", [await rows(), (await L("q", ".tl-askbox-ref"))[0]], [["《手冲记录》 › 3 月测试"], EN ? "Reads: this note + 1 passage ⌄" : "会读：这一篇 + 1 段 ⌄"]);
eq("…the cursor stays in the question", (await L("focusIn")).includes("tl-askbox-input"), true);
// the menu: four ranges, each with a word, and the line on AI-off folders
await page.keyboard.down("Alt"); await page.keyboard.press("ArrowDown"); await page.keyboard.up("Alt"); await sleep(100);
const menu = await page.evaluate(() => [...document.querySelectorAll(".menu .menu-item")].map(e => e.textContent));
eq("Alt+↓: 自动 / 这一篇 / 这个文件夹 / 整个笔记库, a line, the AI-off words", menu.length, 6);
eq("…auto ticked, the vault counted without the AI-off folder", [menu[0].startsWith("✓"), menu[3].includes(EN ? "3 notes" : "3 篇")], [true, true]);
await page.shot("2-menu");
await page.keyboard.press("Escape"); await sleep(100);
// 发送预览
await page.mouse.click(...(await L("at", ".tl-askbox-sent"))); await sleep(150);
const m = await L("modal");
eq("发送预览: the passage listed, and in the text; the one taken out not", [m?.text.includes("手冲记录"), m?.pre?.includes("19.8%"), m?.pre?.includes("18.6%")], [true, true, false]);
await page.shot("3-sent");
await L("closeModal"); await sleep(100);
await page.focus(".tl-askbox-input");
await page.keyboard.press("Enter"); await sleep(200);
const all = await L("sentAll");
eq("sent: this note and the passage kept", [all.length, all[0]?.includes("这个月试了两种方法"), all[0]?.includes("19.8%"), all[0]?.includes("18.6%")], [1, true, true, false]);
// 这一篇: nothing looked for
await L("set", doc); await sleep(100);
await page.keyboard.type(";;"); await sleep(150);
await page.keyboard.down("Alt"); await page.keyboard.press("ArrowDown"); await page.keyboard.up("Alt"); await sleep(80);
await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await sleep(80);
await page.focus(".tl-askbox-input");
await page.keyboard.type("把手冲和法压的萃取率做成对比表"); await sleep(900);
eq("这一篇: nothing from other notes", [await rows(), (await L("q", ".tl-askbox-ref"))[0]], [[], EN ? "Reads: this note ⌄" : "会读：这一篇 ⌄"]);
await page.keyboard.press("Escape"); await sleep(100);
// sent at once after typing: looked for first, then sent with what was found
await L("set", doc); await sleep(100);
await page.keyboard.type(";;"); await sleep(150);
await page.keyboard.type("列出手冲 法压 萃取率"); await page.keyboard.press("Enter"); await sleep(600);
const all2 = await L("sentAll");
eq("Enter right after typing: looked in the notes first, both passages went", [all2.length, all2[1]?.includes("19.8%"), all2[1]?.includes("18.6%")], [2, true, true]);
// a quick answer (gray text, Tab takes it) says what it read in its card
await L("ok", "列出手冲 法压 萃取率", "| 方法 | 萃取率 |\n|---|---|\n| 手冲 | 20.1% |\n| 法压壶 | 18.6% |"); await sleep(300);
await L("cur", (await L("doc")).length); await sleep(400);
eq("quick answer: its card says which notes its numbers are from", (await L("q", ".tl-src-quick")).map(t => [t.startsWith(EN ? "✓Same as in the notes" : "✓和原文一致"), t.includes("《手冲记录》"), t.includes("《法压壶记录》")]), [[true, true, true]]);
await page.shot("4-quick");
await page.keyboard.press("Escape"); await sleep(100);
// a discussion: 「读了：…」 under its answer, each one opens that note there
await L("set", doc); await sleep(100);
await page.keyboard.type(";;;"); await sleep(150);
await page.keyboard.type("比较手冲 法压 萃取率"); await page.keyboard.press("Enter"); await sleep(600);
await L("ok", "比较手冲 法压 萃取率", "手冲更高一点。"); await sleep(300);
const d = (await L("dots")).find(x => /比较手冲/.test(x.say ?? ""));
if (d) { await page.mouse.click(...d.xy); await sleep(300); }
const readLine = (await L("q", ".tl-talk-read"))[0] ?? "";
eq("discussion: 「读了：这一篇 · 《手冲记录》› 3 月测试 · 《法压壶记录》› 4 月测试」 under the answer", [readLine.startsWith(EN ? "Read: this note" : "读了：这一篇"), readLine.includes("手冲记录"), readLine.includes("法压壶记录")], [true, true, true]);
await page.shot("5-read");
const li = await page.evaluate(() => [...document.querySelectorAll(".tl-talk-read .tl-talk-link")].findIndex(e => e.textContent.includes("法压壶")));
await page.mouse.click(...(await L("at", ".tl-talk-read .tl-talk-link", li))); await sleep(150);
eq("…a click opens that note at that heading", await L("opened"), ["旧笔记/法压壶记录.md#4 月测试"]);
// layer 2: AI says what it lacks (<need>): inside the range it is read with nothing to click…
await L("vault", [
  { path: "咖啡/手冲记录.md", text: "# 3 月测试\n\n手冲三次，萃取率 19.8%、20.1%、20.4%。", headings: ["3 月测试"] },
  { path: "旧笔记/法压壶记录.md", text: "# 4 月测试\n\n法压壶四分钟，萃取率 18.6%。", headings: ["4 月测试"] },
]);
await L("note", doc, "咖啡/小结.md"); await sleep(100); await L("cur", await L("len"));
await page.keyboard.type(";;"); await sleep(150);
await page.keyboard.type("整理成表格"); await page.keyboard.press("Enter"); await sleep(400);
let n = (await L("sentAll")).length;
await L("ok", "整理成表格", "<need>法压壶 萃取率</need>"); await sleep(500);
const again = await L("sentAll");
eq("自动 + <need>: found anywhere, asked again by itself with it", [again.length, again.at(-1)?.includes("18.6%"), again.at(-1)?.includes("You said you lacked: 法压壶 萃取率")], [n + 1, true, true]);
await L("ok", "You said you lacked: 法压壶", "| 方法 | 萃取率 |\n|---|---|\n| 法压壶 | 18.6% |"); await sleep(300);
await L("cur", await L("len")); await sleep(300);
const card2 = await page.evaluate(() => document.querySelector(".cm-content")?.parentElement?.parentElement?.textContent ?? "");
eq("…and its card says it read it", /✓(和原文一致|Same as in the notes)《法压壶记录》/.test(card2), true);
await page.keyboard.press("Escape"); await sleep(100);
// …outside the range chosen (这个文件夹), it is offered first: Tab gives it
await L("note", doc, "咖啡/小结.md"); await sleep(100); await L("cur", await L("len"));
await page.keyboard.type(";;"); await sleep(150);
await page.keyboard.down("Alt"); await page.keyboard.press("ArrowDown"); await page.keyboard.up("Alt"); await sleep(80);
await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await sleep(80);
await page.focus(".tl-askbox-input");
await page.keyboard.type("列成对比"); await page.keyboard.press("Enter"); await sleep(600);
n = (await L("sentAll")).length;
await L("ok", "列成对比", "<need>法压壶 萃取率</need>"); await sleep(500);
eq("这个文件夹 + <need> found outside it: nothing sent yet", (await L("sentAll")).length, n);
await L("cur", await L("len")); await sleep(300);
const ask = await page.evaluate(() => document.querySelector(".cm-content")?.parentElement?.parentElement?.textContent ?? "");
eq("…the card: AI 还缺 · 在文件夹「旧笔记」找到《法压壶记录》 · Tab 给它读", EN ? /AI lacks: 法压壶 萃取率 · found in folder “旧笔记”: “法压壶记录” · Tab lets it read that/.test(ask) : /AI 还缺：法压壶 萃取率 · 在文件夹「旧笔记」找到《法压壶记录》 · Tab 给它读/.test(ask), true);
await page.shot("6-need");
await page.keyboard.press("Tab"); await sleep(400);
const gave = await L("sentAll");
eq("Tab = 给: asked again with that passage", [gave.length, gave.at(-1)?.includes("18.6%")], [n + 1, true]);
// the same, opened as a discussion: 给 / 不给 / 先看看这段 under AI's words
await L("note", doc, "咖啡/小结.md"); await sleep(100); await L("cur", await L("len"));
await page.keyboard.type(";;;"); await sleep(150);
await page.keyboard.down("Alt"); await page.keyboard.press("ArrowDown"); await page.keyboard.up("Alt"); await sleep(80);
await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await sleep(80);
await page.focus(".tl-askbox-input");
await page.keyboard.type("两种方法哪个好"); await page.keyboard.press("Enter"); await sleep(600);
n = (await L("sentAll")).length;
await L("ok", "两种方法哪个好", "<need>法压壶 萃取率</need>"); await sleep(500);
const dd = (await L("dots")).find(x => /两种方法哪个好/.test(x.say ?? ""));
if (dd) { await page.mouse.click(...dd.xy); await sleep(300); }
eq("discussion: 给 / 不给 / 先看看这段 under 「还缺」", await L("q", ".tl-talk-need-b"), EN ? ["Yes", "No", "Look at it first"] : ["给", "不给", "先看看这段"]);
await page.shot("7-need-box");
await page.mouse.click(...(await L("at", ".tl-talk-need-b", 2))); await sleep(150);
eq("先看看这段: that note opens there", (await L("opened")).at(-1), "旧笔记/法压壶记录.md#4 月测试");
await page.mouse.click(...(await L("at", ".tl-talk-need-b", 1))); await sleep(300);
const no = await L("sentAll");
eq("不给: AI answers with what it has, nothing more read", [no.length, no.at(-1)?.includes("chose not to share more notes"), no.at(-1)?.includes("18.6%")], [n + 1, true, false]);
await finish();
