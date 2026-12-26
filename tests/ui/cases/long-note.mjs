// T7: a long note, 20 AI uses (10 discussions + 10 answers put in, with AI traces), then: typing speed, the note
// still plain text (copy = the note), search opens fast, the panel / traces bar work, nothing stuck at work.
// ~30 000 lines: headings, paragraphs, formulas, lists
import { start } from "../kit.mjs";
const { page, L, sleep, ok, finish } = await start("plugin", { width: 1100, height: 700, scale: 1 });
const parts = [];
for (let i = 0; i < 3000; i++) parts.push(`## 第 ${i} 节`, "", `这一段讨论第 ${i} 个例子，里面有公式 $a_${i} + b$ 和一些说明文字。`, "", "$$", `\\sum_{k=1}^{${i}} k = \\frac{${i}(${i}+1)}{2}`, "$$", "", `- 要点 ${i}`, "");
const doc = parts.join("\n");
await L("set", doc); await sleep(300);
ok("long note loaded", (await L("len")) === doc.length, { lines: parts.length, chars: doc.length });
const base = await L("bench", 300);
ok("typing at the end, no discussions: p95 < 16 ms", base.p95 < 16, base);
// 20 AI uses spread over the note
const lineEnd = i => { const s = `这一段讨论第 ${i} 个例子，里面有公式 $a_${i} + b$ 和一些说明文字。`; return doc.indexOf(s) + s.length; };
for (let k = 0; k < 10; k++) { await L("ask", lineEnd(k * 290 + 5), `问题${k}：这里为什么成立`, true); await L("ok", `问题${k}：`, `回答${k}：因为两边相等。`); }
for (let k = 0; k < 10; k++) { await L("ask", lineEnd(k * 290 + 150), `补充${k}`, false); await L("ok", `补充${k}`, `补充内容${k}。`); }
await sleep(300);
await L("traces", true); await sleep(100);
let put = 0;
for (let k = 0; k < 10; k++) if (await L("put", `补充${k}`)) put++;
await sleep(400);
const after = await L("doc");
ok("answers put in: their words are in the note", put === 10 && [...Array(10).keys()].every(k => after.includes(`补充内容${k}。`)), { put });
ok("the note holds no request signs or plugin text", !/;;/.test(after) && !after.includes("tl-"), null);
ok("AI traces bar: 10 places to check", (await L("q", ".tl-trace-bar, .tl-traces-bar")).join(" ").includes("10"), await L("q", ".tl-trace-bar, .tl-traces-bar"));
const end = await L("bench", 300);
ok("typing at the end with 20 AI uses and traces shown: p95 < 16 ms", end.p95 < 16, end);
const mid = await L("bench", 300, Math.floor(doc.length / 2));
ok("typing in the middle (traces and lanterns around): p95 < 16 ms", mid.p95 < 16, mid);
// the search popup: opens fast, lists this note's ones
await L("cur", 10);
const t0 = Date.now();
await page.keyboard.down("Alt"); await page.keyboard.press("/"); await page.keyboard.up("Alt");
await page.waitForSelector(".tl-search-hit", { timeout: 3000 }).catch(() => null);
await page.shot("t7-search"); console.log(await page.evaluate(() => [document.activeElement?.className, !!document.querySelector(".tl-panel"), !!document.querySelector(".prompt"), !!document.querySelector(".tl-lmenu")]));
const took = Date.now() - t0, hits = (await L("q", ".tl-search-hit")).length;
ok("search opens under 300 ms with this note's discussions", took < 300 && hits >= 2, { took, hits });
await page.keyboard.type("因为"); await sleep(100);
ok("typed a word from the answers: found", (await page.evaluate(() => document.querySelectorAll(".tl-search-snip mark").length)) >= 1, null);
await page.keyboard.press("Escape"); await sleep(100);
ok("nothing left at work", (await L("kinds")).filter(k => k === "think").length === 0, await L("kinds"));
const copy = await L("copyAll");
ok("copy all = the note itself", copy === (await L("doc")), null);
await finish();
