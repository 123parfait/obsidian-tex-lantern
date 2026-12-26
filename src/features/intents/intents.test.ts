// "Say what you want": words → structures, details (size, count, level, language, color), format commands, and
// a corpus that measures how often a request is understood and how often an ordinary line stays quiet.
// Run with: npm test
import { eq } from "../../../tests/harness";
import { ASKS, QUIET } from "../../../tests/intent-corpus";
import { intentOf, intentRules } from "./rules";
import { DEFS } from "./defs";
import { WORDS_ZH } from "./data/words-zh";
import { WORDS_EN } from "./data/words-en";
import { formatCommand } from "./format";
import { understand } from "./parse";

const top = (line: string, atTop = false) => intentRules(line, "", line.length, {}, atTop)[0];
const ids = (line: string) => intentRules(line, "", line.length, {}).map(s => s.label);

// Data: every structure has words in both languages, and nothing else
eq("zh and en word lists name the same structures", Object.keys(WORDS_ZH).sort(), Object.keys(WORDS_EN).sort());
eq("every structure has zh and en words", DEFS.filter(d => !(WORDS_ZH[d.id]?.length && WORDS_EN[d.id]?.length)).map(d => d.id), []);
eq("no words for unknown structures", Object.keys(WORDS_ZH).filter(k => !DEFS.some(d => d.id === k)), []);

// Basics kept from before
eq("intent 表格", ids("表格"), ["table"]);
eq("intent prefix 待办", ids("待办"), ["todo"]);
eq("one character alone is not a request yet (表, 标, 待: the start of almost any sentence)", [ids("表"), ids("标"), ids("待")], [[], [], []]);
eq("intent user word", intentRules("foo", "", 3, { foo: "table" })[0].label, "table");
eq("long line no intent", intentRules("我今天去吃饭了然后回家", "", 11, {}).length, 0);
eq("intentOf table", intentOf("| a | b |"), "table");
eq("nothing when text follows the cursor", intentRules("表格", "x", 2, {}).length, 0);

// Details
eq("表格三行五列: 3 rows + header, 5 columns", top("表格三行五列").insert, "| § |  |  |  |  |\n| --- | --- | --- | --- | --- |\n|  |  |  |  |  |\n|  |  |  |  |  |\n|  |  |  |  |  |");
eq("table hint says header row", top("表格三行五列").hint, "做一个 3 行 5 列的表格（3 行内容 + 1 行表头）");
eq("五列三行 = 3 rows 5 columns", top("五列三行的表格").insert, top("3x5 table").insert);
eq("table too big: quiet", ids("表格100行"), []);
eq("5 个待办", top("5个待办").insert, "- [ ] §\n- [ ] \n- [ ] \n- [ ] \n- [ ] ");
eq("三级标题", top("三级标题").insert, "### §");
eq("h2", top("h2").insert, "## §");
eq("大标题 = level 1", top("大标题").insert, "# §");
eq("python 代码块", top("python代码块").insert, "```python\n§\n```");
eq("c code is C, 'c' inside a word is not", [top("c code").insert, ids("cool code")], ["```c\n§\n```", []]);
eq("警告提示框", top("警告提示框").insert, "> [!warning] §\n> ");
eq("foldable callout", top("可折叠的提示框").insert, "> [!note]- §\n> ");
eq("3x3 matrix", top("3x3矩阵").insert, "$$\n\\begin{bmatrix}\n§ & & \\\\\n & & \\\\\n & & \n\\end{bmatrix}\n$$");
eq("count on something without a count: quiet", ids("3个公式"), []);
eq("properties only on the first line", [top("属性", true)?.label, ids("属性")], ["properties", []]);
eq("one 一个 is 'a', not a count", top("一个待办").insert, "- [ ] §\n- [ ] \n- [ ] ");

// Format commands
eq("123加粗", formatCommand("123加粗")?.out, "**123**");
eq("把123变粗", formatCommand("把123变粗")?.out, "**123**");
eq("bold 123", formatCommand("bold 123")?.out, "**123**");
eq("format replaces the whole line", (({ from, insert }) => [from, insert])(top("123加粗")), [0, "**123**§"]);
eq("format hint", top("123加粗").hint, "把「123」加粗");
eq("这里需要加粗处理: quiet", formatCommand("这里需要加粗处理"), null);
eq("a bare intent word wins over formatting", top("strike through").label, "strike");

// Corpus: hit rate (best suggestion is the right one) and false alarms (anything shown on an ordinary line)
let hit = 0;
const missed: string[] = [];
for (const [line, want] of ASKS) {
  const s = top(line);
  const got = s ? (s.id.startsWith("format:") ? s.id : s.label) : null;
  if (got === want) hit++; else missed.push(`${line} → ${got ?? "nothing"} (want ${want})`);
}
const loud = QUIET.filter(l => intentRules(l, "", l.length, {}).length > 0);
console.log(`  intent corpus: ${hit}/${ASKS.length} understood (${(100 * hit / ASKS.length).toFixed(1)}%), ${loud.length}/${QUIET.length} ordinary lines got a suggestion (${(100 * loud.length / QUIET.length).toFixed(1)}%)`);
if (missed.length) console.log("  missed:\n    " + missed.join("\n    "));
if (loud.length) console.log("  not quiet:\n    " + loud.map(l => `${l} → ${intentRules(l, "", l.length, {}).map(s => s.label).join(", ")}`).join("\n    "));
eq("corpus: at least 97% of requests understood", hit / ASKS.length >= 0.97, true);
eq("corpus: at most 3% of ordinary lines get a suggestion", loud.length / QUIET.length <= 0.03, true);

