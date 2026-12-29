// 「复核」 (0.5.5, user 12-28): a second look by AI, only on a click. A found sentence gets no ✓ by itself; the button
// says on hover what it would read and take; ▾ chooses the model; while it runs it can be stopped; the result is
// shown fact by fact with the note's own sentence, and 使用修改建议 changes only what goes into the note.
// variants: zh en dark
import { giveFound, start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, finish } = await start("plugin", { width: 860, height: 700 });
await page.evaluate(() => { document.getElementById("ed").style.height = "670px"; window.__md = (md, el) => { el.innerHTML = `<p>${md}</p>`; }; });
await L("aiOn");
const H = "手冲三次，萃取率 19.8%、20.1%、20.4%。", P = "法压壶四分钟，萃取率 18.6%。";
const vault = (h = H) => L("vault", [{ path: "手冲记录.md", text: "# 3 月测试\n\n" + h, headings: ["3 月测试"] }, { path: "法压壶记录.md", text: "# 4 月测试\n\n" + P, headings: ["4 月测试"] }]);
await vault();
const doc = "# 冲煮小结\n\n这个月试了两种方法。\n\n", texts = sel => L("q", sel);
await L("set", doc); await sleep(100);
await page.keyboard.type(";;;"); await sleep(150); await page.keyboard.type("手冲 法压 萃取率 差在哪"); await sleep(900); await giveFound(page); await page.keyboard.press("Enter"); await sleep(500);
const nOf = async name => new RegExp(`\\[(\\d+)\\] the note "${name}"`).exec((await L("sentAll")).at(-1))?.[1];
const a = await nOf("手冲记录"), b = await nOf("法压壶记录");
await L("ok", "差在哪", `手冲最高 20.9%。<src n="${a}">${H}</src> 法压壶是 18.6%。<src n="${b}">${P}</src> 手冲更适合浅烘。<guess/>`); await sleep(400);
if (!(await page.$(".tl-talk.is-open"))) await page.mouse.click(...(await L("dots")).at(-1).xy);
await sleep(400);
const sentN = async () => (await L("sentAll")).length;

// ── before the click
eq("nothing is asked again by itself", await sentN(), 1);
eq("a found sentence: where it is from, no ✓", await page.evaluate(() => [...document.querySelectorAll(".tl-src-row:not(.is-warn)")].map(e => e.children[0].textContent + "|" + e.children[1].textContent).filter(t => /^\|\d/.test(t))), ["|1《手冲记录》› 3 月测试", "|2《法压壶记录》› 4 月测试"]);
eq("the button, with its ▾; nothing said of a look yet", [await texts(".tl-talk-review"), await texts(".tl-rev-more"), await page.evaluate(() => document.querySelector(".tl-rev")?.classList.contains("is-empty"))], [[EN ? "Review" : "复核"], ["▾"], true]);
await page.mouse.move(...(await L("at", ".tl-talk-review"))); await sleep(400);
const tip = await page.evaluate(() => document.querySelector(".tl-talk-review").getAttribute("aria-label"));
ok("hover: what it reads, how much, which model, and that nothing is changed", (EN ? ["Only when you press this", "Reads: 《手冲记录》, 《法压壶记录》", "3 statements, an estimated ≈", "asked of sonnet"] : ["只在你点的时候进行，不改回答和笔记", "会读：《手冲记录》、《法压壶记录》", "核对 3 条陈述，估计 ≈", "用 sonnet"]).every(w => tip.includes(w)), tip);
eq("…and saying so asked nothing", await sentN(), 1);
await page.mouse.click(...(await L("at", ".tl-rev-more"))); await sleep(400);
const menu = await page.evaluate(() => [...document.querySelectorAll(".menu .menu-item")].map(e => e.textContent));
ok("▾: the models of this AI, the everyday one ticked, the estimate, and which one was tried", menu.some(t => /^✓ ?sonnet/i.test(t)) && menu.some(t => /^haiku/i.test(t)) && menu.some(t => t.includes("tokens")) && menu.some(t => t.includes(EN ? "Tried with sonnet" : "小考用 sonnet 试过")), menu);
await page.shot("1-menu");
await page.keyboard.press("Escape"); await sleep(200);

