// A question just sent (";;;"): its box is open from the start for whoever waits there (user 12-27), thinking first,
// then with the answer, no click needed. Whoever writes on, or goes somewhere else, keeps the box as it
// is: it neither moves nor grows, a ready answer only says 「好了，点开看」 in it (user 12-27). Under it the note goes on.
// variants: zh en
import { start } from "../kit.mjs";
const { page, L, sleep, eq, shot, EN, finish } = await start("plugin", { width: 900, height: 640, scale: 1.5 });
const doc = "# 咖啡记录\n\n水温 92 ℃。\n\n磨得细一点。\n\n第三段。";
const end = s => doc.indexOf(s) + s.length;
const press = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await sleep(60); } };
const askAt = async (at, words) => { await L("cur", at); await sleep(50); await page.keyboard.type(";;;"); await sleep(150); await page.keyboard.type(words); await sleep(50); await press("Enter"); await sleep(200); };
const boxes = () => page.evaluate(() => [...document.querySelectorAll(".cm-content .tl-talk")].map(e => e.textContent));
const now = async () => ({ boxes: (await boxes()).length, kinds: await L("kinds") });
const inNote = async () => (await L("focusIn")).includes("cm-content");
await L("aiOn"); await L("set", doc); await sleep(100);

await askAt(end("92 ℃。"), "水温高一点会怎样");
eq("sent: its box stands open, thinking; the keys are in the note, at the place", [await now(), await inNote(), await L("cur"), await L("doc") === doc], [{ boxes: 1, kinds: ["think"] }, true, end("92 ℃。"), true]);
await shot("1-waiting");
await L("ok", "水温高一点会怎样", "会更苦一些。"); await sleep(400);
eq("the answer comes into it, no click; it is read, nothing says 「好了，点开看」", [(await boxes())[0]?.includes("会更苦一些。"), (await now()).kinds, (await L("q", ".tl-lamp-word")).length], [true, ["kept"], 0]);
await shot("2-answer");
await press("ArrowDown"); await sleep(100);
eq("↓ goes into the answer, to pick from it", [await inNote(), (await now()).boxes], [false, 1]);
await press("Escape", "Escape", "Escape"); await sleep(100);
eq("Esc folds it, the answer waits", [await now(), await L("doc") === doc], [{ boxes: 0, kinds: ["kept"] }, true]);

await askAt(end("细一点。"), "细一点会更苦吗");
eq("another one: only its box", (await now()).boxes, 1);
const tall = () => page.evaluate(() => { const b = document.querySelector(".tl-talk-box").getBoundingClientRect(); return [Math.round(b.top), Math.round(b.height)]; }), size = await tall();
await page.keyboard.type("好"); await sleep(100);
eq("writing on, on the very same line: the box stands as it was, the word is in the note, AI goes on", [await now(), (await L("doc")).includes("磨得细一点。好"), await tall()], [{ boxes: 1, kinds: ["kept", "think"] }, true, size]);
await shot("2b-aside");
await L("ok", "细一点会更苦吗", "会。"); await sleep(400);
eq("its answer: only the head says so, nothing moved, nothing of it is counted as read", [await now(), await tall(), await L("q", ".tl-talk.is-aside .tl-talk-status"), (await boxes())[0].includes("会。")], [{ boxes: 1, kinds: ["kept", "fresh"] }, size, [EN ? "ready, click to read" : "好了，点开看"], false]);
await shot("2c-aside-ready");
eq("…and its buttons stay inside it", await page.evaluate(() => { const r = s => document.querySelector(".tl-talk.is-aside " + s).getBoundingClientRect(); return r(".tl-talk-fold").right <= r(".tl-talk-box").right; }), true);
await page.click(".tl-talk.is-aside .tl-talk-status"); await sleep(300);
eq("a click there opens it", [(await boxes())[0].includes("会。"), (await now()).kinds], [true, ["kept", "kept"]]);
await press("Escape"); await sleep(150);

