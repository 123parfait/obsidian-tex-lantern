// 0.5.5: a number that does not hold, in a real editor: why it is orange, 「用 165 g」 for a wrong sum, and the small 待查 behind a number in the note with what it says when it is clicked.
// variants: zh en dark
import { start } from "../kit.mjs";
const { page, L, sleep, eq, EN, finish } = await start("plugin", { width: 900, height: 560 });
await page.evaluate(() => localStorage.clear());
const NOTE = "# 记录\n\n早上水温 92 ℃，下午水温 88 ℃。\n每天用粉 33 g，冲了 5 天。\n\n", MARK = EN ? "〔unverified〕" : "〔待查〕";
// (the file is there with the same text, or the answer rests on "a note changed since")
await L("vault", [{ path: "a.md", text: NOTE, headings: ["记录"] }]);
const texts = sel => L("q", sel), doc = async () => (await L("doc")).slice(NOTE.length).trim();
const ask = async (q, reply) => {
  await L("set", NOTE); await sleep(100); await page.keyboard.type(";;"); await sleep(150); await page.keyboard.type(q); await sleep(900); await page.keyboard.press("Enter"); await sleep(500);
  await L("ok", q, reply); await sleep(400);
  await L("okLast", reply); await sleep(400); // (asked once more: the same again)
  await L("cur", await L("len")); await sleep(300);
};
const press = async (sel, i = 0) => { await page.mouse.click(...(await L("at", sel, i))); await sleep(300); };

await ask("下午水温多少", `下午的水温是 90 ℃。<src n="1">下午水温 88 ℃。</src>`);
eq("not in the sentence it rests on: orange", await texts(".tl-ans .tl-num-bad"), ["90 ℃" + MARK]);
await page.shot("1-not-there");
await page.keyboard.press("Escape"); await sleep(200);

await ask("5 天用多少粉", `5 天一共用粉 160 g。<src n="1">每天用粉 33 g，冲了 5 天。</src><calc>33*5 = 160 g</calc>`);
eq("a wrong sum: orange, and a button with the right one", [(await texts(".tl-ans .tl-num-bad")).map(t => t.replace(MARK, "")), await texts(".tl-ans-line .tl-src-fix")], [["160 g"], [EN ? "use 165 g" : "用 165 g"]]);
await page.shot("2-sum");
await press(".tl-ans-line .tl-src-fix");
eq("pressed: the gray text has 165 g, nothing is written yet", [await texts(".tl-ans"), await texts(".tl-ans .tl-num-bad"), await doc()], [["5 天一共用粉 165 g。"], [], ""]);
await page.keyboard.press("Tab"); await sleep(200);
eq("Tab: in the note", await doc(), "5 天一共用粉 165 g。");

await ask("萃取率大概多少", "萃取率约 21%。");
await page.keyboard.press("Tab"); await sleep(300);
eq("found nowhere: the note has the number and the mark, as plain text", await doc(), `萃取率约 21%${MARK}。`);
eq("on screen a small tag stands for it", [await texts(".cm-content .tl-unchecked"), (await L("q", ".cm-line")).some(l => l.includes("〔"))], [[EN ? "unverified" : "待查"], false]);
await press(".cm-content .tl-unchecked");
eq("a click: why, and what to do", [await texts(".tl-unchecked-card > div:first-child"), await texts(".tl-unchecked-card button")], [[EN ? "21%: in none of the notes that were read" : "读过的笔记里没找到 21%"], EN ? ["Checked: remove the mark", "Open the discussion"] : ["核对过了，去掉标记", "看当时的讨论"]]);
await page.shot("3-tag");
await press(".tl-unchecked-card button", 1);
eq("看当时的讨论: it opens there", [(await texts(".tl-talk.is-open")).length, await texts(".tl-unchecked-card")], [1, []]);
await page.keyboard.press("Escape"); await sleep(200);
await press(".cm-content .tl-unchecked"); await press(".tl-unchecked-card button", 0);
eq("核对过了: only the mark is gone", [await doc(), await texts(".tl-unchecked")], ["萃取率约 21%。", []]);
await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control"); await sleep(200);
eq("Ctrl+Z brings it back", await doc(), `萃取率约 21%${MARK}。`);
await L("cur", (await L("doc")).indexOf(MARK) + MARK.length); await page.keyboard.press("Backspace"); await sleep(200);
eq("Backspace right behind it takes it away whole", await doc(), "萃取率约 21%。");
await finish();
