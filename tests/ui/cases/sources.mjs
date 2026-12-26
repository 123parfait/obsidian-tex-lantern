// What an answer rests on (0.5.3), on a computer: small numbers in a discussion's answer and one row for each sentence
// under it, a press goes to that sentence; a note changed since says so. A quick answer has one short line. A number
// found nowhere is orange, and goes into the note as [数字待查].
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, finish } = await start("plugin", { width: 860, height: 640 });
await page.evaluate(() => {
  document.getElementById("ed").style.height = "610px";
  // tables, lists and paragraphs as elements, like Obsidian draws them
  window.__md = (md, el) => {
    const bold = s => s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"), rows = md.trim().split("\n");
    if (/^\|/.test(rows[0])) { const cells = r => r.replace(/^\||\|$/g, "").split("|").map(c => c.trim()); el.innerHTML = "<table>" + rows.filter((_, i) => i !== 1).map((r, i) => "<tr>" + cells(r).map(c => i ? `<td>${bold(c)}</td>` : `<th>${bold(c)}</th>`).join("") + "</tr>").join("") + "</table>"; }
    else if (/^- /.test(rows[0])) el.innerHTML = "<ul>" + rows.map(r => `<li>${bold(r.slice(2))}</li>`).join("") + "</ul>";
    else el.innerHTML = `<p>${bold(md)}</p>`;
  };
});
await L("aiOn");
const H = "手冲三次，萃取率 19.8%、20.1%、20.4%。", P = "法压壶四分钟，萃取率 18.6%。";
const vault = (h = H) => L("vault", [{ path: "手冲记录.md", text: "# 3 月测试\n\n" + h, headings: ["3 月测试"] }, { path: "法压壶记录.md", text: "# 4 月测试\n\n" + P, headings: ["4 月测试"] }]);
await vault();
const doc = "# 冲煮小结\n\n这个月试了两种方法。\n\n";
const type = async (sign, q) => { await L("set", doc); await sleep(100); await page.keyboard.type(sign); await sleep(150); await page.keyboard.type(q); await sleep(900); await page.keyboard.press("Enter"); await sleep(500); };
/** The number AI was given for a note, in the newest prompt. */
const nOf = async name => { const p = (await L("sentAll")).at(-1); return new RegExp(`\\[(\\d+)\\] the note "${name}"`).exec(p)?.[1]; };
const texts = sel => L("q", sel);

// ── ;; one short line under the preview
const TABLE = v => `| 方法 | 平均萃取率 |\n|---|---|\n| 手冲 | 20.1% |\n| 法压壶 | ${v} |`;
await type(";;", "手冲 法压 萃取率 做成表");
let a = await nOf("手冲记录"), b = await nOf("法压壶记录");
ok("the notes have numbers in the prompt", !!a && !!b && a !== b, [a, b]);
await L("ok", "做成表", `${TABLE("18.6%")}\n<src n="${a}">${H}</src><calc>(19.8% + 20.1% + 20.4%) / 3 = 20.1%</calc><src n="${b}">${P}</src>`); await sleep(400);
await L("cur", await L("len")); await sleep(300);
eq(";; one line: the same as in the notes, and which", (await texts(".tl-src-quick"))[0], EN ? "✓Same as in the notes《手冲记录》《法压壶记录》" : "✓和原文一致《手冲记录》《法压壶记录》");
eq(";; none of AI's tags show", (await page.evaluate(() => document.body.textContent)).includes("<src"), false);
await page.shot("1-quick");
await page.mouse.click(...(await L("at", ".tl-src-quick .tl-src-name", 0))); await sleep(300);
eq(";; a press on the note: opens it with that sentence lit", (await L("opened")).at(-1), "手冲记录.md → " + H);
await L("cur", await L("len")); await sleep(200);
await page.keyboard.press("Tab"); await sleep(200);
// (one line below it at the end of a note: Obsidian would move a cursor at a table's end into its last cell, 12-25)
eq(";; Tab: the table, nothing else", (await L("doc")).slice(doc.length), TABLE("18.6%") + "\n");

