// S4+: one panel (design boards 7–9): tabs, columns ↔ list, 钉到面板, 钉住, which small lanterns show.
// variants: zh en
import { start } from "../kit.mjs";
const { page, L, sleep, eq, EN, finish } = await start("plugin", { width: 900, height: 640 });
await page.evaluate(() => localStorage.clear());
await page.evaluate(() => { document.getElementById("ed").style.height = "610px"; });
const plain = "# 日记\n\n今天下雨。";
await L("set", plain); await sleep(120);
const doc = "# 第一章 极限与连续\n\n函数极限的 ε-δ 定义：对任意 ε > 0，总存在 δ > 0。\n\n夹逼定理可以用来求某些不好直接算的极限。\n\n最后一行。";
const end = s => doc.indexOf(s) + s.length;
await L("set", doc); await sleep(100);
await L("ask", end("δ > 0。"), "为什么 x 趋于无穷时它等于 0？", true);
await L("ask", end("的极限。"), "夹逼定理要哪些条件", true);
await L("ok", "为什么 x 趋于无穷", "分子被夹在 −1 和 1 之间，分母越来越大，所以趋于 0。");
await L("cur", doc.length); await sleep(150);
await L("past", true); await sleep(250);
eq("opened: the columns, top row = title + three tabs + 钉住 + Esc", [await L("q", ".tl-panel-title"), await L("q", ".tl-panel-tab"), (await L("q", ".tl-panel-col")).length, await L("q", ".tl-panel-pin")],
  [[EN ? "This note's discussions" : "本篇的讨论"], EN ? ["Working 1", "Ready 1", "Earlier 0"] : ["正在想 1", "好了 1", "以前的 0"], 1, [EN ? "Keep open" : "固定"]]);