await L("cur", (await L("doc")).length);
await askAt((await L("doc")).length, "写得怎么样");
eq("a third one", (await now()).boxes, 1);
await press("Escape"); await sleep(100);
eq("Esc while it thinks: folded, never cancelled", await now(), { boxes: 0, kinds: ["kept", "kept", "think"] });
await L("ok", "写得怎么样", "不错。"); await sleep(400);
eq("…and it does not come back by itself", await now(), { boxes: 0, kinds: ["kept", "kept", "fresh"] });

await askAt(0, "标题好吗"); await press("ArrowDown", "ArrowDown"); await sleep(100);
eq("↓ goes on in the note while it thinks: the box stays", [(await now()).boxes, await inNote()], [1, true]);
await L("cur", 0); await press("Escape"); await sleep(100); eq("Esc folds it", (await now()).boxes, 0);

// into the box: from then on it is one you opened
await askAt(end("92 ℃。"), "那 88 ℃ 呢"); await page.click(".tl-talk textarea"); await page.keyboard.type("先不急"); await sleep(50);
eq("you write in its box: it stays", [(await now()).boxes, await page.evaluate(() => document.querySelector(".tl-talk textarea").value)], [1, "先不急"]);
await press("Escape", "Escape"); await L("ok", "标题好吗", "好。"); await L("ok", "那 88 ℃ 呢", "会淡一些。"); await sleep(300);

// under the box of the note's last line: a click, or ↓, goes to a new line; left without a word it is gone again
await L("set", "# 茶\n\n水温 80 ℃。"); await sleep(100);
const tea = await L("doc"), below = async () => { const b = await page.evaluate(() => { const r = document.querySelector(".tl-talk.is-open").getBoundingClientRect(); return [r.left + 60, r.bottom + 60]; }); await page.mouse.click(...b); await sleep(150); };
await askAt(tea.length, "多久合适"); await below();
eq("a click below: the cursor is on a new line under the box", [await L("doc"), await L("cur"), (await now()).boxes, await inNote()], [tea + "\n", tea.length + 1, 1, true]);
await L("cur", 2); await sleep(150);
eq("gone elsewhere without a word: the line is gone too", await L("doc"), tea);
await below(); await page.keyboard.type("先记一句"); await sleep(100); await L("cur", 2); await sleep(150);
eq("with a word it stays", await L("doc"), tea + "\n先记一句");
await shot("4-written-below");
await below();
eq("a line is there already: no other one", await L("doc"), tea + "\n先记一句");
await L("ok", "多久合适", "三分钟。"); await sleep(300);
await L("set", tea); await sleep(100); await askAt(tea.length, "用什么杯"); await press("ArrowDown"); await sleep(100); await L("ok", "用什么杯", "玻璃杯。");
eq("↓ does the same", [await L("doc"), await L("cur")], [tea + "\n", tea.length + 1]);
await L("cur", 0); await sleep(150); eq("…and goes the same way", await L("doc"), tea);

// a line at the bottom edge of what you see: the whole box is in sight, also when a long answer comes into it
const long = "# 天气\n\n" + Array.from({ length: 40 }, (_, i) => `第 ${i + 1} 行，天气不错。`).join("\n\n"), low = long.indexOf("第 20 行");
await L("set", long); await L("cur", 0); await sleep(100);
await L("cur", low); await press(...Array(8).fill("ArrowDown"));
await page.keyboard.type(";;;"); await sleep(150); await page.keyboard.type("风大吗"); await sleep(200);
await page.evaluate(() => { document.querySelector(".cm-scroller").scrollTop -= 140; }); await sleep(100); // the note stands a little lower
await press("Enter"); await sleep(400);
const under = () => page.evaluate(() => { const b = document.querySelector(".tl-talk.is-open")?.getBoundingClientRect(), s = document.querySelector(".cm-scroller").getBoundingClientRect(); return b ? Math.round(Math.min(s.bottom, innerHeight) - b.bottom) : null; });
const asked = await under();
await L("ok", "风大吗", "第一句说风不大。第二句说会下雨。第三句收尾。".repeat(6)); await sleep(500);
const answered = await under();
eq("a line at the bottom edge: its box ends over the status bar, with the answer too", [asked >= 38 || asked, answered >= 38 || answered, await inNote()], [true, true, true]);
await shot("3-bottom-edge");
await finish();