// a number found nowhere (asked once more, still there)
await type(";;", "手冲 法压 萃取率 列成表");
a = await nOf("手冲记录"); b = await nOf("法压壶记录");
await L("ok", "列成表", `${TABLE("18.9%")}\n<src n="${a}">${H}</src><calc>(19.8% + 20.1% + 20.4%) / 3 = 20.1%</calc>`); await sleep(400);
eq("asked once more, only for that place", (await L("sentAll")).at(-1).includes("18.9% stands in none of the texts"), true);
await L("ok", "18.9% stands in none of the texts", "好的"); await sleep(400);
await L("cur", await L("len")); await sleep(300);
eq(";; found nowhere: orange in the preview", await texts(".tl-preview .tl-num-bad"), ["18.9%"]);
ok(";; …and the line says what will be written", new RegExp(EN ? "^!18.9%: in none of the notes" : "^!18.9% 在读过的笔记里找不到，用它时会写成「数字待查」").test((await texts(".tl-src-quick"))[0]), await texts(".tl-src-quick"));
await page.shot("2-quick-bad");
await page.keyboard.press("Tab"); await sleep(200);
eq(";; Tab: [数字待查] in the table", (await L("doc")).slice(doc.length), TABLE(EN ? "[number?]" : "[数字待查]") + "\n");

// ── ;;; numbers after a sentence, a row for each source
const ask = async (q, reply) => {
  await type(";;;", q);
  const n = { a: await nOf("手冲记录"), b: await nOf("法压壶记录") };
  await L("ok", q, reply(n)); await sleep(400);
  const d = (await L("dots")).find(x => (x.say ?? "").includes(q.slice(-4))) ?? (await L("dots")).at(-1);
  await page.mouse.click(...d.xy); await sleep(400);
};
const ANSWER = ({ a, b }) => `**手冲**更高：平均 20.1%，法压壶 18.6%。<src n="${a}">${H}</src><calc>(19.8% + 20.1% + 20.4%) / 3 = 20.1%</calc><src n="${b}">${P}</src>\n\n差别可能来自水流：手冲一直有新水经过。<guess/>\n\n- 手冲三次的结果很接近。<src n="${a}">${H}</src>\n- 水温一般在 90 度以上。<known/>`;
await ask("手冲 法压 萃取率 差在哪", ANSWER);
eq(";;; small numbers after the sentences", await page.evaluate(() => [...document.querySelectorAll(".tl-talk-a .tl-src-n")].map(e => [e.textContent, e.previousElementSibling?.className.includes("tl-src-n") ? "" : e.previousSibling?.textContent.slice(-3) ?? ""])), [["1", "6%。"], ["2", ""], ["1", "接近。"]]);
eq(";;; what AI says itself: 推断, 常识", await texts(".tl-src-chip"), EN ? ["inferred", "common knowledge, not compared"] : ["推断", "常识，没对照"]);
eq(";;; under it: a row for each sentence, and the sum", await page.evaluate(() => [...document.querySelectorAll(".tl-src-row")].map(e => [...e.children].map(x => x.textContent))),
  [["✓", "1《手冲记录》› 3 月测试", H], ["✓", "2《法压壶记录》› 4 月测试", P], ["=", `(19.8% + 20.1% + 20.4%) ÷ 3 = 20.1%${EN ? ", worked out by the plugin" : "，插件算的"}`]]);
