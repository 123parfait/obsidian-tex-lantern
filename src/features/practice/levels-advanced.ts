// The advanced practice levels: what TeX Lantern can do beyond the basics (levels.ts has the basic ones).
import type { Level } from "./levels";
import { OK, fix } from "./level-checks";

export const ADVANCED: Level[] = [
  {
    id: "words", stage: "advanced", title: { zh: "不打符号也行", en: "No symbols needed" },
    goal: { zh: "在空行写“表格”或“待办”，按 Tab 变出来", en: "On an empty line write “table” or “todo” and press Tab" },
    target: { zh: "待办", en: "todo" },
    tip: { zh: "不记得符号时，直接写想要的东西：表格、待办、引用、代码……按 Tab 就行。", en: "Forgot the symbol? Write what you want: table, todo, quote, code… then Tab." },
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
    id: "ask", stage: "advanced", title: { zh: "用 ;; 请它帮你写", en: "Ask with ;;" },
    goal: { zh: "打 ;; 打开请求框，写「三阶矩阵」，按 Enter 发送，灰字出来后按 Tab 放进来", en: "Type ;; to open the request box, write “3x3 matrix”, press Enter to send, then Tab when the gray text shows" },
    target: { zh: "三阶矩阵", en: "3x3 matrix" },
    tip: {
      zh: ";; 在这一行打开一个请求（插入内容），;;; 是讨论问题。问题只写在请求里，不会进正文。本地会的（矩阵、表格、公式名）其实直接写就行；这关在请求里写「三阶矩阵」，按 Enter，灰字出来后按 Tab 放进来，没设置 AI 也能过。Esc 关掉请求。",
      en: ";; opens a request right in the line (Insert), ;;; is Ask. The question stays in the request, never in your note. What TeX Lantern does locally (matrices, tables, formula names) can just be typed; here write “3x3 matrix” in the request, press Enter, then Tab when the gray text shows. Works without AI. Esc closes the request.",
    },
    skill: { zh: "用 ;; 说出要写的东西", en: "Asking with ;;" }, rules: [],
    check(a, zh) {
      if (/\\begin\{[bpvBV]?matrix\}/.test(a)) return OK;
      // A request line from before 0.5.3 (pasted): ;; now opens the box instead
      if (/[;；]{2}/.test(a)) return fix(zh, "现在 ;; 会打开请求框：把这行删掉，重新打 ;;，在框里写", "Now ;; opens the request box: delete this line, type ;; again and write in the box");
      if (/矩阵|matrix/i.test(a)) return fix(zh, "先打两个分号 ;; 打开请求框，在框里写", "Type ;; first to open the request box, then write there");
      return null;
    },
  },
  {
    id: "ai", stage: "advanced", title: { zh: "让 AI 帮忙", en: "Ask AI" }, optional: true, desktopOnly: true,
    goal: { zh: "写“x 的平方除以 2”，让 AI 变成公式", en: "Write “x squared over 2” and let AI turn it into a formula" },
    target: { zh: "x 的平方除以 2", en: "x squared over 2" },
    tip: { zh: "选中这句，按灯笼键打开工具栏，选 ✦ 灯笼，在框里写「写成公式」按 Enter；灰字出来后按 Tab 逐处查看，再按 Tab 全部接受。没装 AI 可以跳过这关。", en: "Select the sentence, press the lantern key, choose ✦ Lantern, write “as a formula” in the box and press Enter; when the gray text appears, Tab shows each change and Tab again takes them all. No AI? Skip this level." },
    skill: { zh: "AI 帮你写公式", en: "Formulas with AI" }, rules: [],
    check(a, _zh, ctx) { return ctx.aiUsed && /\S/.test(a) ? OK : null; },
  },
];
