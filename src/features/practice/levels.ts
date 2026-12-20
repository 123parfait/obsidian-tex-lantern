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

const fix = (zh: boolean, z: string, e: string): Check => ({ ok: false, fix: zh ? z : e });
const OK: Check = { ok: true };
/** Full-width symbols mean the input method is in Chinese mode. */
const fullWidth = (a: string, chars: string) => [...chars].some(c => a.includes(c));
const IME = (zh: boolean) => fix(zh, "看起来输入法是中文：切到英文（按 Shift）再打符号", "Looks like a full-width (Chinese) symbol: switch the input method to English for symbols");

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
  {
    id: "words", stage: "advanced", title: { zh: "不打符号也行", en: "No symbols needed" },
    goal: { zh: "在空行写“表格”或“待办”，按 Tab 变出来", en: "On an empty line write “table” or “todo” and press Tab" },
    target: { zh: "待办", en: "todo" },
    tip: { zh: "不记得符号时，直接写想要的东西：表格、待办、引用、代码……按 Tab 就行。在空行上停一会儿，也会有小提示告诉你能写什么。", en: "Forgot the symbol? Write what you want: table, todo, quote, code… then Tab. Rest on an empty line and a small tip shows what you can write." },
    skill: { zh: "用文字变出结构", en: "Structures from words" }, rules: [],
    check(a) {
      if (/^\s*[-*] \[[ xX]\]/m.test(a) || /^\s*\|?\s*:?-{3,}:?\s*\|/m.test(a) || /^>/m.test(a) || /^```/m.test(a)) return OK;
      return null;
    },
  },
  {
    id: "plain", stage: "advanced", title: { zh: "像平时一样写算式", en: "Math as plain text" },
    goal: { zh: "不打 $，直接写 3平方+4平方，按 Tab 变成公式", en: "Without $, write 3^2+4^2 and press Tab to make it a formula" },
    target: { zh: "3平方+4平方", en: "3^2+4^2" },
    tip: { zh: "写算式时不用先想符号：3平方、根号2、6 除以 3、sqrt3 都行，整段会一起变成公式。", en: "No need to think of symbols first: x^2+y^2, sqrt3, 6/3 — the whole expression becomes a formula." },
    skill: { zh: "文字算式变公式", en: "Plain-text math to formulas" }, rules: ["wrap-math"],
    check(a, zh) {
      if (/\$[^$\n]*\^\{?\d\}?[^$\n]*\+[^$\n]*\^\{?\d\}?[^$\n]*\$/.test(a)) return OK;
      if (/平方|\^/.test(a) && !a.includes("$")) return fix(zh, "写完停一下，灰字出来后按 Tab", "Pause when done; press Tab when the gray text appears");
      return null;
    },
  },
  {
    id: "guess", stage: "advanced", title: { zh: "猜你要写的公式", en: "Guessing the formula" },
    goal: { zh: "写“由勾股定理可得 ”再打 $，按 Tab 收下整条公式", en: "Write “By the Pythagorean theorem ” then type $ and press Tab" },
    target: { zh: "由勾股定理可得 ", en: "By the Pythagorean theorem " },
    tip: { zh: "打 $ 时，TeX Lantern 会看前面的话猜整条公式：常见的公式、你笔记里写过的，以前收下过的 AI 答案；AI 模式选「均衡」或「智能优先」时还会请 AI 猜。", en: "When you type $, TeX Lantern guesses the whole formula from the words before it: well-known ones, ones from your notes, AI answers you took before, and AI itself in the Balanced or AI-first mode." },
    skill: { zh: "一下写出整条公式", en: "Whole formulas at once" }, rules: ["formula-guess", "learned-guess", "ai-formula"],
    check(a, zh) {
      if (/a\^\{?2\}?\s*\+\s*b\^\{?2\}?\s*=\s*c\^\{?2\}?/.test(a)) return OK;
      if (/勾股|pythagor/i.test(a) && !a.includes("$")) return fix(zh, "接着打一个 $", "Now type $");
      return null;
    },
  },
  {
    id: "tabout", stage: "advanced", title: { zh: "Tab 跳出括号", en: "Tab out of brackets" },
    goal: { zh: "写 $\\sqrt{2}+1$：在 { } 里写完 2，按 Tab 跳出去再写 +1", en: "Write $\\sqrt{2}+1$: after the 2 inside { }, press Tab to jump out, then write +1" },
    target: { zh: "$\\sqrt{2}+1$", en: "$\\sqrt{2}+1$" },
    tip: { zh: "公式里光标后面是 } ) ] 时，按 Tab 直接跳过去，不用按方向键。光标在公式里时，下面会一直显示它的样子。", en: "In a formula, when } ) ] comes after the cursor, Tab jumps past it — no arrow keys. While you are in a formula, its look shows right below." },
    skill: { zh: "在公式里用 Tab 移动", en: "Moving with Tab in formulas" }, rules: [],
    check(a, zh) {
      if (/\\sqrt\{[^{}]+\}\s*\+\s*1/.test(a)) return OK;
      if (/\\sqrt\{[^{}]*\+\s*1/.test(a)) return fix(zh, "+1 写到括号里面去了：写完 2 先按 Tab 跳出括号", "The +1 went inside the brackets: press Tab after the 2 to jump out first");
      return null;
    },
  },
  {
    id: "brackets", stage: "advanced", title: { zh: "看清括号", en: "Seeing brackets" },
    goal: { zh: "写一个有两层括号的公式，比如 $(a+(b+c))$", en: "Write a formula with brackets inside brackets, like $(a+(b+c))$" },
    target: { zh: "$(a+(b+c))$", en: "$(a+(b+c))$" },
    tip: { zh: "每层括号颜色不同，光标所在的那一对会亮起来，少写一个一眼就看出来。打错了一对空括号？在中间按一次退格，两个一起删。", en: "Each level of brackets has its own color and the pair around the cursor lights up. Made an empty pair by mistake? One Backspace in the middle removes both." },
    skill: { zh: "括号配对", en: "Matching brackets" }, rules: [],
    check(a) { return /\$[^$\n]*\([^$\n()]*\([^$\n()]*\)[^$\n()]*\)[^$\n]*\$/.test(a) ? OK : null; },
  },
  {
    id: "phrase", stage: "advanced", title: { zh: "常用的话自动补全", en: "Your phrases, completed" }, optional: true,
    goal: { zh: "同一个词（比如“读书笔记”）写三遍，第三遍写到一半时按 Tab 补全", en: "Write the same phrase three times; the third time, press Tab halfway" },
    target: { zh: "读书笔记", en: "reading notes" },
    tip: { zh: "TeX Lantern 会记住你笔记里常写的中文词，写个开头就用灰字补全，打得越多越懂你。只在本机，不上传。没有灰字的时候按 Tab 就是普通的缩进。", en: "TeX Lantern remembers phrases you often write in your notes and completes them from the first characters — local only. With no gray text, Tab is the usual indent." },
    skill: { zh: "常用说法补全", en: "Phrase completion" }, rules: ["learned-phrase"],
    check(a, zh) {
      const runs = a.match(/[\u4e00-\u9fff]{4,}/g) ?? [];
      const seen = new Map<string, number>();
      for (const r of runs) for (let i = 0; i + 4 <= r.length; i++) { const k = r.slice(i, i + 4); seen.set(k, (seen.get(k) ?? 0) + 1); }
      const most = Math.max(0, ...seen.values());
      if (most >= 3) return OK;
      // How far along you are, and why Tab only indented when there was no gray text yet (user 12-19)
      return most ? fix(zh, `已经记下 ${most} 遍：再写一遍，写到一半停下，出现灰字再按 Tab（没有灰字时 Tab 是缩进）`, `Written ${most} time${most > 1 ? "s" : ""}: write it once more, stop halfway and press Tab when the gray text shows (without it, Tab indents)`) : null;
    },
  },
  {
    id: "ask", stage: "advanced", title: { zh: "用 ;; 说你要什么", en: "Say what you want with ;;" },
    goal: { zh: "打 ;;三阶矩阵 再按 Tab", en: "Type ;;3x3 matrix and press Tab" },
    target: { zh: ";;三阶矩阵", en: ";;3x3 matrix" },
    tip: {
      zh: ";; 是请 AI 帮你写。本地会的（矩阵、表格、公式名）其实不用 ;;，直接写就行；这关用 ;;三阶矩阵 试一下，按 Tab 换成写好的内容，没设置 AI 也能过。",
      en: ";; asks AI to write for you. What TeX Lantern does locally (matrices, tables, formula names) needs no ;; — just type it. Try ;;3x3 matrix here and press Tab: it is replaced by the result, with or without AI.",
    },
    skill: { zh: "用 ;; 说出要写的东西", en: "Asking with ;;" }, rules: [],
    check(a, zh) {
      if (/\\begin\{[bpvBV]?matrix\}/.test(a)) return OK;
      // ；； works just like ;; (no need to switch the input method), so it gets the same hint (user 12-19)
      if (/[;；]{2}/.test(a)) return fix(zh, "写完按 Tab", "Press Tab when done");
      if (/矩阵|matrix/i.test(a)) return fix(zh, "前面先打两个分号 ;;", "Put ;; in front first");
      return null;
    },
  },
  {
    id: "ai", stage: "advanced", title: { zh: "让 AI 帮忙", en: "Ask AI" }, optional: true, desktopOnly: true,
    goal: { zh: "写“x 的平方除以 2”，让 AI 变成公式", en: "Write “x squared over 2” and let AI turn it into a formula" },
    target: { zh: "x 的平方除以 2", en: "x squared over 2" },
    tip: { zh: "写完按 AI 快捷键，灰字出来后按 Tab。没装 AI 可以跳过这关。", en: "Press the AI hotkey, then Tab when the gray text appears. No AI? Skip this level." },
    skill: { zh: "AI 帮你写公式", en: "Formulas with AI" }, rules: [],
    check(a, _zh, ctx) { return ctx.aiUsed && /\S/.test(a) ? OK : null; },
  },
];

/** The levels for this device: without the local AI (phones, tablets), the AI level is left out. It is last, so numbers stay the same. */
export const levelsFor = (ai: boolean): Level[] => LEVELS.filter(l => ai || !l.desktopOnly);