// Every listed word, alone, gives its own structure (words shared by two structures are listed in SHARED; a word of one
// Chinese character, "表" or "图", only inside a longer request such as "来一张表")
const SHARED = new Set<string>();
let wordHit = 0, words = 0;
const wrong: string[] = [];
for (const d of DEFS) for (const w of [...WORDS_ZH[d.id], ...WORDS_EN[d.id]]) {
  if (/^[一-龥]$/.test(w)) continue;
  words++;
  const got = intentRules(w, "", w.length, {}, d.atTop).filter(s => !s.hint.endsWith("？")).map(s => s.label);
  if (got.includes(d.id)) wordHit++; else if (!SHARED.has(w)) wrong.push(`${w} → ${got.join(",") || "nothing"} (want ${d.id})`);
}
console.log(`  every word alone: ${wordHit}/${words}`);
if (wrong.length) console.log("    " + wrong.join("\n    "));
eq("every listed word works alone", wrong, []);

// Selected text → structures
{
  const { convertSelection, selectionSuggestions } = await import("./selection");
  const ids = (t: string, start = true, whole = false) => convertSelection(t, start, whole).map(c => c.id);
  eq("lines → list, numbered, to-dos, quote", ids("买牛奶\n交作业\n看书"), ["ul", "ol", "todo", "quote"]);
  eq("lines with commas → table first", convertSelection("姓名,年龄\n小明,12\n小红,11", true, false)[0].out, "| 姓名 | 年龄 |\n| --- | --- |\n| 小明 | 12 |\n| 小红 | 11 |");
  eq("key: value lines → table", ids("颜色：红\n大小：大")[0], "table");
  eq("list lines selected: nothing (Tab indents them)", ids("- a\n- b"), []);
  eq("lines not from the line start: nothing", ids("a\nb", false), []);
  eq("one word → bold first", ids("重点")[0], "bold");
  eq("one whole line → heading offered", ids("第一章 绪论", true, true).includes("heading"), true);
  eq("plain math → formula first", convertSelection("3平方+4平方", true, false)[0].out, "$3^{2}+4^{2}$");
  eq("already bold: nothing", ids("**重点**"), []);
  eq("code-looking lines → code block offered", ids("x = 1;\ny = 2;").includes("code"), true);
  const tips = (t: string, start = true) => selectionSuggestions(t, 10, 10 + t.length, 10 + t.length, start);
  eq("a word, a sentence selected: no tip by itself", [tips("重点"), tips("原文中必须保留 25 ℃ 和 500 mV。"), tips("很长的一句话".repeat(12))], [[], [], []]);
  eq("plain math selected: the formula, and only that; it replaces the selection, spaces stay", tips(" 3平方+4平方 ", false).map(s => [s.from, s.to, s.pos, s.insert]), [[10, 19, 19, " $3^{2}+4^{2}$ "]]);
  eq("lines selected: as before", tips("买牛奶\n交作业").map(s => s.id), ["sel:ul", "sel:ol", "sel:todo", "sel:quote"]);
}

// A short word in front of a known thing is still that thing: 个人清单, 旅行清单, 成绩表格, guest list, budget table
{
  const first = (line: string) => understand(line)[0]?.id;
  eq("个人清单 → to-dos", first("个人清单"), "todo");
  eq("旅行的清单 → to-dos", first("旅行的清单"), "todo");
  eq("成绩表格 → table", first("成绩表格"), "table");
  eq("guest list → list", first("guest list"), "ul");
  eq("budget table → table", first("budget table"), "table");
  eq("a long sentence ending in 清单 stays quiet", first("今天老师给我们发了一份清单"), undefined);
  eq("a sentence ending in list stays quiet", first("I forgot to bring the list"), undefined);
}

// The topic you wrote stays, as a heading over the list or table (0.4.3)
{
  const ins = (l: string) => top(l)?.insert ?? null;
  eq("topic: 读书笔记表格 → heading + table", ins("请帮我做个读书笔记表格"), "## 读书笔记\n\n| § |  |\n| --- | --- |\n|  |  |");
  eq("topic: 期末复习清单 → heading + to-dos", ins("给我列一份期末复习清单"), "## 期末复习\n\n- [ ] §\n- [ ] \n- [ ] ");
  eq("topic: a longer topic", ins("季度销售数据表格")?.split("\n")[0], "## 季度销售数据");
  eq("topic: English keeps the whole name", ins("make a shopping list")?.split("\n")[0], "## Shopping list");
  eq("topic: words that also name something else are still the topic (0.4.4)", ["请帮我做个学习计划表格", "请帮我做个微积分表格", "给我列一份公式推导清单"].map(l => ins(l)?.split("\n")[0]), ["## 学习计划", "## 微积分", "## 公式推导"]);
  eq("no topic: only the structure named", [ins("表格"), ins("待办清单"), ins("有序列表"), ins("to do list"), ins("三行五列的表格"), ins("代办清单"), ins("个人清单")].map(x => x?.startsWith("## ")), [false, false, false, false, false, false, false]);
  eq("no topic: a sentence about a table stays quiet", [ins("我觉得这个表格"), ins("表格里的数据不对"), ins("标题是读书笔记，先别改")], [null, null, null]);
}

// A space or two in front by mistake (phones, 12-23): the same table, and the spaces go with the words
{
  const at = (l: string) => intentRules(l, "", 10 + l.length, {})[0];
  eq("space in front: still understood, replaced from the line's start", [" 给我一个表格", "　三行四列的表格"].map(l => [at(l)?.label, at(l)?.from]), [["table", 10], ["table", 10]]);
  eq("an indented line is left alone", at("    表格"), undefined);
}