// ── the click, and stopping it
await page.mouse.click(...(await L("at", ".tl-talk-review"))); await sleep(400);
eq("the click: one request, and it says what it does, with 取消", [await sentN(), await texts(".tl-rev-run"), await texts(".tl-talk-review")], [2, [EN ? "Looking it up… 2 notes read, checking 3 statements. Cancel" : "正在复核笔记…… 已读取 2 篇笔记，正在核对 3 条陈述。 取消"], [EN ? "Looking…" : "复核中…"]]);
const asked = (await L("sentAll")).at(-1);
ok("…the whole notes and the three statements went", asked.includes("手冲三次，萃取率 19.8%、20.1%、20.4%。") && asked.includes("法压壶四分钟") && asked.includes("1. 手冲最高 20.9%。\n2. 法压壶是 18.6%。\n3. 手冲更适合浅烘。"), asked.slice(-300));
await page.shot("2-running");
await page.mouse.click(...(await L("at", ".tl-rev-run .tl-talk-link"))); await sleep(300);
eq("取消: nothing is kept, nothing is said to have failed", [await texts(".tl-rev-run"), await texts(".tl-rev-line"), await texts(".tl-talk-review")], [[], [], [EN ? "Review" : "复核"]]);

// ── the result
await page.mouse.click(...(await L("at", ".tl-talk-review"))); await sleep(400);
const line = o => JSON.stringify(o);
await L("okLast", [line({ k: 1, words: "萃取率 19.8%、20.1%、20.4%", doc: 1, page: 0, why: EN ? "the highest is 20.4%" : "最高的是 20.4%", verdict: "contradicted", fix: "手冲最高 20.4%。" }),
  line({ k: 2, words: "法压壶四分钟，萃取率 18.6%", doc: 2, page: 0, why: "", verdict: "supported", fix: "" }), line({ k: 3, words: "", doc: 0, page: 0, why: EN ? "the notes say nothing of roasts" : "笔记里没有提到烘焙度", verdict: "not enough", fix: "" })].join("\n"));
await sleep(500);
eq("the result: how many of each, and who looked", await texts(".tl-rev-head > *"), EN ? ["AI review", "✓ 1 shown there", "1 worth a look", "1 not settled", "sonnet"] : ["AI 复核", "✓ 1 条有依据", "1 条请看一眼原文", "1 条依据不足", "sonnet"]);
eq("first what needs a look: the statement, the note's own sentence, AI's reason, the suggestion", await page.evaluate(() => [...document.querySelector(".tl-rev-item.is-no").children].map(e => e.textContent)),
  EN ? ["Worth a look手冲最高 20.9%。", "《手冲记录》 › 3 月测试" + H, "AI thinks: the highest is 20.4%", "Suggestion: 手冲最高 20.4%。", "Open the passageUse the suggestionKeep the answer"]
    : ["请看一眼原文手冲最高 20.9%。", "《手冲记录》 › 3 月测试" + H, "AI 觉得：最高的是 20.4%", "修改建议：手冲最高 20.4%。", "查看原文使用修改建议保留回答"]);
eq("not settled: said so, with the reason, nothing to take", await page.evaluate(() => [...document.querySelector(".tl-rev-item.is-open").children].map(e => e.textContent)), EN ? ["Not settled手冲更适合浅烘。", "AI's reason: the notes say nothing of roasts"] : ["依据不足手冲更适合浅烘。", "AI 的说明：笔记里没有提到烘焙度"]);
eq("what was read, in words", (await texts(".tl-rev-line.is-quiet"))[0], EN ? "Read: 《手冲记录》, 《法压壶记录》. Not read: a" : "查过：《手冲记录》、《法压壶记录》。没查：a");
eq("in the answer: that sentence is underlined, the unsettled one dotted, the right one plain", await page.evaluate(() => [...document.querySelectorAll(".tl-talk-a .tl-talk-s")].map(e => (e.classList.contains("tl-rev-no") ? "no" : e.classList.contains("tl-rev-open") ? "open" : ""))), ["no", "", "open"]);
eq("the answer itself is as AI wrote it, the button offers another look", [(await texts(".tl-talk-a"))[0].includes("手冲最高 20.9%。"), await texts(".tl-talk-review")], [true, [EN ? "Review again" : "重新复核"]]);
await page.shot("3-result");
await page.mouse.click(...(await L("at", ".tl-rev-fold"))); await sleep(200);
eq("the ones that are shown there, on a press", await page.evaluate(() => [...document.querySelector(".tl-rev-item.is-yes").children].map(e => e.textContent)), [(EN ? "✓ Shown there" : "✓ 有依据") + "法压壶是 18.6%。", "《法压壶记录》 › 4 月测试" + P]);
const n0 = (await L("opened")).length;
await page.mouse.click(...(await L("at", ".tl-rev-item.is-no .tl-rev-acts button", 0))); await sleep(300);
eq("查看原文: the note opens at that sentence", (await L("opened")).slice(n0), ["手冲记录.md → " + H]);

