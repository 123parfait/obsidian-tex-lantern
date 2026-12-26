// Practice levels: right answers pass, common mistakes get a tip.
// Run with: npm test
import { eq } from "../../../tests/harness";
import { LEVELS, levelsFor } from "./levels";
import { addLevel, levelHeadings, levelLine, practiceArea, practiceNote, prepareNote } from "./note";

// Practice levels: right answers pass, common mistakes get a tip
const lvl = (id: string, a: string, ai = false) => { const r = LEVELS.find(l => l.id === id)!.check(a, true, { aiUsed: ai }); return r === null ? null : r.ok ? "ok" : r.fix; };
eq("level heading ok", lvl("heading", "# 会议记录"), "ok");
eq("level heading: no space → tip", lvl("heading", "#会议记录"), "# 后面要先空一格，不然会变成标签，不是标题");
eq("level heading: just # → quiet", lvl("heading", "#"), null);
eq("level list ok", lvl("list", "1. 苹果\n2. 香蕉\n3. "), "ok");
eq("level list: Chinese 、", lvl("list", "1、苹果"), "数字后面要用英文的点 .（不是 、或 。）");
eq("level todo ok", lvl("todo", "- [ ] 买咖啡"), "ok");
eq("level todo: full-width 【", lvl("todo", "- 【】买咖啡")?.includes("输入法"), true);
eq("level bold ok", lvl("bold", "这是 **重点** 内容"), "ok");
eq("level formula ok", lvl("formula", "$x^{2}$"), "ok");
eq("level formula: pinyin", lvl("formula", "$xpingfang$")?.includes("输入法"), true);
eq("level formula: ￥", lvl("formula", "￥x"), "￥是人民币符号：切到英文输入法再打 $");
eq("level fraction ok", lvl("fraction", "$\\frac{1}{2}$"), "ok");
eq("level fraction: empty bottom", lvl("fraction", "$\\frac{1}{}$"), "下面那格还空着：按 Tab 跳过去写下面的数");
eq("level table ok", lvl("table", "| 姓名 |  |\n| --- | --- |\n|  |  |"), "ok");
eq("level link ok", lvl("link", "见 [[周报]]"), "ok");
eq("level table-size ok (3 rows, 5 columns)", lvl("table-size", "| § |  |  |  |  |\n| --- | --- | --- | --- | --- |\n|  |  |  |  |  |\n|  |  |  |  |  |\n|  |  |  |  |  |".replace("§", "a")), "ok");
eq("level table-size: words typed, no Tab yet", lvl("table-size", "表格三行五列"), "写完“表格三行五列”后按 Tab");
eq("level table-size: small table", lvl("table-size", "| a |  |\n| --- | --- |\n|  |  |"), "试试说出大小：表格三行五列");
eq("level ai needs AI", [lvl("ai", "$\\frac{x^2}{2}$"), lvl("ai", "$\\frac{x^2}{2}$", true)], [null, "ok"]);
{
  const grow = (note: string, i: number) => { const a = addLevel(note, i, true)!; return note.slice(0, a.at) + a.text + note.slice(a.to); };
  const note = grow(practiceNote(true) + "# 会议记录\n", 1).replace("## 第 2 关 · 列 1、2、3\n\n", "## 第 2 关 · 列 1、2、3\n1. a\n2. b\n");
  eq("new note has only level 1", levelHeadings(practiceNote(true)).map(h => h.level), [0]);
  eq("new note: one line on top", practiceNote(true).split("\n")[0], "跟着卡片做，打对了会自动进入下一关。");
  eq("practice area of level 1", practiceArea(note, 0)?.trim(), "# 会议记录");
  eq("practice area of level 2", practiceArea(note, 1)?.trim(), "1. a\n2. b");
  eq("level 2 added after what was written", note.indexOf("# 会议记录") < note.indexOf("## 第 2 关"), true);
  eq("adding a level that is there: nothing", addLevel(note, 1, true), null);
  eq("level line found", levelLine(note, 1) > levelLine(note, 0), true);
  // Going back and passing an earlier level: the missing one goes before the higher ones
  const gap = "top\n\n## 第 1 关 · 写个标题\n\n## 第 3 关 · 记个待办\n- [ ] a\n";
  eq("adding at the end: no pile of empty lines", grow(grow(practiceNote(true), 1), 2).endsWith("记个待办\n\n") && !/\n{4}/.test(grow(grow(practiceNote(true), 1), 2)), true);
  eq("missing level goes in order", levelHeadings(grow(gap, 1)).map(h => h.level), [0, 1, 2]);
}
// Advanced levels
eq("level words: todo from a word", lvl("words", "- [ ] 买咖啡"), "ok");
eq("level words: still the word → quiet", lvl("words", "待办"), null);
eq("level plain ok", lvl("plain", "$3^{2}+4^{2}$"), "ok");
eq("level plain: not yet wrapped → tip", lvl("plain", "3平方+4平方"), "写完停一下，灰字出来后按 Tab");
eq("level guess ok", lvl("guess", "由勾股定理可得 $a^2+b^2=c^2$"), "ok");
eq("level guess: no $ yet → tip", lvl("guess", "由勾股定理可得 "), "接着打一个 $");
eq("level tabout ok", lvl("tabout", "$\\sqrt{2}+1$"), "ok");
eq("level tabout: +1 inside → tip", lvl("tabout", "$\\sqrt{2+1}$")?.includes("Tab"), true);
eq("level brackets ok", lvl("brackets", "$(a+(b+c))$"), "ok");
eq("level brackets: one level → quiet", lvl("brackets", "$(a+b)$"), null);
eq("level phrase ok", lvl("phrase", "读书笔记很难\n读书笔记要写\n读书笔记"), "ok");
eq("level phrase: twice → says how many and that Tab indents without gray text", [lvl("phrase", "读书笔记\n读书笔记")?.includes("2 遍"), lvl("phrase", "读书笔记\n读书笔记")?.includes("缩进")], [true, true]);
eq("level phrase: nothing yet → quiet", lvl("phrase", "你好"), null);
eq("level ask ok", lvl("ask", "$$\n\\begin{bmatrix}\n1 & 0 \\\\\n0 & 1\n\\end{bmatrix}\n$$"), "ok");
eq("level ask: an old request line → says ;; opens the box now", lvl("ask", ";;三阶矩阵")?.includes("请求框"), true);
eq("level ask: typed in the note, no box", lvl("ask", "三阶矩阵"), "先打两个分号 ;; 打开请求框，在框里写");
eq("level ask: full-width ；； the same", lvl("ask", "；；三阶矩阵")?.includes("请求框"), true);
eq("ask level works without AI (phones too)", levelsFor(false).some(l => l.id === "ask"), true);
eq("basic levels come first", LEVELS.findIndex(l => l.stage === "advanced") > LEVELS.filter(l => l.stage === "basic").length - 1 && LEVELS.slice(LEVELS.findIndex(l => l.stage === "advanced")).every(l => l.stage === "advanced"), true);
eq("no AI level without AI (phones)", [levelsFor(false).some(l => l.id === "ai"), levelsFor(true).at(-1)?.id], [false, "ai"]);
eq("level ids are unique", new Set(LEVELS.map(l => l.id)).size, LEVELS.length);
{
  // A note from 0.2/0.3 listed every level: what the user wrote stays, empty future levels go, old top line is replaced
  const old = "这是你的练习场。右边的卡片告诉你每一关做什么。\n\n## 第 1 关 · 旧标题\n# 会议记录\n\n## 第 2 关 · 列 1、2、3\n\n\n## 第 3 关 · 记个待办\n\n\n## 第 5 关 · 写个公式\n$x^2$\n";
  const up = prepareNote(old, 1, true);
  eq("old note keeps what was written", [practiceArea(up, 0)?.trim(), practiceArea(up, 4)?.trim()], ["# 会议记录", "$x^2$"]);
  eq("old note gets today's titles", up.includes("## 第 1 关 · 写个标题"), true);
  eq("old note: empty future levels go, current stays", levelHeadings(up).map(h => h.level), [0, 1, 4]);
  eq("old note: new top line", up.split("\n")[0], "跟着卡片做，打对了会自动进入下一关。");
  eq("up-to-date note unchanged", prepareNote(practiceNote(true), 0, true), practiceNote(true));
  eq("current level added when missing", levelHeadings(prepareNote(practiceNote(true), 2, true)).map(h => h.level), [0, 2]);
  eq("graduated: nothing added", prepareNote(practiceNote(true), LEVELS.length, true), practiceNote(true));
  eq("English note", prepareNote(practiceNote(false), 0, false).startsWith("Follow the card"), true);
}
