// Spec v0.9 T1 自然输入: rules 01–21 and the row of words, with real keys and a real input method (CDP).
import { start } from "../kit.mjs";
const { page, L, sleep, eq, cdp, finish } = await start("box", { width: 900, height: 600 });
const type = async s => { for (const ch of s) { if (ch === ";") await page.keyboard.press("Semicolon"); else await cdp.send("Input.insertText", { text: ch }); await sleep(15); } await sleep(40); };
const press = async (k, ms = 50) => { await page.keyboard.press(k); await sleep(ms); };
const ime = async (composing, commit) => { for (const c of composing) { await cdp.send("Input.imeSetComposition", { text: c, selectionStart: c.length, selectionEnd: c.length }); await sleep(20); } if (commit !== undefined) await cdp.send("Input.insertText", { text: commit }); await sleep(90); };
const click = async r => { await page.mouse.click(r.x, r.y); await sleep(250); };
const neverIn = async (name, ...bits) => { const ds = await L("docs"); const bad = ds.find(d => bits.some(b => d.includes(b))); eq(name + " (never in any saved state)", bad ?? null, null); };
const box = async () => { const b = await L("box"); return b && { deep: b.deep, text: b.text, focused: b.focused }; };
const inBody = async () => (await L("active")).includes("cm-content");
const fresh = async () => { await page.evaluate(() => localStorage.clear()); };

// ── T1.2 分号触发
await fresh();
await L("set", "中文", 2); await type(";"); eq("07 one ; is a plain sign", [await L("doc"), await L("box")], ["中文;", null]);
await L("set", "根据推导。", 5); await type(";;");
eq("08 ;; → 插入 in this line, focus in it", await box(), { deep: false, text: "", focused: true });
eq("08 …note as before, no undo step", [await L("doc"), await L("undoDepth")], ["根据推导。", 0]);
eq("T1.4 purple sign + light row, no 帮我写 title", [await L("q", ".tl-askbox-sign"), (await L("q", ".tl-askbox-mode")).length, (await L("q", ".tl-askbox-k.is-on"))], [[";;"], 0, ["插入内容"]]);
await page.shot("1-insert");
await type(";"); eq("09 third ; → 提问", await box(), { deep: true, text: "", focused: true });
eq("09 …sign shows ;;; and 讨论问题 lit", [await L("q", ".tl-askbox-sign"), await L("q", ".tl-askbox-k.is-on")], [[";;;"], ["讨论问题"]]);
await press("Backspace"); eq("11 Backspace in empty 提问 → back to 插入", (await box())?.deep, false);
await press("Backspace"); eq("…Backspace in empty 插入 → closed, one sign back", [await L("box"), await L("doc")], [null, "根据推导。;"]);
await L("set", "x", 1); await type("；；"); eq("10 full width ；； → 插入", (await box())?.deep, false);
await type("；"); eq("10 full width third → 提问", (await box())?.deep, true);
await press("Escape");
await L("set", "公式", 2); await ime(["；"], "；"); await ime(["；"], "；"); eq("10 IME ；；→ request, note as before", [(await box())?.deep, await L("doc")], [false, "公式"]);
await press("Escape");

// ── T1.1 焦点与退出
eq("02/05 Esc on empty request: closes, nothing written back", [await L("box"), await L("doc"), await inBody()], [null, "公式", true]);
await type(";"); eq("06 after Esc a ; is plain again", [await L("doc"), await L("box")], ["公式;", null]);
await type(";"); eq("06 …and ;; opens again", (await box())?.deep, false);
await press("Escape");
await L("set", "", 0); await type(";;"); await press("Escape");
await L("set", "", 0); await type(";;"); eq("13 only signs never become a draft", [await L("q", ".tl-askbox-more:not(.is-none)"), (await L("box")).text], [[], ""]);
await press("Escape");

const doc3 = "第一行文字\n第二行文字\n第三行文字";
await L("set", doc3, 5); await type(";;"); await type("要问的问题");
const third = await L("lineRect", 2); // the request is a block widget, not a .cm-line
await click(third);
eq("01/03 click another line: the cursor lands there, the request stays with its words (user 12-26: it seemed lost)", [(await box())?.text, await inBody(), (await L("cur")) > 12], ["要问的问题", true, true]);
await press("End"); await type("续"); eq("…what you type there goes into the note, not into the request", [await L("doc"), (await box())?.text], [doc3 + "续", "要问的问题"]);
await click(await L("rect", ".tl-askbox-input")); await type("？"); eq("…a click into it: written on there", (await box())?.text, "要问的问题？");
await press("Backspace"); await click(await L("lineRect", 2)); await click(await L("rect", ".tl-askbox-x"));
eq("03 × from the note: closed, the cursor stays where you write, the words kept as a draft", [await L("box"), await inBody(), (await L("cur")) > 12, await L("doc")], [null, true, true, doc3 + "续"]);
await L("set", doc3, 5); await type(";;"); await click(await L("lineRect", 2)); eq("01 an empty request folds on a click beside it", [await L("box"), await inBody()], [null, true]);
await neverIn("clicked-away question", "要问的问题", ";;");
await L("set", "", 0); await type(";;");
eq("03 next request offers the draft under ···", (await L("q", ".tl-askbox-more:not(.is-none)")).length, 1);
await press("ArrowUp"); eq("…↑ brings it back", (await box())?.text, "要问的问题");
await press("Escape"); eq("Esc with words: closed, kept", [await L("box"), await L("doc")], [null, ""]);
await type(";;"); await press("Escape"); await type(";;");
eq("Esc on an empty request never wipes the kept draft", (await L("q", ".tl-askbox-more:not(.is-none)")).length, 1);
await click(await L("rect", ".tl-askbox-x"));
eq("04 clicking × closes", [await L("box"), await inBody()], [null, true]);