// ── your choice
await page.mouse.click(...(await L("at", ".tl-rev-item.is-no .tl-rev-acts button", 1))); await sleep(300);
eq("使用修改建议: said, the answer stays, the underline is gone", [(await texts(".tl-rev-fix"))[0], (await texts(".tl-talk-a"))[0].includes("20.9%"), await page.evaluate(() => document.querySelectorAll(".tl-talk-s.tl-rev-no").length), await sentN()],
  [(EN ? "Goes into the note as: " : "放进笔记时用：") + "手冲最高 20.4%。 " + (EN ? "Undo" : "撤回"), true, 0, 3]);
await page.shot("4-fix");
await page.mouse.click(...(await L("at", ".tl-rev-fix .tl-talk-link"))); await sleep(300);
await page.mouse.click(...(await L("at", ".tl-rev-item.is-no .tl-rev-acts button", 2))); await sleep(300);
eq("撤回, then 保留回答: one quiet line", await texts(".tl-rev-item.is-done > .tl-rev-what"), [(EN ? "Worth a look" : "请看一眼原文") + "手冲最高 20.9%。" + (EN ? "Answer kept" : "已保留回答") + (EN ? "Undo" : "撤回")]);
await page.mouse.click(...(await L("at", ".tl-rev-item.is-done .tl-talk-link"))); await sleep(300);
await page.mouse.click(...(await L("at", ".tl-rev-item.is-no .tl-rev-acts button", 1))); await sleep(300);
await page.mouse.click(...(await L("at", ".tl-talk-insert"))); await sleep(400);
eq("put into the note: the suggestion you took, nothing else changed", [(await L("doc")).includes("手冲最高 20.4%。法压壶是 18.6%。手冲更适合浅烘。"), (await L("doc")).includes("20.9")], [true, false]);

// ── the note changes afterwards
await vault("手冲四次，萃取率 19.8%、20.1%、20.4%、20.6%。");
await L("changedNote"); await sleep(400);
if (!(await page.$(".tl-talk.is-open"))) { await page.mouse.click(...(await L("dots")).at(-1).xy); await sleep(400); }
eq("the passage was changed since: that verdict does not count any more, and says so", [(await texts(".tl-rev-head > *")).slice(1, 4), (await texts(".tl-rev-item.is-old > .tl-rev-what"))[0]],
  [EN ? ["✓ 1 shown there", "1 not settled", "1 whose passage was changed"] : ["✓ 1 条有依据", "1 条依据不足", "1 条的原文改过了"], (EN ? "The passage was changed" : "原文改过了") + "手冲最高 20.9%。"]);
await page.shot("5-changed");
await page.evaluate(() => document.querySelector(".tl-rev-item.is-old .tl-rev-fix").scrollIntoView({ block: "center" })); await sleep(200);
await page.mouse.click(...(await L("at", ".tl-rev-item.is-old .tl-rev-fix .tl-talk-link"))); await sleep(300);
eq("…and the suggestion you took can still be taken back", await texts(".tl-rev-item.is-old .tl-rev-fix"), []);

// ── looked at again: an inference is gray, says what it rests on, and nothing in the answer is marked for it
await page.mouse.click(...(await L("at", ".tl-talk-review"))); await sleep(400);
await L("okLast", [line({ k: 1, words: "", verdict: "nothing" }), line({ k: 2, words: "法压壶四分钟，萃取率 18.6%", doc: 2, verdict: "supported" }), line({ k: 3, words: "法压壶四分钟，萃取率 18.6%", doc: 2, verdict: "inference" })].join("\n"));
await sleep(500);
eq("an inference: gray, with the place it rests on, nothing to change, no mark in the answer", await page.evaluate(() => { const i = document.querySelector(".tl-rev-item.is-guess"); return [[...i.children].map(e => e.textContent), document.querySelectorAll(".tl-talk-a .tl-rev-no, .tl-talk-a .tl-rev-open").length]; }),
  [[(EN ? "AI's inference" : "AI 的推断") + "手冲更适合浅烘。", "《法压壶记录》 › 4 月测试" + P, EN ? "Not said in the material: AI infers it from the place above" : "原文没有直接这样说，是 AI 从上面这一处推出来的", EN ? "Open the passage" : "查看原文"], 0]);
await page.shot("6-inference");
await finish();
