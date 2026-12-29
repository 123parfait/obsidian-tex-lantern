// 「笔记范围：…▾」 (user 12-22): menu of four ranges, passages found on this computer listed under the request (×), what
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
const AUTO = EN ? "Notes: auto (this note first) ⌄" : "笔记范围：自动（先这一篇） ⌄", says = async () => (await L("q", ".tl-askbox-ref"))[0];
const range = async down => { await page.keyboard.down("Alt"); await page.keyboard.press("ArrowDown"); await page.keyboard.up("Alt"); await sleep(80); for (let i = 0; i < down; i++) await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await sleep(80); await page.focus(".tl-askbox-input"); };
eq("the row says 笔记范围：自动（先这一篇） by default", await says(), AUTO);
await page.keyboard.type("把手冲和法压的萃取率做成对比表"); await sleep(900);
const chips = () => L("q", ".tl-found-chip"), on = n => `✓${n}×`, add = n => "＋" + (EN ? `Add “${n}”` : `带上「${n}」`), sorted = a => [...a].sort(), never = EN ? "Never ask again in this vault" : "这个笔记库以后都不用问";
eq("自动: the two notes found are offered, never the AI-off folder; none is counted", [sorted(await chips()), await says()], [sorted([add("手冲记录"), add("法压壶记录")]), AUTO]);
eq("…beside them: never ask again in this vault", await L("q", ".tl-found-never"), [never]);
const under = await page.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), c = r(".tl-found-chip"), l = r(".tl-askbox-line"), k = r(".tl-askbox-ctl"); return [c.top >= l.bottom, c.bottom <= k.top, Math.abs(c.left - l.left) < 4]; });
eq("…right under the question, from the left, over the row", under, [true, true, true]);
await page.shot("1-found");
// a click on one: only that one goes; × takes it back out, and it is still offered
const chipAt = async name => page.evaluate(n => [...document.querySelectorAll(".tl-found-chip")].findIndex(r => r.textContent.includes(n)), name);
const clickChip = async name => { await page.mouse.click(...(await L("at", ".tl-found-chip", await chipAt(name)))); await sleep(150); };
const ONE = EN ? "Notes: auto · this note + 1 passage ⌄" : "笔记范围：自动 · 这一篇 + 1 段 ⌄";
await clickChip("手冲记录");
eq("a click: that one goes, the other still only offered", [sorted(await chips()), await says()], [sorted([on("手冲记录"), add("法压壶记录")]), ONE]);
await clickChip("手冲记录"); eq("…another click: not any more", [(await chips()).includes(add("手冲记录")), await says()], [true, AUTO]);
// the same with the keys: ← from the first word of the row, Enter
await page.keyboard.press("Tab"); await sleep(60); for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft"); await sleep(60);
const first = (await chips())[0];
await page.keyboard.press("Enter"); await sleep(100);
eq("Tab, ←, Enter: the first one goes, the keys stay on it", [first !== (await chips())[0], (await chips())[0].startsWith("✓"), (await L("focusIn")).includes("tl-found-chip")], [true, true, true]);
await page.keyboard.press("Enter"); await sleep(80); await page.keyboard.press("Escape"); await sleep(80);
await clickChip("手冲记录");
await page.shot("1-given");
eq("…the cursor stays in the question", (await L("focusIn")).includes("tl-askbox-input"), true);
// the menu: four ranges, each with a word, and the line on AI-off folders
await page.keyboard.down("Alt"); await page.keyboard.press("ArrowDown"); await page.keyboard.up("Alt"); await sleep(100);
const menu = await page.evaluate(() => [...document.querySelectorAll(".menu .menu-item")].map(e => e.textContent));
eq("Alt+↓: 自动 / 这一篇 / 这个文件夹 / 整个笔记库, 先问我 / 不用问, the AI-off words", [menu.length, menu.findIndex(t => /^✓ ?(先问我|Ask me first)/.test(t)) > 3], [9, true]);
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
await range(1);
await page.keyboard.type("把手冲和法压的萃取率做成对比表"); await sleep(900);
eq("这一篇: nothing from other notes", [await chips(), await says()], [[], EN ? "Notes: this note ⌄" : "笔记范围：这一篇 ⌄"]);
await page.keyboard.press("Escape"); await sleep(100);
// 自动, sent at once: nothing of another note, and no wait
await L("set", doc); await sleep(100);
await page.keyboard.type(";;"); await sleep(150);
await page.keyboard.type("比一比手冲 法压 萃取率"); await page.keyboard.press("Enter"); await sleep(600);
const own = await L("sentAll");
eq("自动, nothing given: only this note goes", [own.length, /19\.8%|18\.6%/.test(own.at(-1) ?? "")], [2, false]);
await L("ok", "比一比手冲", "没有数据。"); await sleep(200);
// 整个笔记库, sent at once after typing: looked for first, then sent with what was found (nothing to click)
await L("set", "x"); await sleep(50);
await L("set", doc); await sleep(100);
await page.keyboard.type(";;"); await sleep(150); await range(3);
await page.keyboard.type("列出手冲 法压 萃取率"); await page.keyboard.press("Enter"); await sleep(600);
const all2 = await L("sentAll");
eq("整个笔记库, Enter right after typing: looked in the notes first, both passages went", [all2.length, all2[2]?.includes("19.8%"), all2[2]?.includes("18.6%")], [3, true, true]);
// a quick answer: what it read is in its discussion
await L("ok", "列出手冲 法压 萃取率", "| 方法 | 萃取率 |\n|---|---|\n| 手冲 | 20.1% |\n| 法压壶 | 18.6% |"); await sleep(300);
await L("cur", (await L("doc")).length); await sleep(400);
await page.mouse.click(...(await L("dots")).at(-1).xy); await sleep(400);
eq("quick answer, AI quoted nothing: its discussion says that the plugin found the numbers, and in which notes", (await L("q", ".tl-src-row")).map(t => [t.includes(EN ? "AI did not quote this" : "AI 没引这句"), /《手冲记录》|《法压壶记录》/.test(t)]), [[true, true], [true, true]]);
await page.shot("4-quick");
await page.keyboard.press("Escape"); await sleep(100);
// a discussion: 「读了：…」 under its answer, each one opens that note there
// (a line of words in between: the questions asked above stand on the empty last line, and stay there when more are asked)
await L("set", "x"); await sleep(50);
await L("set", doc); await sleep(100);
await page.keyboard.type(";;;"); await sleep(150); await range(3);
await page.keyboard.type("比较手冲 法压 萃取率"); await page.keyboard.press("Enter"); await sleep(600);
await L("ok", "比较手冲 法压 萃取率", "手冲更高一点。"); await sleep(300);
const d = (await L("dots")).find(x => /比较手冲/.test(x.say ?? ""));
if (d && !(await page.$(".tl-talk.is-open"))) { await page.mouse.click(...d.xy); await sleep(300); }
const readLine = (await L("q", ".tl-talk-read"))[0] ?? "";
eq("discussion: 「读了：这一篇 · 《手冲记录》› 3 月测试 · 《法压壶记录》› 4 月测试」 under the answer", [readLine.startsWith(EN ? "Read: this note" : "读了：这一篇"), readLine.includes("手冲记录"), readLine.includes("法压壶记录")], [true, true, true]);
await page.shot("5-read");
const li = await page.evaluate(() => [...document.querySelectorAll(".tl-talk-read .tl-talk-link")].findIndex(e => e.textContent.includes("法压壶")));
await page.mouse.click(...(await L("at", ".tl-talk-read .tl-talk-link", li))); await sleep(150);
eq("…a click opens that note at that heading", await L("opened"), ["旧笔记/法压壶记录.md#4 月测试"]);
// layer 2: AI says what it lacks (<need>): inside the range chosen (整个笔记库) it is read with nothing to click…
await L("vault", [
  { path: "咖啡/手冲记录.md", text: "# 3 月测试\n\n手冲三次，萃取率 19.8%、20.1%、20.4%。", headings: ["3 月测试"] },
  { path: "旧笔记/法压壶记录.md", text: "# 4 月测试\n\n法压壶四分钟，萃取率 18.6%。", headings: ["4 月测试"] },
]);
await L("note", doc, "咖啡/小结.md"); await sleep(100); await L("cur", await L("len"));
await page.keyboard.type(";;"); await sleep(150); await range(3);
await page.keyboard.type("整理成表格"); await page.keyboard.press("Enter"); await sleep(400);
let n = (await L("sentAll")).length;
await L("ok", "整理成表格", "<need>法压壶 萃取率</need>"); await sleep(500);
const again = await L("sentAll");
eq("整个笔记库 + <need>: asked again by itself with it", [again.length, again.at(-1)?.includes("18.6%"), again.at(-1)?.includes("You said you lacked: 法压壶 萃取率")], [n + 1, true, true]);
await L("ok", "You said you lacked: 法压壶", "| 方法 | 萃取率 |\n|---|---|\n| 法压壶 | 18.6% |"); await sleep(300);
await L("cur", await L("len")); await sleep(300);
await page.mouse.click(...(await L("dots")).at(-1).xy); await sleep(400);
const from2 = (await L("q", ".tl-src-row")).join();
eq("…and its discussion says it read it", [from2.includes("《法压壶记录》"), from2.includes(EN ? "AI did not quote this" : "AI 没引这句")], [true, true]);
await page.keyboard.press("Escape"); await sleep(100); await page.keyboard.press("Escape"); await sleep(100);
// …自动 asks first (user 12-26 「先问我再读」): Tab gives it
await L("note", doc, "咖啡/小结.md"); await sleep(100); await L("cur", await L("len"));
await page.keyboard.type(";;"); await sleep(150);
await page.keyboard.type("补一行数据"); await page.keyboard.press("Enter"); await sleep(400);
n = (await L("sentAll")).length;
await L("ok", "补一行数据", "<need>法压壶 萃取率</need>"); await sleep(500);
eq("自动 + <need>: nothing sent yet", (await L("sentAll")).length, n);
await L("cur", await L("len")); await sleep(300);
await page.keyboard.press("Tab"); await sleep(400);
const asked = await L("sentAll");
eq("…Tab = 给: asked again with it", [asked.length, asked.at(-1)?.includes("18.6%")], [n + 1, true]);
await L("okLast", "| 法压壶 | 18.6% |"); await sleep(200); // (still at work, it would keep the next one waiting: a new question does not stop it)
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
eq("…the card: AI 还缺 · 在文件夹「旧笔记」找到《法压壶记录》 · Tab 带上它再答", EN ? /AI lacks: 法压壶 萃取率 · found in folder “旧笔记”: “法压壶记录” · Tab lets it read that/.test(ask) : /AI 还缺：法压壶 萃取率 · 在文件夹「旧笔记」找到《法压壶记录》 · Tab 带上它再答/.test(ask), true);
await page.shot("6-need");
await page.keyboard.press("Tab"); await sleep(400);
const gave = await L("sentAll");
eq("Tab = 给: asked again with that passage", [gave.length, gave.at(-1)?.includes("18.6%")], [n + 1, true]);
await L("okLast", "| 法压壶 | 18.6% |"); await sleep(200);
// (another note: what was asked above stands in that one, and a new question takes none of it away)
// the same, opened as a discussion: the chip, 先看看 / 不带，直接答 under AI's words
const card = () => L("q", ".tl-talk-need button"), BRING = EN ? "+ Add “法压壶记录” and answer" : "＋ 带上「法压壶记录」再答", LOOK = EN ? ["Look at it", "Answer without it"] : ["先看看", "不带，直接答"];
await L("note", doc, "咖啡/小结二.md"); await sleep(100); await L("cur", await L("len"));
await page.keyboard.type(";;;"); await sleep(150);
await page.keyboard.down("Alt"); await page.keyboard.press("ArrowDown"); await page.keyboard.up("Alt"); await sleep(80);
await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await sleep(80);
await page.focus(".tl-askbox-input");
await page.keyboard.type("两种方法哪个好"); await page.keyboard.press("Enter"); await sleep(600);
n = (await L("sentAll")).length;
await L("ok", "两种方法哪个好", "<need>法压壶 萃取率</need>"); await sleep(500);
const dd = (await L("dots")).find(x => /两种方法哪个好/.test(x.say ?? ""));
if (dd && !(await page.$(".tl-talk.is-open"))) { await page.mouse.click(...dd.xy); await sleep(300); }
eq("discussion: the chip and two words under 「还缺」 (这个文件夹: no 以后都不用问)", await card(), [BRING, ...LOOK]);
await page.shot("7-need-box");
await page.mouse.click(...(await L("at", ".tl-talk-need-b", 0))); await sleep(150);
eq("先看看: that note opens there", (await L("opened")).at(-1), "旧笔记/法压壶记录.md#4 月测试");
await page.mouse.click(...(await L("at", ".tl-talk-need-b", 1))); await sleep(300);
const no = await L("sentAll");
eq("不带，直接答: AI answers with what it has, nothing more read", [no.length, no.at(-1)?.includes("chose not to share more notes"), no.at(-1)?.includes("18.6%")], [n + 1, true, false]);
// a follow-up that lacks something: the card comes up in the open box by itself (it needed folding and opening again, 12-26)
await L("ok", "chose not to share more notes", "手冲更稳定。"); await sleep(400);
eq("answered: no card is left", await card(), []);
// 笔记范围 of the follow-up, in its line: the range of the discussion, changed by a click or Alt+↓
const line = () => L("q", ".tl-talk-range"), reads = w => (EN ? "Notes: " : "笔记范围：") + w + " ⌄";
eq("follow-up: its line says 笔记范围：这个文件夹", await line(), [reads(EN ? "This folder" : "这个文件夹")]);
await page.mouse.click(...(await L("at", ".tl-talk-input"))); await sleep(100);
await page.keyboard.down("Alt"); await page.keyboard.press("ArrowDown"); await page.keyboard.up("Alt"); await sleep(120);
eq("…Alt+↓: the same menu as under the request box", (await page.evaluate(() => [...document.querySelectorAll(".menu .menu-item")].map(e => e.textContent))).length, 9);
await page.shot("8-range-follow-up");
await page.keyboard.press("ArrowUp"); await page.keyboard.press("ArrowUp"); await page.keyboard.press("Enter"); await sleep(120);
eq("…自动 chosen, the cursor back in the line", [await line(), (await L("focusIn")).includes("tl-talk-input")], [[reads(EN ? "Auto" : "自动")], true]);
// a menu opens when the button is let go: opened on the press, the same button closed it again (user 12-28)
for (const sel of [".tl-talk-range", ".tl-talk-clip"]) {
  if (!(await L("q", sel)).length) continue;
  const [mx, my] = await L("at", sel), open = () => page.evaluate(() => document.querySelectorAll(".menu").length);
  await page.mouse.move(mx, my); await page.mouse.down(); await sleep(150); const held = await open(); await page.mouse.up(); await sleep(120);
  eq(sel + ": its menu stays after the button is let go", [held, await open()], [0, 1]);
  await page.keyboard.press("Escape"); await sleep(100);
}
await page.mouse.click(...(await L("at", ".tl-talk-input"))); await sleep(150); await page.keyboard.type("那法压呢"); await page.keyboard.press("Enter"); await sleep(600);
n = (await L("sentAll")).length;
await L("ok", "那法压呢", "<need>法压壶 萃取率</need>"); await sleep(500);
eq("follow-up: the card is there at once, nothing sent yet", [await card(), (await L("sentAll")).length], [[BRING, ...LOOK, never], n]);
await page.shot("9-need-follow-up");
// 「以后都不用问」 there: it goes, and 笔记范围 says so
await page.mouse.click(...(await L("at", ".tl-talk-need .tl-found-never"))); await sleep(300);
const yes = await L("sentAll");
eq("follow-up, 「以后都不用问」: asked again with it, the card is gone, 笔记范围 says 不用问", [yes.length, yes.at(-1)?.includes("18.6%"), await card(), await line()], [n + 1, true, [], [reads(EN ? "Auto (no asking)" : "自动（不用问）")]]);
await L("okLast", "法压壶 18.6%。"); await sleep(300);
// from then on: what is found goes along by itself, still listed, with ×
await L("note", doc, "咖啡/小结.md"); await sleep(100); await L("cur", await L("len"));
await page.keyboard.type(";;"); await sleep(150);
await page.keyboard.type("把手冲和法压的萃取率做成对比表"); await sleep(900);
eq("不用问: both go, listed, nothing to answer", [sorted(await chips()), await L("q", ".tl-found-never"), await says()], [sorted([on("手冲记录"), on("法压壶记录")]), [], EN ? "Notes: auto (no asking) · this note + 2 passages ⌄" : "笔记范围：自动（不用问） · 这一篇 + 2 段 ⌄"]);
await page.shot("10-no-asking");
await clickChip("法压壶记录"); await page.keyboard.press("Enter"); await sleep(500);
const freeSent = (await L("sentAll")).at(-1);
eq("…the one taken out does not go", [freeSent.includes("19.8%"), freeSent.includes("18.6%")], [true, false]);
await L("ok", "把手冲和法压", "好。"); await sleep(200);
// back to asking, from the menu
await L("set", doc); await sleep(100); await page.keyboard.type(";;"); await sleep(150); await range(5);
await page.keyboard.type("把手冲和法压的萃取率做成对比表"); await sleep(900);
eq("menu, 先问我: asked again", [(await chips()).every(t => t.startsWith("＋")), await L("q", ".tl-found-never")], [true, [never]]);
await page.keyboard.press("Escape"); await sleep(100);
// a note you name goes along with no click; Enter at once too; × holds, also when the question comes back as a draft
await L("vault", [{ path: "咖啡/咖啡记录 A.md", text: "# 冲泡条件\n\n粉 15 g，水 240 g。", headings: ["冲泡条件"] }, { path: "咖啡/咖啡记录 B.md", text: "# 冲泡条件\n\n粉 20 g，水 300 g。", headings: ["冲泡条件"] }, { path: "私人/咖啡记录 C.md", text: "粉 99 g", headings: [] }]);
await L("set", doc); await sleep(100); await page.keyboard.type(";;;"); await sleep(150);
await page.keyboard.type("咖啡记录 B 用了多少粉"); await sleep(900);
eq("named: it goes along by itself", [await chips(), await says()], [[on("咖啡记录 B")], ONE]);
await page.shot("11-named");
await clickChip("咖啡记录 B"); await page.keyboard.press("Escape"); await sleep(120);
await page.keyboard.type(";;;"); await sleep(150); await page.keyboard.press("ArrowUp"); await sleep(400);
eq("taken out, closed, brought back: still out", await chips(), [add("咖啡记录 B")]);
await clickChip("咖啡记录 B"); await page.keyboard.press("Escape"); await sleep(120);
await L("set", doc); await sleep(100); await page.keyboard.type(";;;"); await sleep(150);
await page.keyboard.type("咖啡记录 A 和咖啡记录 C 用了多少粉"); await page.keyboard.press("Enter"); await sleep(600);
const named = (await L("sentAll")).at(-1);
eq("named, Enter at once: it goes, the one where AI is off never", [named.includes("粉 15 g"), named.includes("粉 20 g"), named.includes("99 g")], [true, false, false]);
await finish();
