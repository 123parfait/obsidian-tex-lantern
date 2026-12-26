// The practice levels: what each level asks, a tip, and how the practice area is checked.
// Pure data + checks (no Obsidian), so tests can run them. Shown as cards in the practice note (editor/practice-cards.ts).

export type Check = { ok: true } | { ok: false; fix: string } | null; // null = nothing to say yet

export interface Level {
  id: string;
  title: { zh: string; en: string };
  goal: { zh: string; en: string };
  tip: { zh: string; en: string };
  target: { zh: string; en: string };           // what to type: shown as gray text on the empty practice line
  skill: { zh: string; en: string };            // shown on the graduation card
  rules: string[];                              // hints for this skill fade faster once the level is passed
  stage: "basic" | "advanced";                  // basic levels first; advanced ones show what TeX Lantern can do
  optional?: boolean;
  desktopOnly?: boolean;                        // needs the local AI: hidden on phones and tablets
  check(area: string, zh: boolean, ctx: { aiUsed: boolean }): Check;
}

import { ADVANCED } from "./levels-advanced";
import { OK, fix, fullWidth, IME } from "./level-checks";

export const LEVELS: Level[] = [
  {
    id: "heading", stage: "basic", title: { zh: "写个标题", en: "A title" },
    goal: { zh: "写一个标题：会议记录", en: "Write a title: Meeting notes" },
    target: { zh: "# 会议记录", en: "# Meeting notes" },
    tip: {
      zh: "打 #，再按一下空格，然后写字。打 # 时 Obsidian 会弹出一个“标签”列表（# 紧挨着字是标签），不用管它，直接按空格，列表就没了。",
      en: "Type #, press Space, then write. When you type #, Obsidian pops up a “tags” list (# stuck to a word is a tag). Ignore it: press Space and the list goes away.",
    },
    skill: { zh: "标题", en: "Titles" }, rules: ["heading", "fix-heading"],
    check(a, zh) {
      if (/^#{1,6} +\S/m.test(a)) return OK;
      if (/^#{1,6}[^#\s]/m.test(a)) return fix(zh, "# 后面要先空一格，不然会变成标签，不是标题", "Put a space after #, otherwise it becomes a tag, not a title");
      if (fullWidth(a, "＃")) return IME(zh);
      return null;
    },
  },
  {
    id: "list", stage: "basic", title: { zh: "列 1、2、3", en: "A numbered list" },
    goal: { zh: "列一个编号清单，至少两条", en: "Make a numbered list with at least two items" },
    target: { zh: "1. 买菜\n2. 做饭", en: "1. Groceries\n2. Cooking" },
    tip: { zh: "打 1. 按 Tab，会出来 1、2、3 三行；写完一行按 Tab 跳到下一行。", en: "Type 1. and press Tab for three numbered lines; press Tab to jump to the next line." },
    skill: { zh: "编号清单", en: "Numbered lists" }, rules: ["ol", "ol-one"],
    check(a, zh) {
      if ((a.match(/^\s*\d+\. +\S/gm) ?? []).length >= 2) return OK;
      if (/^\s*\d+[、。．]/m.test(a)) return fix(zh, "数字后面要用英文的点 .（不是 、或 。）", "Use a plain dot after the number: 1.");
      if (/^\s*\d+\.\S/m.test(a)) return fix(zh, "1. 后面要空一格再写字", "Put a space after 1.");
      if ((a.match(/^\s*\d+\. +\S/gm) ?? []).length === 1) return fix(zh, "再写一条（第 2 行）", "Add a second item");
      return null;
    },
  },
  {
    id: "todo", stage: "basic", title: { zh: "记个待办", en: "A to-do" },
    goal: { zh: "写一条待办，比如“买咖啡”", en: "Write a to-do, like “buy coffee”" },
    target: { zh: "- [ ] 买咖啡", en: "- [ ] Buy coffee" },
    tip: { zh: "打 - [ 就按 Tab（] 不用自己打），前面会出现一个可以打勾的方框。", en: "Type - [ and press Tab right away (no need to type ]): you get a box you can tick." },
    skill: { zh: "待办清单", en: "To-do lists" }, rules: ["task", "task-done", "intent:todo"],
    check(a, zh) {
      if (/^\s*[-*] \[[ xX]\] +\S/m.test(a)) return OK;
      if (fullWidth(a, "【】")) return IME(zh);
      if (/^\s*-\[/m.test(a)) return fix(zh, "- 和 [ 之间要空一格", "Put a space between - and [");
      if (/^\s*- \[\]/m.test(a)) return fix(zh, "方括号中间要有一个空格：[ ]", "Put a space inside the brackets: [ ]");
      if (/^\s*- \[[ xX]\]\s*$/m.test(a)) return fix(zh, "方框后面写上要做的事", "Write the task after the box");
      return null;
    },
  },
  {
    id: "bold", stage: "basic", title: { zh: "把字加粗", en: "Bold" },
    goal: { zh: "把一个词加粗", en: "Make a word bold" },
    target: { zh: "这是 **重点**", en: "This is **important**" },
    tip: { zh: "打 **，写一个词，再打 ** 收尾（提示会帮你补）。", en: "Type **, write a word, then ** again to close it (the hint offers it)." },
    skill: { zh: "加粗", en: "Bold" }, rules: ["close-bold"],
    check(a, zh) {
      if (/\*\*[^*\s][^*\n]*\*\*/.test(a)) return OK;
      if (fullWidth(a, "＊")) return IME(zh);
      if (/\*\* +[^*\n]*\*\*/.test(a)) return fix(zh, "** 和字之间不要有空格", "No space between ** and the word");
      if (/\*\*[^*\n]+$/m.test(a)) return fix(zh, "后面也要补上 ** 收尾（按 Tab 就行）", "Close it with ** too (press Tab)");
      return null;
    },
  },
  {
    id: "formula", stage: "basic", title: { zh: "写个公式", en: "A formula" },
    goal: { zh: "写出 x²（x 的平方）", en: "Write x² (x squared)" },
    target: { zh: "$x^2$", en: "$x^2$" },
    tip: { zh: "打 $，然后写“x平方”按 Tab；也可以直接写 x^2。", en: "Type $, then write “x squared” and press Tab, or just x^2." },
    skill: { zh: "公式和上标", en: "Formulas and powers" }, rules: ["open-inline", "close-inline", "sup", "zh:平方", "en:squared"],
    check(a, zh) {
      if (/\$[^$]*\^\s*\{?\s*2/.test(a)) return OK;
      if (fullWidth(a, "￥")) return fix(zh, "￥是人民币符号：切到英文输入法再打 $", "That is a currency sign; switch to English input and type $");
      if (/\$[^$]*pingfang/i.test(a)) return fix(zh, "输入法还是英文：切到中文再写“x平方”，或者直接写 x^2", "Input method is in English mode: write “x squared” or x^2");
      if (/\$[^$\n]*x[^$\n]*\$/.test(a)) return fix(zh, "平方要写成 ^2，比如 $x^2$", "A square is ^2, like $x^2$");
      return null;
    },
  },
  {
    id: "fraction", stage: "basic", title: { zh: "写个分数", en: "A fraction" },
    goal: { zh: "在公式里写一个分数，比如二分之一", en: "Write a fraction in a formula, like one half" },
    target: { zh: "$\\frac{1}{2}$", en: "$\\frac{1}{2}$" },
    tip: { zh: "打 $，再写“分数”按 Tab；写好上面的数，按 Tab 跳到下面。", en: "Type $, write “fraction” and press Tab; fill the top, press Tab to jump to the bottom." },
    skill: { zh: "分数", en: "Fractions" }, rules: ["cmd:frac", "zh:分数", "en:fraction", "second-frac"],
    check(a, zh) {
      if (/\\d?frac\{[^{}]+\}\{[^{}]+\}/.test(a)) return OK;
      if (/\\d?frac\{[^{}]*\}\{\s*\}/.test(a)) return fix(zh, "下面那格还空着：按 Tab 跳过去写下面的数", "The bottom box is empty: press Tab to jump there");
      if (/\\d?frac\{\s*\}/.test(a)) return fix(zh, "先在第一格写上面的数", "Fill the top box first");
      if (/\$[^$\n]*\d\s*\/\s*\d/.test(a)) return fix(zh, "斜杠也行，不过试试真正的分数：写“分数”按 Tab", "A slash works, but try a real fraction: write “fraction” and press Tab");
      return null;
    },
  },
  {
    id: "table", stage: "basic", title: { zh: "做个表格", en: "A table" },
    goal: { zh: "做一个表格，至少写一个格子", en: "Make a table and fill at least one cell" },
    target: { zh: "| 姓名 | 年龄 |\n| --- | --- |\n| 小明 | 12 |", en: "| Name | Age |\n| --- | --- |\n| Sam | 12 |" },
    tip: { zh: "打 | 按 Tab，会出来一个两列的表格；按 Tab 在格子之间跳。", en: "Type | and press Tab for a two-column table; Tab jumps between cells." },
    skill: { zh: "表格", en: "Tables" }, rules: ["table", "table-sep", "intent:table"],
    check(a, zh) {
      const sep = /^\s*\|?\s*:?-{3,}:?\s*\|/m.test(a);
      if (sep && /\|\s*[^\s|:-][^|]*\|/.test(a)) return OK;
      if (sep) return fix(zh, "表格有了，在格子里写点字", "Table is there: write something in a cell");
      if (fullWidth(a, "｜")) return IME(zh);
      if (/^\s*\|.*\|\s*$/m.test(a)) return fix(zh, "第二行要是 | --- | --- |（按 Tab 会帮你补）", "The second line must be | --- | --- | (Tab adds it)");
      return null;
    },
  },
  {
    id: "table-size", stage: "basic", title: { zh: "说几行几列", en: "Say the size" },
    goal: { zh: "直接打“表格三行五列”，按 Tab", en: "Type “3x5 table” and press Tab" },
    target: { zh: "表格三行五列", en: "3x5 table" },
    tip: {
      zh: "说出要几行几列，就给你那么大的表格（多出的一行是表头）。表格还空着、不想要了，在格子里按退格，会提示你按 Tab 把整张表删掉。",
      en: "Say how many rows and columns and you get that size (plus one header row). Don't want an empty table? Press Backspace in a cell: it offers Tab to delete the whole table.",
    },
    skill: { zh: "说大小建表格", en: "Tables by size" }, rules: ["intent:table"],
    check(a, zh) {
      const t = a.split("\n").filter(l => /^\s*\|.*\|\s*$/.test(l));
      const cols = Math.max(0, ...t.map(l => l.trim().replace(/^\||\|$/g, "").split("|").length));
      if (t.length >= 5 && cols >= 3) return OK; // header + --- + at least 3 rows
      if (/表格|table/i.test(a) && !t.length) return fix(zh, "写完“表格三行五列”后按 Tab", "After “3x5 table”, press Tab");
      if (t.length) return fix(zh, "试试说出大小：表格三行五列", "Try saying the size: 3x5 table");
      return null;
    },
  },
  {
    id: "link", stage: "basic", title: { zh: "链到另一篇笔记", en: "Link a note" },
    goal: { zh: "写一个指向别的笔记的链接", en: "Link to another note" },
    target: { zh: "见 [[会议记录]]", en: "See [[Meeting notes]]" },
    tip: { zh: "打 [[，写笔记名（可以选 Obsidian 弹出的），再用 ]] 收尾。", en: "Type [[, write a note name (or pick from Obsidian's list), close with ]]." },
    skill: { zh: "笔记链接", en: "Note links" }, rules: ["wikilink", "link-alias"],
    check(a, zh) {
      if (/\[\[[^\]\n]+\]\]/.test(a)) return OK;
      if (fullWidth(a, "【")) return IME(zh);
      if (/\[\[[^\]\n]+$/m.test(a)) return fix(zh, "后面用 ]] 收尾", "Close it with ]]");
      return null;
    },
  },
  ...ADVANCED,
];

/** The levels for this device: without the local AI (phones, tablets), the AI level is left out. It is last, so numbers stay the same. */
export const levelsFor = (ai: boolean): Level[] => LEVELS.filter(l => ai || !l.desktopOnly);

