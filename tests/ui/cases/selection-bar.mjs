// The bar over selected text: when it shows, its buttons for text, English, lines and tables, keys in and out.
import { start } from "../kit.mjs";
const { page, L, sleep, eq, finish } = await start("editor", { width: 900, height: 460 });
const press = async k => { if (k.startsWith("Shift+")) { await page.keyboard.down("Shift"); await page.keyboard.press(k.slice(6)); await page.keyboard.up("Shift"); } else if (k === "Alt+Slash") { await page.keyboard.down("Alt"); await page.keyboard.press("Slash"); await page.keyboard.up("Alt"); } else await page.keyboard.press(k); await sleep(60); };
const doc = "# 第一章\n\n函数极限的 ε-δ 定义：对任意 ε > 0，总存在 δ > 0。\n\n下一段";
await L("set", doc, 0);
const a = await L("charAt", 13), b = await L("charAt", 19);
await page.mouse.move(a[0] + 1, a[1]); await page.mouse.down(); await page.mouse.move(b[0] - 1, b[1], { steps: 5 }); await sleep(80);
eq("dragging: no bar yet", await L("bar"), null);
await page.mouse.up(); await sleep(120);
const bar = await L("bar");
eq("released: the bar for text, B I S link formula ✦lantern, keys stay in the note", [bar?.btns, bar?.focus], [["B", "I", "S", "链接", "∑ 转为公式", "✦灯笼"], null]);
// the editor itself moves the selection's ends a little (Obsidian showing the hidden ** around them): the bar stays
await L("select", 12, 19); await sleep(80);
eq("selection moved by the editor, not by you: the bar stays and follows it", !!(await L("bar")), true);
await L("select", 13, 19); await sleep(80);
const [bt, bb] = await L("barBox");
eq("the bar sits above the selected line, not over it", bb <= a[2], true);
await page.mouse.move(...(await L("btn", "B"))); await sleep(60);
eq("hover B: the card teaches the key", (await L("bar")).card.includes("Ctrl+B") || (await L("bar")).card.includes("**"), true);
await page.shot("p4-bar");
await page.mouse.click(...(await L("btn", "B"))); await sleep(80);
eq("B: bold, the words still selected, the bar gone", [await L("doc"), await L("bar")], ["# 第一章\n\n函数极限的 **ε-δ 定义**：对任意 ε > 0，总存在 δ > 0。\n\n下一段", null]);
await L("undo"); await sleep(30);
eq("one undo: as before", await L("doc"), doc);
// keyboard: select with shift, then the lantern key
await L("select", 13, 19);
eq("keyboard selection: no bar by itself", await L("bar"), null);
await press("Alt+Slash");
eq("lantern key on a selection: the bar, the keys in it", (await L("bar"))?.focus, "B");
await press("ArrowRight"); await press("ArrowRight"); await press("ArrowRight");
eq("→ moves along", (await L("bar"))?.focus, "链接");
await press("Enter");
eq("Enter: link", await L("doc"), "# 第一章\n\n函数极限的 [[ε-δ 定义]]：对任意 ε > 0，总存在 δ > 0。\n\n下一段");
await L("set", doc, 0); await L("select", 13, 19); await press("Alt+Slash"); await press("Escape");
eq("Esc in the bar: back in the note, the selection kept, the bar still there", [!!(await L("bar")), (await L("bar"))?.focus ?? null, await L("sel"), await L("focused")], [true, null, [13, 19], true]);
await press("Escape");
eq("Esc again in the note: the bar goes, the selection kept", [await L("bar"), await L("sel")], [null, [13, 19]]);
// ↑ toward the bar (user 12-22, like a game pad): in, the first button lit; → moves; ↓ back to the note
await L("set", doc, 0); await L("select", 13, 19); await press("Alt+Slash"); await press("Escape");
await press("ArrowUp");
eq("↑ with the bar showing: into it, first button lit with a frame", [(await L("bar"))?.focus, await page.evaluate(() => !!document.querySelector(".tl-selbar.is-in .tl-selbar-btn.is-active")), await L("sel")], ["B", true, [13, 19]]);
await press("ArrowRight");
eq("↑ then →: the next button", (await L("bar"))?.focus, "I");
await press("ArrowDown");
eq("↓ in the bar: back to the note, selection kept, bar still there", [(await L("bar"))?.focus ?? null, await L("sel"), await L("focused")], [null, [13, 19], true]);
await press("Shift+ArrowLeft");
eq("Shift+arrows still change the selection; letting Shift go shows the bar for it", [await L("sel"), !!(await L("bar"))], [[13, 18], true]);
// ✦ lantern: the request box about the selection
await L("select", 13, 19); await press("Alt+Slash"); await press("ArrowLeft"); await press("Enter");
eq("✦ lantern: the request box about these words, nothing in the note", [await L("box"), await L("boxSel"), await L("doc")], [{ pos: 19, deep: false }, { from: 13, to: 19 }, doc]);
await press("Escape");
// typing over a mouse selection: the bar goes, the text is replaced as always
await L("set", doc, 0);
await page.mouse.move(a[0] + 1, a[1]); await page.mouse.down(); await page.mouse.move(b[0] - 1, b[1], { steps: 3 }); await page.mouse.up(); await sleep(100);
await page.keyboard.type("x"); await sleep(60);
eq("typing over it: bar gone, replaced as usual", [await L("bar"), await L("doc").then(d => d.includes("函数极限的 x：")) ], [null, true]);
// English
await L("set", "The limit of a function is defined here.\n", 0); await L("select", 0, 40); await press("Alt+Slash");
eq("English sentence: translate and polish", (await L("bar")).btns, ["B", "I", "链接", "✦翻译", "✦润色", "✦灯笼"]);
await press("ArrowRight"); await press("ArrowRight"); await press("ArrowRight"); await press("Enter");
eq("✦ translate: the box opens with the words filled in, nothing sent", [await L("boxText"), (await L("box"))?.pos], ["翻译成中文", 40]);
await press("Escape"); await press("Escape");
// lines
await L("set", "苹果\n香蕉\n橙子", 0); await L("select", 0, 8); await press("Alt+Slash");
eq("lines: list, to-do, quote, lantern", (await L("bar")).btns, ["列表", "待办", "引用", "✦灯笼"]);
await press("ArrowRight"); await press("Enter");
eq("to-do", await L("doc"), "- [ ] 苹果\n- [ ] 香蕉\n- [ ] 橙子");
await L("setOn", false); await L("set", doc, 0);
await page.mouse.move(a[0] + 1, a[1]); await page.mouse.down(); await page.mouse.move(b[0] - 1, b[1], { steps: 3 }); await page.mouse.up(); await sleep(100);
eq("setting off: no bar", await L("bar"), null);
await finish();
