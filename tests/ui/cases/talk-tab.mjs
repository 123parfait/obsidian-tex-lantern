// A discussion in a tab of its own: carried draft, streaming, going back, new and temporary ones, linking, inserting.
// variants: zh en dark phone
import { start } from "../kit.mjs";
const { sleep, eq, ok, EN, PHONE, open, finish } = await start("tab", phone => (phone ? { width: 414, height: 800 } : { width: 1226, height: 650 }));
const shot = (page, name) => page.shot(name);
const doc = EN ? "# Limits and continuity\n\nWhen the top stays bounded and the bottom grows without end, the squeeze theorem gives the limit.\n\n$$\\lim_{x\\to\\infty} \\frac{\\sin x}{x} = 0$$\n\nThe formula above says the top is bounded.\n\n## Example\n\nDoes it still hold with cos x on top?"
  : "# 极限与连续\n\n当分子有界、分母趋于正无穷时，可以用夹逼定理求极限。\n\n$$\\lim_{x\\to\\infty} \\frac{\\sin x}{x} = 0$$\n\n上式说明分子有界。\n\n## 例题\n\n如果把分子换成 cos x，结论还成立吗？";
const Q1 = EN ? "Why is this limit 0?" : "为什么这个极限等于 0？", Q2 = EN ? "Must I write both bounds?" : "一定要写出上下两边吗？";
const A1 = EN ? "The top keeps swinging, but its size never goes past 1.\n\n$$-\\frac{1}{x} \\le \\frac{\\sin x}{x} \\le \\frac{1}{x}$$\n\nAs x grows, both ends go to 0, so by the squeeze theorem the middle goes to 0 too."
  : "关键在于，分子虽然一直振荡，绝对值却不会超过 1。\n\n$$-\\frac{1}{x} \\le \\frac{\\sin x}{x} \\le \\frac{1}{x}$$\n\n当 x 趋于正无穷时，左右两端都趋于 0。由夹逼定理，中间的极限也是 0。";
const A2 = EN ? "You can also bound the size directly. Once its upper bound goes to 0, the expression goes to 0.\n\n$$0 \\le \\left|\\frac{\\sin x}{x}\\right| \\le \\frac{1}{x}$$"
  : "也可以直接估计绝对值。只要证明它的上界趋于 0，就能说明原式趋于 0。\n\n$$0 \\le \\left|\\frac{\\sin x}{x}\\right| \\le \\frac{1}{x}$$";
const at = EN ? doc.indexOf("bounded.\n\n## ") + 8 : doc.indexOf("分子有界。\n\n## ") + 5;

