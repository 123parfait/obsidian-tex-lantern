// The lantern on an empty line and its menu: when it shows, that it takes no room, every item, the taught line.
import { start } from "../kit.mjs";
const { page, L, sleep, eq, finish } = await start("editor", { width: 760, height: 460 });
const press = async k => { if (k === "Alt+Slash") { await page.keyboard.down("Alt"); await page.keyboard.press("Slash"); await page.keyboard.up("Alt"); } else await page.keyboard.press(k); await sleep(60); };
const click = async xy => { await page.mouse.click(xy[0], xy[1]); await sleep(80); };

await L("set", "# 第一章 极限与连续\n\n", 13);
eq("empty line: nothing at once (typing never flickers)", await L("lantern"), false);
await sleep(600);
eq("after a rest: the lantern, with the first-time line", [await L("lantern"), await L("hint")], [true, "点这里插入表格、公式或待办"]);
const top0 = await L("lineTop");
await page.shot("p3-hint");
await page.keyboard.type("x"); await sleep(50);
eq("typing: gone at once, the letter is in the note", [await L("lantern"), await L("doc")], [false, "# 第一章 极限与连续\n\nx"]);
await press("Backspace"); await sleep(600);
eq("line empty again: it comes back", await L("lantern"), true);
eq("no room taken: the line did not move", await L("lineTop"), top0);
await click(await L("icon"));
eq("click: the menu opens with the keys in it, first item lit, card teaches", await L("menu"), { active: "问灯笼", card: "也可以在正文输入 ;; 插入内容，;;; 讨论问题", focused: true });
await page.shot("p3-menu");
await press("ArrowDown"); await press("ArrowDown");
eq("↓ ↓: table, card says the typed way", (await L("menu")).card, "也可以直接输入 表格三行五列 → Tab");
{ const p = await L("item", "math"); await page.mouse.move(p[0] - 3, p[1]); await page.mouse.move(p[0], p[1], { steps: 2 }); await sleep(60); }
eq("hover: formula", (await L("menu")).active, "数学公式");
await press("Enter");
eq("Enter: formula block inserted, cursor inside, menu gone, focus in the note", [await L("doc"), await L("cur"), await L("menu"), await L("focused")], ["# 第一章 极限与连续\n\n$$\n\n$$", 16, null, true]);
eq("used once: the first-time line is not shown any more", await L("taught"), true);
await L("undo");
eq("one undo: the empty line again", await L("doc"), "# 第一章 极限与连续\n\n");
await L("set", "# 第一章\n\n", 7); await sleep(600);
eq("taught: only the lantern, no line", [await L("lantern"), await L("hint")], [true, null]);
await press("Alt+Slash");
eq("lantern key on an empty line: the menu", (await L("menu"))?.focused, true);
await press("ArrowDown"); await press("ArrowDown"); await press("Tab");
eq("Tab picks too: a table (2 rows + header, 3 columns), cursor in the first cell", [await L("doc"), await L("cur")], ["# 第一章\n\n|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |", 9]);
await L("set", "# 第一章\n\n", 7); await press("Alt+Slash"); await press("Escape");
eq("Esc: menu gone, note untouched, focus back", [await L("menu"), await L("doc"), await L("focused")], [null, "# 第一章\n\n", true]);
await press("Alt+Slash"); await page.keyboard.type("a"); await sleep(50);
eq("typing a letter in the menu: menu goes, the letter is in the note", [await L("menu"), await L("doc")], [null, "# 第一章\n\na"]);
await L("set", "# 第一章\n\n", 7); await press("Alt+Slash"); await click(await L("item", "heading"));
eq("heading under a level-1 title: ##", await L("doc"), "# 第一章\n\n## ");
await L("set", "## 一\n文字\n\n", 9); await press("Alt+Slash"); await click(await L("item", "heading"));
eq("heading under ##: the same level", await L("doc"), "## 一\n文字\n\n## ");
await L("set", "前面\n\n", 3); await press("Alt+Slash"); await click(await L("item", "todo"));
eq("to-do list: 3 items", await L("doc"), "前面\n- [ ] \n- [ ] \n- [ ] \n");
await L("set", "前面\n\n", 3); await press("Alt+Slash"); await click(await L("item", "link"));
eq("note link: the Obsidian picker is asked first, else [[ ]] with the cursor inside", [await L("cmds"), await L("doc"), await L("cur")], [["editor:insert-wikilink"], "前面\n[[]]\n", 5]);
await L("set", "前面\n\n", 3); await press("Alt+Slash"); await click(await L("item", "ask"));
eq("ask the lantern: the request box opens there, nothing in the note", [await L("box"), await L("doc")], [{ pos: 3, deep: false }, "前面\n\n"]);
await press("Escape");
// never in these places
for (const [name, doc, cur] of [["text line", "abc", 3], ["code block", "```\n\n```", 4], ["formula block", "$$\n\n$$", 3], ["properties", "---\n\n---\nx", 4]]) {
  await L("set", doc, cur); await sleep(600);
  eq(`never on a ${name}`, [await L("lantern"), await page.evaluate(() => { document.dispatchEvent(new KeyboardEvent("keydown")); return 0; })], [false, 0]);
}
await L("set", "x\n\n", 2); await L("setOn", false); await sleep(600);
eq("setting off: none", await L("lantern"), false);
await L("setOn", true);
await page.evaluate(() => document.activeElement.blur()); await L("set", "x\n\n", 2); await page.evaluate(() => document.activeElement.blur()); await sleep(600);
eq("editor not focused: none", await L("lantern"), false);
await finish();