await page.shot("1-cols");
await page.mouse.click(...(await L("at", ".tl-panel-tab", 0))); await sleep(200);
eq("正在想 tab: the list, the one at work", [(await L("q", ".tl-panel-col")).length > 0 && (await page.evaluate(() => getComputedStyle(document.querySelector(".tl-panel-cols")).display)) !== "none", (await L("pastRows")).length, (await L("focusIn")).includes("tl-past-list")], [false, 1, true]);
await page.keyboard.press("Tab"); await sleep(150);
eq("Tab in the list → 好了: the columns again", [await page.evaluate(() => document.querySelector(".tl-panel").classList.contains("is-list")), (await L("q", ".tl-panel-col")).length], [false, 1]);
await page.shot("2-back");
// 钉到面板 from the discussion open at its place (still thinking)
await L("take", end("的极限。")); await sleep(200);
await page.mouse.click(...(await L("dots")).find(d => d.say.includes("夹逼") || d.say.includes("squeeze")).xy); await sleep(200); // its 灯痕 opens it
const pinBtn = await L("at", ".cm-content .tl-talk-pin");
eq("open discussion at its place has 钉到面板 (not in the panel's columns)", [!!pinBtn, (await L("q", ".tl-panel .tl-talk-pin")).length === 0 || await page.evaluate(() => getComputedStyle(document.querySelector(".tl-panel .tl-talk-pin")).display === "none")], [true, true]);
await page.mouse.click(...pinBtn); await sleep(250);
const heads = await L("q", ".tl-panel-colhead .tl-panel-req");
eq("钉到面板: it is a column now, while AI still writes; folded at its place", [heads.length, heads.some(h => h.includes("夹逼定理要哪些条件")), (await L("q", ".cm-content .tl-talk.is-open")).length], [2, true, 0]);
// the ? key sheet (user 12-22: no long black tooltip): opened by ?, light, in groups; Esc in the line closes it
{
  await page.focus(".tl-panel .tl-talk-input"); await sleep(80);
  const q = await page.evaluate(() => { const b = document.querySelector(".tl-panel .tl-talk-keyall"); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, b.textContent]; });
  await page.mouse.click(q[0], q[1]); await sleep(150);
  const sheet = await page.evaluate(() => [...document.querySelectorAll(".tl-panel .tl-keyhead")].map(e => e.textContent));
  eq("? opens the key sheet in groups", [q[2], sheet], ["?", EN ? ["In an answer", "In the line to ask in", "The panel"] : ["在回答里", "在追问行", "面板"]]);
  await page.shot("2c-keys");
  await page.focus(".tl-panel .tl-talk-input"); await page.keyboard.press("Escape"); await sleep(120);
  eq("Esc in the line: the sheet closes first", await page.evaluate(() => !!document.querySelector(".tl-panel .tl-keytable")), false);
}
await page.shot("3-pinned");
await L("ok", "夹逼定理要哪些条件", "两边夹住，两边极限相等，中间也就相等。"); await sleep(250);
eq("its answer comes back in the column", (await L("q", ".tl-panel-col .tl-talk-body")).some(t => t.includes("两边夹住")), true);
// Digits go between the columns on screen (retest 12-27: 2 stayed in the first one)
{
  const at = () => page.evaluate(() => { const cols = [...document.querySelectorAll(".tl-panel-col")]; return [cols.indexOf(document.activeElement.closest(".tl-panel-col")), cols.findIndex(c => c.classList.contains("is-active"))]; });
  const num = i => page.evaluate(i => document.querySelectorAll(".tl-panel-colhead .tl-panel-label")[i].textContent, i), went = [];
  await page.evaluate(() => document.querySelector(".tl-panel-col .tl-talk-body").focus()); await sleep(150);
  for (const i of [1, 0, 1]) { await page.keyboard.press(await num(i)); await sleep(200); went.push(await at()); }
  eq("a number: the keys go into that column, there and back", went, [[1, 1], [0, 0], [1, 1]]);
  eq("the bin beside the other icons has no box of its own", await page.evaluate(() => [...document.querySelectorAll(".tl-panel-colhead .tl-talk-remove")].map(b => { const s = getComputedStyle(b); return [s.borderTopWidth, s.boxShadow, s.backgroundColor]; })), [["0px", "none", "rgba(0, 0, 0, 0)"], ["0px", "none", "rgba(0, 0, 0, 0)"]]);
  const counts = async () => (await L("q", ".tl-panel-tab")).map(t => Number(/\d+$/.exec(t)[0])), cols = await counts();
  await page.keyboard.press("l"); await sleep(250);
  eq("each discussion is counted once, with the columns and with the list", [cols, (await counts()).reduce((a, b) => a + b)], [[0, 2, 0], 2]);
  await page.mouse.click(...(await L("at", ".tl-panel-tab", 1))); await sleep(250);
}
// 钉住 the panel: its columns leaving leaves the list up
await page.mouse.click(...(await L("at", ".tl-panel-pin"))); await sleep(100);
eq("钉住 → 已钉住 (kept on this device)", [await L("q", ".tl-panel-pin"), await page.evaluate(() => localStorage.getItem("tex-lantern-panel-pinned"))], [[EN ? "Fixed" : "已固定"], "1"]);
await page.mouse.click(...(await L("at", ".tl-win-close"))); await sleep(150);
eq("✕ on one of two: it leaves the panel and stays out", (await L("q", ".tl-panel-colhead .tl-panel-req")).length, 1);
await page.mouse.click(...(await L("at", ".tl-win-close"))); await sleep(150);
eq("pinned, last column closed: the panel stays, on the list", [await page.evaluate(() => !!document.querySelector(".tl-panel.is-list")), (await L("q", ".tl-panel-tab.is-on")).length], [true, 1]);
await page.shot("4-list");
await page.keyboard.press("Escape"); await sleep(150);
eq("Esc in the list: the panel goes, keys back in the note", [await page.evaluate(() => !!document.querySelector(".tl-panel")), (await L("focusIn")).includes("cm-content")], [false, true]);
// Which small lanterns show is a choice in the settings (nothing at the top right of the note any more, user 12-27)
await L("show", "all"); await sleep(150);
const all = (await L("q", ".cm-content .tl-lamp-at")).length;
await L("show", "off"); await sleep(150);
eq("all shows the read ones too; none hides every lantern; the note unchanged", [all >= 1, (await L("q", ".cm-content .tl-lamp-at")).length, await L("doc") === doc], [true, 0, true]);
// spec v0.9 T6: 📌 固定 never brings the panel up by itself; open, a new answer comes in as a chip; one-line mode
await L("ask", end("最后一行。"), "这一行要不要删", true);
await L("ok", "这一行要不要删", "可以留着，作为结尾。"); await sleep(250);
eq("固定 on, panel put away: a new answer does not bring it up", [await page.evaluate(() => localStorage.getItem("tex-lantern-panel-pinned")), await page.evaluate(() => !!document.querySelector(".tl-panel"))], ["1", false]);
await L("past", true); await sleep(250);
const before = await L("q", ".tl-panel-colhead .tl-panel-req");
await L("ask", end("极限与连续"), "δ 和 ε 有什么关系", true);
await L("ok", "δ 和 ε 有什么关系", "δ 依赖于 ε。" + "\n\n先给定 ε，再去找 δ。".repeat(12)); await sleep(250);
eq("panel open: the new answer is a chip, the columns you read stay", [await L("q", ".tl-panel-colhead .tl-panel-req"), (await L("q", ".tl-panel-chip")).some(t => t.includes("δ 和 ε"))], [before, true]);
await page.shot("6-chip");
// a chip dragged onto a column goes into that column (spec v0.9 T6 「拖到某栏」)
{
  const chipAt = await page.evaluate(() => { const c = [...document.querySelectorAll(".tl-panel-chip")].find(x => x.textContent.includes("δ 和 ε")); const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const colAt = await page.evaluate(() => { const c = document.querySelector(".tl-panel-col"); const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, c.querySelector(".tl-panel-req")?.textContent]; });
  await page.mouse.move(chipAt[0], chipAt[1]); await page.mouse.down(); await page.mouse.move(colAt[0], colAt[1], { steps: 8 }); await page.mouse.up(); await sleep(250);
  const reqs = await L("q", ".tl-panel-colhead .tl-panel-req");
  eq("dragged onto a column: it shows there now", reqs.some(t => t.includes("δ 和 ε")), true);
}
const edge = await L("at", ".tl-panel-edge");
await page.mouse.move(edge[0], edge[1]); await page.mouse.down(); await page.mouse.move(edge[0], edge[1] + 400, { steps: 8 }); await page.mouse.up(); await sleep(200);
eq("dragged down past its least height: one line, each discussion short with its 灯痕, ▴", [await page.evaluate(() => !!document.querySelector(".tl-panel.is-oneline")), (await L("q", ".tl-panel-one")).length >= 2, (await L("q", ".tl-panel-unfold")).length], [true, true, 1]);
eq("one line is one line high", await page.evaluate(() => document.querySelector(".tl-panel").offsetHeight < 60), true);
await page.shot("7-oneline");
await page.mouse.click(...(await L("at", ".tl-panel-one", 0))); await sleep(200);
eq("a click on one: just that one opens for a look", [await page.evaluate(() => !!document.querySelector(".tl-panel.is-oneline")), (await L("q", ".tl-panel-col")).length], [false, 1]);
await page.keyboard.press("Escape"); await sleep(200);
eq("Esc: back to one line (not closed)", await page.evaluate(() => !!document.querySelector(".tl-panel.is-oneline")), true);
const e2 = await L("at", ".tl-panel-edge");
await page.mouse.move(e2[0], e2[1]); await page.mouse.down(); await page.mouse.move(e2[0], e2[1] + 60, { steps: 4 }); await page.mouse.up(); await sleep(200);
eq("one line dragged lower: the panel closes", await page.evaluate(() => !!document.querySelector(".tl-panel")), false);
await L("past", true); await sleep(250);
eq("opened again: still one line (kept on this device)", await page.evaluate(() => !!document.querySelector(".tl-panel.is-oneline")), true);
await page.mouse.click(...(await L("at", ".tl-panel-unfold"))); await sleep(200);
eq("▴: the panel opens up for good", [await page.evaluate(() => !!document.querySelector(".tl-panel.is-oneline")), await page.evaluate(() => localStorage.getItem("tex-lantern-panel-oneline"))], [false, null]);
// at its least height the line with the keys is whole (its lower half was cut off, user 12-26)
{
  const e3 = await L("at", ".tl-panel-edge"), h = await page.evaluate(() => document.querySelector(".tl-panel").offsetHeight);
  await page.mouse.move(e3[0], e3[1]); await page.mouse.down(); await page.mouse.move(e3[0], e3[1] + h * 0.35, { steps: 6 }); await page.mouse.up(); await sleep(250);
  eq("least height: the line with the keys is not cut, the discussions still have room", await page.evaluate(() => {
    const k = document.querySelector(".tl-panel-keys"), p = document.querySelector(".tl-panel").getBoundingClientRect(), c = document.querySelector(".tl-panel-cols");
    return [k.scrollHeight <= k.clientHeight, k.getBoundingClientRect().bottom <= p.bottom + 0.5, c.clientHeight > 40];
  }), [true, true, true]);
  await page.shot("8-least");
}
await finish();
