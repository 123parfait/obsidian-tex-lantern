// AI rewrote selected text (user 12-27): the changes show right in the sentence, with the keys behind it; nothing of it
// is in the note before Tab. A click on a change puts your words back there; an unasked number is orange.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, EN, finish } = await start("plugin", { width: 900, height: 520 });
const press = async (k, ms = 120) => { await page.keyboard.press(k); await sleep(ms); };
const old = "实验中准确率为 94.2%，模型运行很快，数据也很干净。", neu = "实验中准确率为 95.2%，模型运行非常快，数据同样很干净。";
const doc = "# 结果\n\n" + old + "\n\n下一段。", from = doc.indexOf(old), to = from + old.length;
const ask = async (q, answer) => { await L("set", doc); await sleep(80); await page.focus(".cm-content"); await L("rewrite", from, to, q); await sleep(80); await L("cur", to); await L("ok", q, answer); await sleep(250); };
const news = () => page.evaluate(() => [...document.querySelectorAll(".tl-rv-new.is-on")].map(e => e.textContent)), line = async () => (await L("q", ".tl-ans-line"))[0] ?? null;
const at = sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
const top = () => page.evaluate(() => [...document.querySelectorAll(".cm-line")].find(e => e.textContent.startsWith("下一段")).getBoundingClientRect().top);

await L("set", doc); await sleep(100); const before = await top();
await ask("改得更通顺", neu);
eq("the changes show by themselves, nothing is written, no box over the text", [(await news()).length >= 3, await L("doc"), await L("q", ".tl-hint")], [true, doc, []]);
eq("the keys and the number nobody asked for, behind the sentence", [/Tab.*Esc/.test(await line()), (await line()).includes("95.2%"), (await L("q", ".tl-rv-new.is-odd")).length], [true, true, 1]);
eq("one wrapped line at most: the text below hardly moves", await top() - before < 60, true);
await page.shot("1-changes");
await page.mouse.click(...(await at(".tl-rv-new.is-odd"))); await sleep(150);
eq("a click on the number: yours is back there, nothing is said any more", [(await news()).some(x => x.includes("95.2")), (await line()).includes("95.2%"), await L("doc")], [false, false, doc]);
await page.shot("2-number-back");
await press("Tab", 250);
eq("one Tab: written with your number, nothing left on screen", [(await L("doc")).includes("94.2%"), (await L("doc")).includes("非常快"), await news(), await line()], [true, true, [], null]);
await page.keyboard.down("Control"); await press("z"); await page.keyboard.up("Control");
eq("one Ctrl+Z: your text", await L("doc"), doc);

// by keyboard: ← to the last change, Enter turns it
await ask("更好读", neu);
await press("ArrowLeft"); eq("←: a change is lit, Enter is named", [(await L("q", ".is-at")).length > 0, (await line()).includes("Enter")], [true, true]);
await press("Enter"); eq("Enter: your words back there", (await L("q", ".tl-rv-mine")).length, 1);
await press("Escape", 200);
eq("Esc: closed, nothing written", [await news(), await L("doc")], [[], doc]);
// its lantern: shows it again; once more: the discussion
await page.mouse.click(...(await L("dots")).at(-1).xy); await sleep(300);
eq("the lantern shows it again", [(await news()).length > 0, await L("open")], [true, 0]);
await page.mouse.click(...(await L("dots")).at(-1).xy); await sleep(400);
eq("a click on it while it shows: the discussion opens, nothing written", [await L("open"), await news(), await L("doc")], [1, [], doc]);
await page.shot("3-discussion");
await finish();
