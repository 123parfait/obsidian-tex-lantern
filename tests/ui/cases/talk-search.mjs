// 讨论搜索 (spec v0.9 T6): Alt+/ with nothing selected → groups; typing finds words in answers; Enter / Ctrl+Enter / Shift+Enter
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, shot, finish } = await start("tab", { width: 1226, height: 650 });
const doc = EN ? "# Limits\n\nThe squeeze theorem gives the limit.\n\n$$\\lim_{x\\to\\infty} \\frac{\\sin x}{x} = 0$$\n\nThe top is bounded.\n\n## Example\n\nDoes it still hold with cos x on top?\n\n" + "More text.\n\n".repeat(10) + "End."
  : "# 极限\n\n可以用夹逼定理求极限。\n\n$$\\lim_{x\\to\\infty} \\frac{\\sin x}{x} = 0$$\n\n上式说明分子有界。\n\n## 例题\n\n如果把分子换成 cos x，结论还成立吗？\n\n" + "其他内容。\n\n".repeat(10) + "结尾。";
const Q1 = EN ? "Why is this limit 0?" : "为什么这个极限等于 0？", Q2 = EN ? "Does cos work too?" : "换成 cos 也成立吗？";
const A1 = EN ? "The top keeps swinging, but its size never goes past 1." : "分子虽然一直振荡，绝对值却不会超过 1。";
const W = EN ? "swinging" : "振荡";
await L("set", doc); await sleep(150);
const at1 = doc.indexOf(EN ? "bounded." : "分子有界。") + (EN ? 8 : 5), at2 = doc.indexOf(EN ? "on top?" : "成立吗？") + (EN ? 7 : 4);
await L("ask", at1, Q1, true); await sleep(50); await L("ok", Q1, A1); await sleep(150);
await L("ask", at2, Q2, true); await sleep(150);
const talks = await L("talks");
eq("two discussions", talks.length, 2);
// Alt+/ at the end of the note, nothing selected → the search popup
await L("cur", doc.length); await sleep(50);
await page.keyboard.down("Alt"); await page.keyboard.press("/"); await page.keyboard.up("Alt"); await sleep(200);
const groups = await L("q", ".tl-search-group");
ok("Alt+/ with nothing selected opens the discussion search", (await L("q", ".tl-search-hit")).length >= 2, groups);
eq("groups: new answers, then at work", groups, EN ? ["New answers and failed ones", "At work"] : ["新回答和没写成的", "正在想"]);
eq("scope says this note", (await L("q", ".tl-search-scope"))[0], EN ? "This note" : "本篇");
await shot("01-groups");
// typing finds words inside answers
await page.keyboard.type(W); await sleep(150);
const snips = await page.evaluate(() => [...document.querySelectorAll(".tl-search-snip")].map(e => ({ t: e.textContent, m: e.querySelector("mark")?.textContent })));
eq("one hit, the word marked in its answer", snips.map(s => s.m), [EN ? "swinging" : "振荡"]);
await shot("02-found");
// Enter → its box opens in place
await page.evaluate(() => document.querySelector(".suggestion-item").click()); await sleep(250);
eq("chosen → the popup closes", await page.evaluate(() => !!document.querySelector(".prompt-input")?.isConnected), false);
eq("chosen → its box opens in place", await L("open"), [talks[0]]);
// Tab switches to all notes
await L("cur", doc.length);
await page.keyboard.down("Alt"); await page.keyboard.press("/"); await page.keyboard.up("Alt"); await sleep(200);
await page.keyboard.press("Tab"); await sleep(100);
eq("Tab → all notes", (await L("q", ".tl-search-scope"))[0], EN ? "All" : "全部");
await page.keyboard.press("Tab"); await sleep(100);
eq("Tab again → this note", (await L("q", ".tl-search-scope"))[0], EN ? "This note" : "本篇");
// the list does not move while open, even when an answer comes in
const before = await L("q", ".tl-search-q");
await L("ok", Q2, EN ? "Yes, cos is bounded too." : "成立，cos 也有界。"); await sleep(200);
await page.evaluate(() => document.querySelector(".prompt-input").dispatchEvent(new Event("input"))); await sleep(100);
eq("an answer coming in does not reorder the open list", await L("q", ".tl-search-q"), before);
// Shift+Enter → a tab
await page.keyboard.press("Escape"); await sleep(100);
await L("cur", doc.length);
await page.keyboard.down("Alt"); await page.keyboard.press("/"); await page.keyboard.up("Alt"); await sleep(200);
await page.keyboard.type(W); await sleep(100);
await page.keyboard.down("Shift"); await page.keyboard.press("Enter"); await page.keyboard.up("Shift"); await sleep(300);
eq("Shift+Enter → it opens in a tab", (await L("tabs")).map(t => t.talk), [talks[0]]);
await L("cur", doc.length);
await page.keyboard.down("Alt"); await page.keyboard.press("/"); await page.keyboard.up("Alt"); await sleep(200);
await page.keyboard.type(W); await sleep(100);
// Ctrl+Enter → 并排查看 (into the panel)
await page.keyboard.down("Control"); await page.keyboard.press("Enter"); await page.keyboard.up("Control"); await sleep(300);
ok("Ctrl+Enter → side by side in the panel", (await L("q", ".tl-panel-col, .tl-col")).length >= 1 || (await L("q", ".tl-ready-panel")).length >= 1, await L("q", "[class*=tl-panel]"));
await shot("03-side");
await finish();
