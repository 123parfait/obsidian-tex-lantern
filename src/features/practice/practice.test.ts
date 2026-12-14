// Practice levels: right answers pass, common mistakes get a tip.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq } from "../../../tests/harness";
import { LEVELS, practiceArea, practiceNote, levelLine, levelsFor, updatePracticeNote } from "./levels";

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
eq("level ai needs AI", [lvl("ai", "$\\frac{x^2}{2}$"), lvl("ai", "$\\frac{x^2}{2}$", true)], [null, "ok"]);
{
  const note = practiceNote(true).replace("## 第 2 关 · 列 1、2、3\n\n", "## 第 2 关 · 列 1、2、3\n1. a\n2. b\n");
  eq("practice area of level 2", practiceArea(note, 1)?.trim(), "1. a\n2. b");
  eq("level 1 heading inside area does not split", practiceArea(note.replace("## 第 1 关 · 写个标题\n", "## 第 1 关 · 写个标题\n# 会议记录\n"), 0)?.trim(), "# 会议记录");
  eq("level line found", levelLine(note, 0) > 0, true);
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
eq("level phrase ok", lvl("phrase", "电机控制很难\n电机控制要练\n电机控制"), "ok");
eq("level phrase: twice → quiet", lvl("phrase", "电机控制\n电机控制"), null);
eq("basic levels come first", LEVELS.findIndex(l => l.stage === "advanced") > LEVELS.filter(l => l.stage === "basic").length - 1 && LEVELS.slice(LEVELS.findIndex(l => l.stage === "advanced")).every(l => l.stage === "advanced"), true);
eq("no AI level without AI (phones)", [levelsFor(false).some(l => l.id === "ai"), levelsFor(true).at(-1)?.id], [false, "ai"]);
eq("level ids are unique", new Set(LEVELS.map(l => l.id)).size, LEVELS.length);
{
  // A v0.2.0 note with 10 levels: what the user wrote stays, new levels are added at the end
  const old = "top\n\n## 第 1 关 · 旧标题\n# 会议记录\n\n## 第 2 关 · 列 1、2、3\n1. a\n";
  const up = updatePracticeNote(old, true);
  eq("old note keeps what was written", practiceArea(up, 0)?.trim(), "# 会议记录");
  eq("old note gets today's titles", up.includes("## 第 1 关 · 写个标题"), true);
  eq("old note gets every level", LEVELS.every((_, i) => levelLine(up, i) >= 0), true);
  eq("up-to-date note unchanged", updatePracticeNote(practiceNote(true), true), practiceNote(true));
  eq("phone note has no AI level", levelLine(practiceNote(true, levelsFor(false)), LEVELS.length - 1), -1);
}