await page.shot("3-talk");
const n0 = (await L("opened")).length;
await page.mouse.click(...(await L("at", ".tl-src-n", 1))); await sleep(200);
await page.mouse.click(...(await L("at", ".tl-src-row", 0))); await sleep(200);
eq(";;; a press on a number, or on a row: that sentence", (await L("opened")).slice(n0), ["法压壶记录.md → " + P, "手冲记录.md → " + H]);
eq("…nothing was picked by that", await L("q", ".tl-talk-s.is-kept"), []);
// Selected words: without the small numbers
const sel = await page.evaluate(() => { const s = document.querySelectorAll(".tl-talk-a .tl-talk-p")[0], r = document.createRange(); r.selectNodeContents(s); const x = getSelection(); x.removeAllRanges(); x.addRange(r); const t = x.toString(); x.removeAllRanges(); return t.trim(); });
eq("selected words are the answer's own", sel, "手冲更高：平均 20.1%，法压壶 18.6%。");
// The note changed since
await vault("手冲四次，萃取率 19.8%、20.1%、20.4%、20.6%。");
const row1 = () => page.evaluate(() => { const e = document.querySelector(".tl-src-row"); return [e.classList.contains("is-warn"), ...[...e.children].map(x => x.textContent)]; });
await L("changedNote"); await sleep(200);
eq("the note was changed while the box is open: its row says so by itself", (await row1()).slice(0, 2), [true, "!"]);
await page.mouse.click(...(await L("at", ".tl-talk-fold"))); await sleep(300); await L("show", "all"); await sleep(200);
await page.mouse.click(...(await L("dots")).at(-1).xy); await sleep(400); await L("show", "open");
eq("the note was changed since: said, with what stood there", await row1(),
  [true, "!", "1《手冲记录》› 3 月测试", EN ? `The note was changed since; it said “${H}”` : `原文改过了，当时写的是「${H}」`]);
await page.shot("4-changed");
await page.mouse.click(...(await L("at", ".tl-src-row", 0))); await sleep(200);
eq("…a press goes to the heading, and says so", [(await L("opened")).at(-1), (await L("notices")).at(-1)], ["手冲记录.md#3 月测试", EN ? "The note was changed: that sentence is not there any more" : "原文改过了，找不到当时那一句"]);
// Put into the note (the old answer, as the note was changed: changed-note.mjs): the words only
await page.mouse.click(...(await L("at", ".tl-talk-insert"))); await sleep(300);
await page.mouse.click(...(await L("at", ".modal-button-container button", 0))); await sleep(300);
eq("put into the note: no number, no word of ours", [(await L("doc")).includes("**手冲**更高：平均 20.1%，法压壶 18.6%。\n\n差别"), /推断|常识|inferred|common knowledge|✓/.test(await L("doc"))], [true, false]);
// Asked again: what AI itself wrote in just now proves nothing
await L("vault", [{ path: "手冲记录.md", text: "# 3 月测试\n\n" + H, headings: ["3 月测试"] }, { path: "a.md", text: await L("doc") }]);
await L("cur", await L("len")); await page.keyboard.press("Enter"); await page.keyboard.press("Enter");
await page.keyboard.type(";;"); await sleep(150); await page.keyboard.type("手冲 水流"); await sleep(900); await page.keyboard.press("Enter"); await sleep(500);
await L("ok", "手冲 水流", `水流一直有。<src n="1">差别可能来自水流：手冲一直有新水经过。</src>`); await sleep(400);
await L("cur", await L("len")); await sleep(300);
eq("AI's own words from before: not called the same as in the notes", (await texts(".tl-src-quick"))[0], EN ? "Rests on what AI wrote into the note before, not checked yet《a》" : "依据是 AI 之前写进笔记的话，还没核对过《a》");
await page.shot("6-by-ai");
await page.keyboard.press("Escape"); await sleep(200);
// Nothing of the notes in it: said once for the whole answer
await vault();
await ask("豆子怎么存 手冲 法压", () => "密封，放在阴凉的地方。<known/> 开袋后尽快喝完。<known/>");
eq("all common knowledge: one quiet line, no word after each sentence", [await texts(".tl-src-chip"), (await texts(".tl-src-row .tl-src-q"))[0]], [[], EN ? "This one is common knowledge; it was not compared with your notes" : "这一条来自常识，没有对照笔记"]);
await page.shot("5-known");
await finish();