const { page, L } = await open();
await L("set", doc); await sleep(150);
await L("ask", at, Q1, true); await sleep(50);
await L("ok", Q1, A1); await sleep(200);
const talk = (await L("talks"))[0];
// open the box (click the lamp) and type half a follow-up
if (!PHONE) {
  const dot = (await L("dots"))[0];
  await page.mouse.click(dot.xy[0], dot.xy[1]); await sleep(250);
  eq("box opens at its place", await L("boxes"), 1);
  await page.click(".cm-content .tl-talk-input"); await page.keyboard.type(EN ? "Must I write" : "一定要写"); await sleep(50);
  await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft");
  const before = await L("focusIn");
  await page.hover(".cm-content .tl-talk-head"); await sleep(120);
  await shot(page, "01-box-with-tab-button");
  // ⧉ 在标签页打开
  await page.evaluate(() => document.querySelector(".cm-content .tl-talk-totab").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
  await sleep(400);
  const tabs = await L("tabs");
  eq("one tab, for that discussion", tabs.map(t => t.talk), [talk]);
  eq("the box in the note is gone (one place at a time)", await L("boxes"), 0);
  const f = await L("focusIn");
  eq("the half typed line came along, caret where it was", [f.inTab, f.value, f.sel], [true, before.value, before.sel]);
  eq("the lamp says it is in a tab", (await L("lamps")).map(l => l.tab), [true]);
  ok("its card on the lantern: open in a tab", (await L("dots"))[0]?.say.includes(EN ? "open in a tab" : "在标签页里"), await L("dots"));
  await shot(page, "02-tab-carried-draft");
  // finish typing and send from the tab
  await page.keyboard.press("End"); await page.keyboard.type(EN ? " both bounds?" : "出上下两边吗？");
  await page.keyboard.press("Enter"); await sleep(250);
  eq("follow-up went out", (await L("sent")).length, 2);
  await shot(page, "03-tab-waiting");
  await L("ok", EN ? "both bounds" : "上下两边", A2); await sleep(500);
  eq("two rounds in the tab", await L("q", ".tl-tab-q"), [Q1, EN ? "Must I write both bounds?" : "一定要写出上下两边吗？"]);
  await shot(page, "04-tab-two-rounds");
  eq("row: source and place", (await L("q", ".tl-tab-source"))[0], EN ? "↗ 高等数学笔记 · the sentence \"The formula above says t…\"" : "↗ 高等数学笔记 · 「上式说明分子有界」那句");
  eq("tab title = first question", (await L("tabs"))[0].title, Q1);
}

if (!PHONE) {
  // 查看发送内容: the earlier rounds go along; 参考范围 整篇笔记 sends the whole note
  await page.click(".tl-talk.in-tab .tl-talk-input"); await page.keyboard.type(EN ? "And with cos x?" : "换成 cos x 呢？");
  const chips = await page.$$(".tl-tab-foot button");
  await chips[2].click(); await sleep(150);
  const m = await L("modal");
  ok("sent text: has the question and the earlier rounds", m && m.pre.includes(EN ? "And with cos x?" : "换成 cos x 呢？") && m.pre.includes(EN ? "Earlier in this discussion" : "Earlier in this discussion"), m?.pre?.slice(0, 200));
  await shot(page, "05-sent-text");
  await L("closeModal"); await sleep(80);
  await chips[0].click(); await sleep(100);
  eq("笔记范围 menu", (await L("menu")).slice(0, 4).map(t => /^(?:✓ )?(Auto|This note|This folder|The whole vault|自动|这一篇|这个文件夹|整个笔记库)/.exec(t)?.[1]), EN ? ["Auto", "This note", "This folder", "The whole vault"] : ["自动", "这一篇", "这个文件夹", "整个笔记库"]);
  await L("pick", EN ? "This note" : "只读这里"); await sleep(80);
  eq("chip says it", (await L("q", ".tl-tab-foot button"))[0], EN ? "Notes: this note ▾" : "笔记范围：这一篇 ▾");
  await page.click(".tl-talk.in-tab .tl-talk-input"); await page.keyboard.press("Enter"); await sleep(200);
  ok("whole note went with it", (await L("sent")).at(-1).includes(EN ? "Does it still hold with cos x" : "如果把分子换成 cos x"));
  // close while it is still answering: nothing ends, the answer lands in the record
  await L("close"); await sleep(200);
  eq("tab closed", (await L("tabs")).length, 0);
  eq("its question still at work", await L("live", talk), "running");
  await L("ok", EN ? "And with cos x?" : "换成 cos x 呢？", EN ? "Yes, |cos x| ≤ 1 as well." : "成立，|cos x| 同样不超过 1。"); await sleep(300);
  await L("flush"); await sleep(50);
  eq("answer kept after the tab closed", (await L("hist")).map(h => h.rounds), [3]);
  eq("lamp no longer in a tab", (await L("lamps")).map(l => l.tab), [false]);
  // a second discussion; lamp click while its tab is open brings the tab to the front
  const at2 = EN ? doc.indexOf("grows without end") : doc.indexOf("分母趋于正无穷");
  await L("ask", at2, EN ? "What is a bound?" : "什么叫有界？", true); await L("ok", EN ? "What is a bound?" : "什么叫有界？", EN ? "A number it never goes past." : "存在一个数，它永远不超过。"); await sleep(200);
  const [t1, t2] = await L("talks");
  await L("toTab", t2); await sleep(250); await L("toTab", t1); await sleep(250);
  eq("two tabs, side by side group", (await L("tabs")).map(t => t.talk), [t2, t1]);
  await L("toTab", t2); await sleep(150);
  eq("same discussion again: its tab comes to the front, no second one", (await L("tabs")).map(t => [t.talk, t.active]), [[t2, true], [t1, false]]);
  const d = (await L("dots")).find(x => x.say.includes(EN ? "squeeze" : "夹逼") || true);
  await page.mouse.click((await L("dots"))[0].xy[0], (await L("dots"))[0].xy[1]); await sleep(150);
  ok("lamp click switches tabs (no box opens)", (await L("boxes")) === 0 && (await L("tabs")).some(t => t.active), await L("tabs"));
  // ↗ back to its place: the line lights up for a moment
  await L("close", -1); await L("close", -1); await sleep(100);
  await L("toTab", t1); await sleep(250);
  await page.click(".tl-tab-source"); await sleep(250);
  ok("↗ lights the line at its place", (await L("q", ".cm-line.tl-flash")).length === 1, await L("q", ".cm-line.tl-flash"));
  await shot(page, "06-back-to-place");
  // 在原处展开: the tab closes and the box opens there
  await page.click(".tl-tab-more"); await sleep(100);
  ok("⋯ has 在原处展开", (await L("menu")).some(x => x.includes(EN ? "Open at its place" : "在原处展开")), await L("menu"));
  await shot(page, "07-more-menu");
  await L("pick", EN ? "Open at its place" : "在原处展开"); await sleep(250);
  eq("back in the note", [(await L("tabs")).length, await L("boxes")], [0, 1]);
}
{ // 新的讨论: no note, kept in 最近的讨论, then linked into a note
  const { page, L } = await open();
  await L("set", doc); await sleep(100);
  await L("cmd", "new-discussion"); await sleep(250);
  eq("new tab, empty page", [(await L("tabs")).map(t => t.title), await L("q", ".tl-tab-empty h2")], [[EN ? "New discussion" : "新的讨论"], [EN ? "What would you like to talk about?" : "想聊些什么？"]]);
  await shot(page, "08-new-empty");
  await page.click(".tl-tab-compose textarea"); await page.keyboard.type(EN ? "How do I show a limit does not exist?" : "怎么证明一个极限不存在？"); await page.click(".tl-tab-compose button"); await sleep(250);
  const p0 = (await L("sent")).at(-1);
  ok("sent with no note text", p0.includes(EN ? "belongs to no note yet" : "belongs to no note yet") && !p0.includes(EN ? "squeeze" : "夹逼"), p0.slice(0, 300));
  await L("ok", EN ? "does not exist" : "极限不存在", EN ? "Find two paths that give different values." : "找两条路径，让它们趋于不同的值。"); await sleep(400);
  await L("flush"); await sleep(50);
  const h = await L("hist");
  ok("kept with no note (no .md made)", h.length === 1 && h[0].note.startsWith("tl-talk:"), h);
  eq("tab title is the question", (await L("tabs"))[0].title, EN ? "How do I show a limit does not exist?" : "怎么证明一个极限不存在？");
  eq("row offers 关联笔记…", (await L("q", ".tl-tab-source"))[0], EN ? "Link to a note…" : "关联笔记…");
  await shot(page, "09-new-answered");
  // 插入 with text selected in the note: asked first, never replaced unasked (user, 12-20)
  const word = EN ? "squeeze" : "夹逼", wi = doc.indexOf(word);
  await L("select", wi, wi + word.length); await sleep(300);
  eq("its button names the note", (await L("q", ".tl-tab-view .tl-talk-insert"))[0], EN ? "Put into “高等数学笔记”" : "插入到「高等数学笔记」");
  await page.click(".tl-tab-view .tl-talk-insert"); await sleep(150);
  eq("selected text: 替换 / 插在后面 asked, note untouched", [await L("menu"), await L("doc")], [EN ? ["Replace the selected text", "Put after the selection"] : ["替换选中文字", "在选区后插入"], doc]);
  await shot(page, "09b-insert-asks");
  await L("pick", EN ? "after the selection" : "在选区后插入"); await sleep(150);
  const d1 = await L("doc");
  ok("put after it, the selected word still there", d1.includes(word) && d1.includes(EN ? "Find two paths" : "找两条路径") && d1.length > doc.length, d1);
  await L("set", doc); await sleep(150);
  await L("cur", doc.length);
  await page.click(".tl-tab-source"); await sleep(300);
  const h2 = await L("hist");
  ok("linked into the note at the cursor", h2[0].note === "高等数学笔记.md" && !h2[0].lost, h2);
  eq("its lamp is in the note now, tab follows it", [(await L("lamps")).length, (await L("tabs")).length, (await L("lamps"))[0]?.talk === (await L("tabs"))[0]?.talk], [1, 1, true]);
  eq("note text untouched", await L("doc"), doc);
  await shot(page, "10-linked");
}
{ // 临时讨论: never written; closing forgets it
  const { page, L } = await open();
  await L("cmd", "new-temp-discussion"); await sleep(250);
  await page.click(".tl-tab-compose textarea"); await page.keyboard.type(EN ? "Quick check" : "随便问问"); await page.click(".tl-tab-compose button"); await sleep(200);
  await L("ok", EN ? "Quick check" : "随便问问", EN ? "Sure." : "好的。"); await sleep(400);
  await L("flush"); await sleep(50);
  eq("temporary: nothing kept", (await L("hist")).length, 0);
  eq("says so above the box", await L("q", ".tl-tab-info"), [EN ? "Temporary · not kept when closed" : "临时讨论 · 关闭后不保存"]);
  await shot(page, "11-temp");
  const talk = (await L("tabs"))[0].talk;
  await L("close"); await sleep(150);
  eq("closed: forgotten", await L("rounds", talk), -1);
}

if (!PHONE) { // 原文位置已失效: opened from 最近的讨论, goes on in its tab with no note text; the note is untouched
  const { page, L } = await open();
  await L("set", doc); await sleep(100);
  await L("ask", at, Q1, true); await L("ok", Q1, A1); await sleep(200);
  await L("del", 0, doc.length); await sleep(100); await L("set", EN ? "# Another page\n\nSomething else." : "# 另一页\n\n别的内容。"); await sleep(200); await L("flush"); await sleep(50);
  ok("its place is gone: kept as lost", (await L("hist"))[0]?.lost === true, await L("hist"));
  eq("最近的讨论 lists it", await L("recent"), [Q1]);
  await L("chooseRecent", 0); await sleep(300);
  eq("opens in a tab", (await L("tabs")).length, 1);
  eq("row says the place is gone", (await L("q", ".tl-tab-source"))[0], EN ? "Its place is gone · link again" : "原文位置已失效 · 重新关联");
  await page.click(".tl-talk.in-tab .tl-talk-input"); await page.keyboard.type(EN ? "Say it once more" : "再讲一遍"); await page.keyboard.press("Enter"); await sleep(200);
  const pr = (await L("sent")).at(-1);
  ok("goes on: rounds along, no note text", pr.includes(EN ? "Say it once more" : "再讲一遍") && pr.includes("Earlier in this discussion") && !pr.includes("⟨HERE⟩"), pr.slice(0, 200));
  await L("ok", EN ? "Say it once more" : "再讲一遍", EN ? "Again: bounded top, growing bottom." : "再说一遍：分子有界，分母变大。"); await sleep(400); await L("flush"); await sleep(50);
  eq("kept, still lost, two rounds", (await L("hist")).map(h => [h.lost, h.rounds]), [[true, 2]]);
  await shot(page, "12-lost-goes-on");
}
{ // a long discussion: every round is there; the last ten read in full, earlier ones are one line until you open them
  const { page, L } = await open();
  await L("set", doc); await sleep(100);
  await L("ask", at, Q1, true); await L("ok", Q1, A1); await sleep(200);
  await L("toTab", (await L("talks"))[0]); await sleep(300);
  const say = async i => { const q = (EN ? "Step number " : "第几步 ") + i + "."; await page.click(".tl-talk.in-tab .tl-talk-input"); await page.keyboard.type(q); await page.click(".tl-talk.in-tab .tl-talk-send"); await sleep(60); await L("ok", q, (EN ? "This is answer " : "这是回答 ") + i + "。"); await sleep(90); };
  const rows = () => page.evaluate(() => [...document.querySelectorAll(".tl-talk.in-tab .tl-talk-round")].map(r => r.classList.contains("is-folded") ? "-" : "+").join(""));
  for (let i = 2; i <= 13; i++) await say(i);
  await sleep(200);
  eq("13 rounds: all there, the first three in one line", await rows(), "---" + "+".repeat(10));
  ok("a folded one says its question", (await page.evaluate(() => document.querySelector(".tl-talk.in-tab .is-folded").textContent)).includes(Q1.slice(0, 6)));
  await page.evaluate(() => { document.querySelector(".tl-talk.in-tab .tl-talk-body").scrollTop = 0; }); await sleep(80);
  await shot(page, "15-long");
  const click = () => page.evaluate(() => { const r = document.querySelectorAll(".tl-talk.in-tab .tl-talk-round")[1]; for (const t of ["pointerdown", "pointerup", "click"]) r.dispatchEvent(new PointerEvent(t, { bubbles: true })); });
  await click(); for (let i = 0; i < 20 && (await rows())[1] === "-"; i++) await sleep(100);
  eq("a click opens it in place", await rows(), "-+-" + "+".repeat(10));
  ok("with its answer", (await page.evaluate(() => document.querySelectorAll(".tl-talk.in-tab .tl-talk-round")[1].textContent)).includes(EN ? "This is answer 2" : "这是回答 2"));
  await shot(page, "16-long-opened");
}
if (!PHONE) { // panel column ⧉
  const { page, L } = await open();
  await L("set", doc); await sleep(100);
  await L("ask", at, Q1, true); await L("ask", doc.indexOf(EN ? "grows" : "分母"), EN ? "What is a bound?" : "什么叫有界？", true);
  await L("ok", Q1, A1); await L("ok", EN ? "What is a bound?" : "什么叫有界？", "…"); await sleep(300);
  await L("cur", 0); await L("panel"); await sleep(300); await shot(page, "13-panel-before");
  ok("panel column has ⧉", await L("toPanelTab"), await L("q", ".tl-panel-col"));
  await sleep(400);
  eq("one tab, one column left in the panel", [(await L("tabs")).length, (await L("q", ".tl-panel-col")).length], [1, 1]);
}

if (PHONE) {
  const { page, L } = await open();
  await L("set", doc); await sleep(100);
  await L("ask", at, Q1, true); await L("ok", Q1, A1); await sleep(200);
  const talk = (await L("talks"))[0];
  await L("toTab", talk); await sleep(400);
  eq("phone: opens as a tab", (await L("tabs")).length, 1);
  const vis = await page.evaluate(() => [...document.querySelectorAll(".tl-tab-view .tl-talk-actions button, .tl-tab-more, .tl-talk-send")].map(b => getComputedStyle(b).opacity));
  ok("phone: every action shows without hover", vis.length >= 4 && vis.every(o => o === "1"), vis);
  const box = await page.evaluate(() => { const r = document.querySelector(".tl-talk.in-tab .tl-talk-ask").getBoundingClientRect(); return [Math.round(r.bottom), innerHeight]; });
  ok("phone: the box sits at the bottom", box[0] > 700, box);
  await shot(page, "14-phone");
  // formulas the renderer left as text are drawn anyway
  await L("rawMath", true); await L("ok", Q1, A1); await L("close"); await sleep(150); await L("toTab", talk); await sleep(400);
  const m = await page.evaluate(() => { const a = document.querySelector(".tl-tab-view .tl-talk-a"); return [a?.querySelectorAll(".math").length ?? 0, (a?.textContent ?? "").includes("$$")]; });
  ok("phone: formulas left as text are drawn by the math renderer", m[0] >= 1 && !m[1], m);
}
{ // S9 选中工具栏 on an AI answer: right above the words; ✦ asks only when pressed; no bar inside a formula
  const { page, L } = await open();
  await L("set", doc); await sleep(100);
  await L("ask", at, Q1, true); await L("ok", Q1, A1); await sleep(200);
  await L("toTab", (await L("talks"))[0]); await sleep(400);
  const selectIn = (pick) => page.evaluate((pick) => {
    const a = document.querySelector(".tl-tab-view .tl-talk-a"), d = document;
    const el = pick === "math" ? a.querySelector(".katex-html, .math") : a.querySelector(".tl-talk-s p, .tl-talk-s");
    const walk = d.createTreeWalker(el, NodeFilter.SHOW_TEXT); const t = walk.nextNode();
    const r = d.createRange(); r.setStart(t, 0); r.setEnd(t, Math.min(t.nodeValue.length, pick === "math" ? 1 : 6));
    const s = d.getSelection(); s.removeAllRanges(); s.addRange(r);
    a.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); return s.toString();
  }, pick);
  const words = await selectIn("text"); await sleep(150);
  const btns = await L("q", ".tl-tab-view .tl-talk-abar .tl-selbar-btn");
  if (PHONE) { // the system's own menu is over the words: no bar of ours, the row under the answer acts on them
    eq("phone: no bar over the words", btns.length, 0);
    await shot(page, "17-answer-bar");
    await page.click(".tl-tab-view .tl-tab-quote"); await sleep(150);
    const card = (await L("q", ".tl-tab-view .tl-talk-quote")).join("");
    ok("phone: 引用 below takes just those words", card.includes(words.trim().slice(0, 3)) && !card.includes(EN ? "both ends" : "夹逼"), card);
  } else {
    eq("selected words: the bar, 插入正文 · 引用 · ✦ 改写 · ✦ 解释 · 忽略这句 · ⋯", btns.length, 6);
    const pos = await page.evaluate(() => { const b = document.querySelector(".tl-talk-abar").getBoundingClientRect(), r = getSelection().getRangeAt(0).getBoundingClientRect(); return [Math.round(b.bottom - r.top), Math.round(b.top - r.bottom)]; });
    ok("right by the words (above, or below on the first line)", (pos[0] <= 2 && pos[0] >= -12) || (pos[1] >= 0 && pos[1] <= 12), pos);
    await shot(page, "17-answer-bar");
    const n0 = (await L("sent")).length;
    await page.click(".tl-talk-abar .tl-selbar-btn:nth-child(2)"); await sleep(150);
    ok("引用: a card on the next question, nothing sent", (await L("q", ".tl-tab-view .tl-talk-quote")).join("").includes(words.trim().slice(0, 3)) && (await L("sent")).length === n0, await L("q", ".tl-tab-view .tl-talk-quote"));
    await selectIn("text"); await sleep(150);
    await page.evaluate(t => [...document.querySelectorAll(".tl-talk-abar .tl-selbar-btn.is-ai")].find(b => b.textContent.includes(t))?.dispatchEvent(new MouseEvent("click", { bubbles: true })), EN ? "Explain" : "解释"); await sleep(250);
    const pr = (await L("sent")).at(-1) ?? "";
    ok("✦ 解释: asked once pressed, the words along", (await L("sent")).length === n0 + 1 && pr.includes(EN ? "Explain this part." : "解释一下这部分。") && pr.includes(words.trim().slice(0, 3)), pr.slice(-400));
    await L("ok", EN ? "Explain this part." : "解释一下这部分。", EN ? "It means the top stays small." : "意思是分子一直很小。"); await sleep(300);
    await selectIn("math"); await sleep(150);
    eq("inside a formula: no bar (that comes with formula editing)", (await L("q", ".tl-talk-abar")).length, 0);
  }
}
if (!PHONE) { // S8 相关笔记: found on this computer, each says why; added as a card, sent only when you send
  const { page, L } = await open();
  await L("set", doc); await sleep(100);
  await L("ask", at, Q1, true); await L("ok", Q1, A1); await sleep(200);
  const me = "高等数学笔记.md";
  const V = EN ? [
    { path: me, text: doc, tags: ["#calculus"], links: ["Squeeze theorem.md"] },
    { path: "Squeeze theorem.md", text: "If g ≤ f ≤ h and both ends tend to L, so does f.", headings: ["Statement", "Proof"] },
    { path: "Limits of sequences.md", text: "See the note on limits.", links: [me] },
    { path: "Derivatives.md", text: "Rate of change.", tags: ["#calculus"] },
    { path: "Small quantities.md", text: "Comparing them.", headings: ["Comparing limits"] },
    { path: "Shopping.md", text: "milk, bread" },
    { path: "Private/Limit diary.md", text: "limit limit limit" } ]
  : [
    { path: me, text: doc, tags: ["#微积分"], links: ["夹逼定理.md"] },
    { path: "夹逼定理.md", text: "若 g ≤ f ≤ h，且两端极限相同，则中间的极限也相同。", headings: ["定理", "证明"] },
    { path: "数列极限.md", text: "见极限笔记。", links: [me] },
    { path: "导数入门.md", text: "变化率。", tags: ["#微积分"] },
    { path: "无穷小.md", text: "比较它们。", headings: ["极限的比较"] },
    { path: "购物清单.md", text: "牛奶 面包" },
    { path: "私密/极限日记.md", text: "极限 极限 极限" } ];
  await L("vault", V);
  await L("setting", "aiOffPaths", ["私密", "Private"]);
  const talk = (await L("talks"))[0];
  await L("toTab", talk); await sleep(400);
  const n0 = (await L("sent")).length;
  await page.click(".tl-tab-refs"); await sleep(150);
  ok("参考 ▾ offers 相关笔记", await L("pick", EN ? "Related notes" : "相关笔记"), await L("menu")); await sleep(400);
  const rows = await page.evaluate(() => [...document.querySelectorAll(".tl-related-row")].map(r => [r.querySelector(".tl-related-name")?.textContent, r.querySelector(".tl-related-why")?.textContent]));
  ok("related: linked notes first, each says why", rows.length >= 4 && rows.slice(0, 2).map(r => r[0]).sort().join() === (EN ? ["Limits of sequences", "Squeeze theorem"] : ["夹逼定理", "数列极限"]).sort().join() && rows.every(r => r[1]), rows);
  ok("related: nothing unrelated, nothing from an AI-off folder", !rows.some(r => /购物|Shopping|日记|diary/.test(r[0])), rows);
  await shot(page, "15-related");
  await page.click(".tl-related-row"); await sleep(300);
  eq("chosen: a card on the next question, nothing sent", [(await L("q", ".tl-tab-view .tl-talk-card-name"))[0], (await L("sent")).length], [rows[0][0].length > 10 ? rows[0][0].slice(0, 10) + "…" : rows[0][0], n0]);
  await shot(page, "16-related-added");
}
await finish();