// ── empty line: the request takes the line
await L("set", "上面\n\n下面", 3); const n0 = await L("lineCount"); await type(";;");
eq("T1.4 on an empty line the request takes that line", await L("lineCount"), n0 - 1);
await page.shot("2-empty-line");
await press("Escape"); eq("…Esc: the line is back, cursor on it", [await L("doc"), await L("cur"), await L("lineCount")], ["上面\n\n下面", 3, n0]);
await L("set", "句子写完了。", 6); const n1 = await L("lineCount"); await type(";;");
eq("T1.4 after text the request is on the next line (the line stays)", await L("lineCount"), n1);
await press("Escape");

// ── T1.3 发送与键盘
await L("set", "根据推导。", 5); await type(";;"); await type("第一行");
await page.keyboard.down("Shift"); await press("Enter"); await page.keyboard.up("Shift");
await type("第二行");
eq("16 Shift+Enter is a new line in the question", (await box())?.text, "第一行\n第二行");
await press("Tab"); eq("17 Tab moves to the row, does not send", [(await L("sent")).length, (await L("focusCls")).includes("tl-askbox-kind")], [0, true]);
await press("ArrowDown"); eq("row ↓ on 插入/提问 switches it", (await box())?.deep, true);
await press("ArrowRight"); eq("row → to 参考", (await L("focusCls")).includes("tl-askbox-ref"), true);
await press("ArrowDown"); eq("row ↓ on 参考 takes the next range", (await L("q", ".tl-askbox-ref"))[0], "笔记范围：这一篇 ⌄");
await press("Enter"); eq("row Enter opens the 参考 menu (Obsidian menu, ticked)", (await L("menu")).find(t => t.startsWith("✓")), "✓ 这一篇");
await press("ArrowDown"); await press("Enter"); eq("menu ↓ Enter picks", (await L("q", ".tl-askbox-ref"))[0], "笔记范围：这个文件夹 · 这一篇 ⌄");
eq("…the keys are back on 参考", (await L("focusCls")).includes("tl-askbox-ref"), true);
await press("ArrowRight"); await press("ArrowDown"); eq("row ↓ on 思考: 自动 → 快", (await L("q", ".tl-askbox-think"))[0], "思考 · 快 ⌄");
await press("Enter"); eq("Enter on 思考 opens its menu", (await L("menu")).length, 3);
await page.shot("3-row-menu");
await press("Escape"); eq("Esc closes the menu first, request stays", [(await L("menu")).length, !!(await L("box"))], [0, true]);
await press("Escape"); eq("…Esc again: back into the question", [(await box())?.focused, !!(await L("box"))], [true, true]);
await press("ArrowLeft"); eq("arrows in the question only move its text cursor", [(await box())?.deep, (await L("q", ".tl-askbox-think"))[0]], [true, "思考 · 快 ⌄"]);
await press("Tab"); await press("ArrowRight"); await press("ArrowRight"); await press("ArrowRight");
eq("→ reaches 发送预览", (await L("focusCls")).includes("tl-askbox-sent"), true);
await press("Enter"); eq("Enter on 发送预览 shows what would go, sends nothing", [(await L("shown")).length, (await L("sent")).length], [1, 0]);
eq("the preview closed: back in the question", (await box())?.focused, true);
await press("Tab"); await press("Tab"); eq("Tab from the row goes back to the question", (await box())?.focused, true);
await press("Enter", 0); await press("Enter", 0); await press("Enter", 60);
const s1 = await L("sent");
eq("15/20 Enter sends once (three fast presses)", s1.map(r => [r.deep, r.text, r.pos, r.ref, r.think]), [[true, "第一行\n第二行", 5, "folder", "low"]]);
eq("20 …the extra Enters never reach the note", await L("doc"), "根据推导。");
eq("T1.4 after sending the note has the keys at once", await inBody(), true);
await type("继续写"); eq("…typing goes on in the note", await L("doc"), "根据推导。继续写");
await neverIn("sent question", "第二行", ";;");

await L("set", "a", 1); await type(";;"); await type("点发送");
await click(await L("rect", ".tl-askbox-go"));
eq("14 clicking 发送 sends", (await L("sent")).map(r => r.text), ["点发送"]);
await L("set", "a", 1); await type(";;"); await press("Enter");
eq("empty question: Enter says what to do, sends nothing", [(await L("sent")).length, !!(await L("box")), (await L("box")).say.length > 0], [0, true, true]);
await press("Escape");

// 19 IME Enter never sends
await L("set", "a", 1); await type(";;"); await ime(["w", "we", "wei"]);
await page.keyboard.press("Enter"); await sleep(60);
eq("19 Enter while the input method composes does not send", (await L("sent")).length, 0);
await cdp.send("Input.insertText", { text: "为" }); await sleep(80);
await press("Escape");

// 21 Tab in the body is never taken
await L("set", "abc", 3); await press("Tab"); eq("21 Tab in plain text is Obsidian's", [await L("box"), (await L("sent")).length], [null, 0]);

await finish();
