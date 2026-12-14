// The practice levels: what each level asks, a tip, and how the practice area is checked.
// Pure data + checks (no Obsidian), so tests can run them. Shown by onboarding/level-view.ts.

export type Check = { ok: true } | { ok: false; fix: string } | null; // null = nothing to say yet

export interface Level {
  id: string;
  title: { zh: string; en: string };
  goal: { zh: string; en: string };
  tip: { zh: string; en: string };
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
    tip: { zh: "打 - [ 按 Tab，前面会出现一个可以打勾的方框。", en: "Type - [ and press Tab: you get a box you can tick." },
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
    id: "link", stage: "basic", title: { zh: "链到另一篇笔记", en: "Link a note" },
    goal: { zh: "写一个指向别的笔记的链接", en: "Link to another note" },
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
    tip: { zh: "打 $ 时，TeX Lantern 会看前面的话猜整条公式：常见的公式、你笔记里写过的，装了 AI 还会请 AI 猜。", en: "When you type $, TeX Lantern guesses the whole formula from the words before it: well-known ones, ones from your notes, and AI if it is set up." },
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
    tip: { zh: "每层括号颜色不同，光标所在的那一对会亮起来，少写一个一眼就看出来。打错了一对空括号？在中间按一次退格，两个一起删。", en: "Each level of brackets has its own color and the pair around the cursor lights up. Made an empty pair by mistake? One Backspace in the middle removes both." },
    skill: { zh: "括号配对", en: "Matching brackets" }, rules: [],
    check(a) { return /\$[^$\n]*\([^$\n()]*\([^$\n()]*\)[^$\n()]*\)[^$\n]*\$/.test(a) ? OK : null; },
  },
  {
    id: "phrase", stage: "advanced", title: { zh: "常用的话自动补全", en: "Your phrases, completed" }, optional: true,
    goal: { zh: "同一个词（比如“电机控制”）写三遍，第三遍写到一半时按 Tab 补全", en: "Write the same phrase three times; the third time, press Tab halfway" },
    tip: { zh: "TeX Lantern 会记住你笔记里常写的中文词，写个开头就用灰字补全，打得越多越懂你。只在本机，不上传。", en: "TeX Lantern remembers phrases you often write in your notes and completes them from the first characters — local only." },
    skill: { zh: "常用说法补全", en: "Phrase completion" }, rules: ["learned-phrase"],
    check(a) {
      const runs = a.match(/[\u4e00-\u9fff]{4,}/g) ?? [];
      const seen = new Map<string, number>();
      for (const r of runs) for (let i = 0; i + 4 <= r.length; i++) { const k = r.slice(i, i + 4); seen.set(k, (seen.get(k) ?? 0) + 1); }
      return [...seen.values()].some(n => n >= 3) ? OK : null;
    },
  },
  {
    id: "ai", stage: "advanced", title: { zh: "让 AI 帮忙", en: "Ask AI" }, optional: true, desktopOnly: true,
    goal: { zh: "写“x 的平方除以 2”，让 AI 变成公式", en: "Write “x squared over 2” and let AI turn it into a formula" },
    tip: { zh: "写完按 AI 快捷键，灰字出来后按 Tab。没装 AI 可以跳过这关。", en: "Press the AI hotkey, then Tab when the gray text appears. No AI? Skip this level." },
    skill: { zh: "AI 帮你写公式", en: "Formulas with AI" }, rules: [],
    check(a, _zh, ctx) { return ctx.aiUsed && /\S/.test(a) ? OK : null; },
  },
];

/** The levels for this device: without the local AI (phones, tablets), the AI level is left out. It is last, so numbers stay the same. */
export const levelsFor = (ai: boolean): Level[] => LEVELS.filter(l => ai || !l.desktopOnly);

/** The heading that starts each level's practice area in the practice note. */
export const levelHeading = (i: number, zh: boolean) => zh ? `## 第 ${i + 1} 关 · ${LEVELS[i].title.zh}` : `## Level ${i + 1} · ${LEVELS[i].title.en}`;
const HEAD = /^## (?:第 (\d+) 关|Level (\d+))(?:\s|$)/;

/** The text a user wrote under level i's heading (up to the next level heading). */
export function practiceArea(note: string, i: number): string | null {
  const lines = note.split("\n");
  let start = -1;
  for (let k = 0; k < lines.length; k++) {
    const m = lines[k].match(HEAD);
    if (!m) continue;
    const n = Number(m[1] ?? m[2]) - 1;
    if (start >= 0) return lines.slice(start, k).join("\n");
    if (n === i) start = k + 1;
  }
  return start >= 0 ? lines.slice(start).join("\n") : null;
}

/** Line number (0-based) of level i's heading, or -1. */
export function levelLine(note: string, i: number): number {
  return note.split("\n").findIndex(l => { const m = l.match(HEAD); return !!m && Number(m[1] ?? m[2]) - 1 === i; });
}

/** The whole practice note: a line on top, then one empty practice area per level. */
export function practiceNote(zh: boolean, levels: Level[] = LEVELS): string {
  const top = zh
    ? "这是你的练习场。右边的卡片告诉你每一关做什么，就在对应的“第 N 关”下面的空行里打。打对了会自动过关。\n"
    : "This is your practice ground. The card on the right says what to do; type on the empty lines under each “Level N”. Get it right and you move on by yourself.\n";
  return top + levels.map((_, i) => `\n${levelHeading(i, zh)}\n\n\n`).join("");
}

/**
 * A practice note from an older version: level headings get today's titles, and levels it does not have yet are
 * added at the end (what the user wrote stays). Returns the note unchanged when nothing is missing.
 */
export function updatePracticeNote(note: string, zh: boolean, levels: Level[] = LEVELS): string {
  const have = new Set<number>();
  const lines = note.split("\n").map(l => {
    const m = l.match(HEAD);
    if (!m) return l;
    const n = Number(m[1] ?? m[2]) - 1;
    if (n < 0 || n >= levels.length) return l;
    have.add(n);
    return levelHeading(n, zh);
  });
  let out = lines.join("\n");
  const missing = levels.map((_, i) => i).filter(i => !have.has(i));
  if (missing.length) out = out.replace(/\n*$/, "\n") + missing.map(i => `\n${levelHeading(i, zh)}\n\n\n`).join("");
  return out;
}
