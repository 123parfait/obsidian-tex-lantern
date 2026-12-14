// End to end: a beginner writes a whole note (~1000 characters, Chinese and English) one keystroke at a time,
// pressing Tab when gray text shows up. Covers titles, lists, to-dos, bold, tables, callouts, links, footnotes,
// formulas (inline / display, fractions, ^10, a/b, \left, sums, matrices), plain-text math, typos, pinyin, full-width
// symbols, whole-formula guesses, messy math (must stay quiet without AI) and quiet places (code, `code`, money).
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq } from "./harness";
import { Sim } from "./sim";

function write(autoPair: boolean) {
  const s = new Sim(autoPair);
  const tag = autoPair ? " (auto pair)" : "";
  const see = (name: string, id: string | null) => eq(`e2e${tag}: ${name}`, s.top()?.id ?? null, id);
  const tab = (name: string, id: string) => eq(`e2e${tag}: Tab ${name}`, s.tab(), id);
  /** Typing ordinary words: no gray text should pop up at any keystroke. */
  const quiet = (name: string, text: string) => {
    const n = s.log.length;
    s.type(text);
    eq(`e2e${tag}: quiet while typing ${name}`, s.log.slice(n).map(l => `${l.id}@${l.line}`), []);
  };

  // Title
  s.type("#"); see("# → space for a title", "heading"); tab("title", "heading");
  quiet("the title", "«电机»«控制»实验笔记"); s.enter(); s.enter();
  // Ordinary sentence (input method words arrive whole), then bold
  quiet("a sentence", "今天做了«转速»测试，用的是«直流»«电机»，额定电压«24»V，测了«3»次，每次«10»分钟。"); s.enter();
  quiet("numbers in a sentence", "第1次和第2次的结果差不多，第3次稍微高一点，大概高了5%左右。"); s.enter();
  s.type("**重点"); see("**重点 → close bold", "close-bold"); tab("bold", "close-bold"); quiet("after bold", "是闭环。"); s.enter(); s.enter();
  // Numbered list from "1." and Tab through its boxes
  s.type("1."); see("1. → list", "ol"); tab("list", "ol");
  s.type("接线"); tab("next item", "jump"); s.type("上电"); tab("next item", "jump"); s.type("测速"); s.enter(); s.enter();
  // To-do list from a word, moving on with Enter (not Tab): the template's empty items must not stay behind
  s.type("待办"); see("待办 → to-do list", "intent:todo"); tab("to-do", "intent:todo"); s.type("写报告"); s.enter(); s.type("拍照");
  s.enter(); s.type("整理数据"); s.enter(); s.enter(); s.enter();
  // Inline formula: $, \fr → fraction, Tab between boxes and out
  s.type("转速公式 $"); see("$ → closing $", "open-inline"); tab("open formula", "open-inline");
  s.type("n = \\fr"); see("\\fr → \\frac", "cmd:frac"); tab("fraction", "cmd:frac");
  s.type("60f"); tab("to the bottom box", "jump"); s.type("p"); tab("out of the fraction", "jump"); s.end();
  // ^ then Tab out of {} then close
  s.type("，其中 $f^"); see("^ → {}", "sup"); tab("superscript box", "sup"); s.type("10");
  see("inside {}: no closing $ yet", null); tab("out of {}", "jump"); see("now close it", "close-inline"); tab("close", "close-inline");
  quiet("prose after a formula", " 是频率。"); s.enter(); s.enter();
  // ^10 without braces, a/b, \left( … \right)
  s.type("功率 $P = U^10"); see("U^10 → U^{10}", "brace-sup"); tab("braces", "brace-sup");
  s.type(" / R"); s.type("$"); s.enter();
  s.type("$a/b"); see("a/b → \\frac", "slash-frac"); tab("stacked fraction", "slash-frac");
  s.type(" + \\left("); see("\\left( → \\right)", "left-right"); tab("growing brackets", "left-right"); s.type("x+1");
  tab("out of \\right)", "tab-out"); tab("close", "close-inline"); s.enter(); s.enter();
  // Plain-text math, typos, pinyin
  s.type("所以3平方+4平方"); see("3平方+4平方 → one formula", "wrap-math"); tab("plain math", "wrap-math"); s.type("=25");
  see("=25 after the formula → inside it", "extend-math"); tab("into the formula", "extend-math"); s.type("。"); s.enter();
  s.type("误差大约是根好2"); see("根好2 (typo) → \\sqrt{2}", "wrap-math"); tab("typo", "wrap-math"); s.type("，或者sqrr3");
  see("sqrr3 (typo) → \\sqrt{3}", "wrap-math"); tab("typo", "wrap-math"); s.type("。"); s.enter();
  s.type("面积 $S = xpingfnag"); see("pinyin with a typo → ^{2}", "py:pingfang"); tab("pinyin", "py:pingfang"); s.type("$"); s.enter(); s.enter();
  // Whole-formula guess from the words before $
  s.type("由勾股定理可得 $"); see("$ after 勾股定理 → whole formula", "formula-guess"); tab("guess", "formula-guess"); s.enter();
  s.type("另外 $"); see("no old formula name guessed again", "open-inline"); tab("open", "open-inline"); s.type("c = 5"); s.end(); s.enter(); s.enter();
  // Messy math: nothing at all without AI (never half of it)
  // A short clean piece is read ("三十除以12" → 30/12); once the chain goes on it is messy: nothing at all, never half of it
  s.type("三十除以12"); see("Chinese numbers in plain math", "wrap-math");
  quiet("messy math in text", "，除以16乘以300=200"); s.enter();
  s.type("$"); s.tab(); s.type("π加上20"); const n = s.log.length;
  s.type("除以百分之16乘以13立方根");
  eq(`e2e${tag}: once it is long and messy, nothing more in the formula`, s.log.slice(n).filter(l => /除以/.test(l.line)).map(l => l.id), []);
  s.end(); s.enter(); s.enter();
  // Words inside a formula: Chinese, English, pinyin; an empty pair removed with one Backspace
  s.type("角度 $"); s.tab(); s.type("阿尔法"); see("阿尔法 → \\alpha", "zh:阿尔法"); tab("Greek letter", "zh:阿尔法");
  s.type(" + aerfa"); see("aerfa (pinyin) → \\alpha", "py:aerfa"); tab("pinyin", "py:aerfa"); s.type(" = x squared"); see("x squared → ^{2}", "en:squared");
  tab("squared", "en:squared"); s.past("$"); s.enter();
  s.type("$"); s.tab(); s.backspace(); eq(`e2e${tag}: Backspace removes the empty $$ pair`, s.line, ""); s.type("范围用 $"); s.tab();
  s.type("\\lim"); see("\\lim → x to …", "cmd:lim"); tab("limit", "cmd:lim"); s.type("x"); tab("to where", "jump"); s.type("0"); tab("out", "tab-out");
  s.type(" \\int"); see("\\int → limits", "cmd:int"); tab("integral", "cmd:int"); s.type("0"); tab("upper", "jump"); s.type("1"); tab("out", "tab-out");
  s.type(" f(x)\\,dx"); s.past("$"); s.enter(); s.enter();
  s.type("$$"); tab("block", "open-display"); s.type("f(x) = \\begin{cases}"); see("cases → \\end", "end-env"); tab("cases", "end-env");
  s.type("1"); tab("condition", "jump"); s.type("x > 0"); tab("second value", "jump"); s.type("0");
  s.past("\\end{cases}"); s.past("$$"); s.enter(); s.enter();
  quiet("a summary paragraph", "«总结»：«闭环»控制下«转速»更«稳定»，«误差»小于«百分之二»，下次«实验»要«记录»«温度»和«电流»，«方便»«对比»。"); s.enter(); s.enter();

  // Display formula with a sum
  s.type("$$"); see("$$ → block", "open-display"); tab("block", "open-display");
  s.type("\\sum"); see("\\sum → limits", "cmd:sum"); tab("sum", "cmd:sum"); s.type("i=1"); tab("upper limit", "jump"); s.type("n");
  tab("out", "tab-out"); s.type(" x_i^2"); s.past("$$"); s.enter(); s.enter();
  // Matrix: \begin{pmatrix} closes itself
  s.type("$$"); tab("block", "open-display");
  s.type("\\begin{pmatrix}"); see("\\begin{pmatrix} → \\end", "end-env"); tab("matrix", "end-env"); s.type("1"); tab("next cell", "jump"); s.type("0");
  tab("next cell", "jump"); s.type("0"); tab("next cell", "jump"); s.type("1"); s.past("\\end{pmatrix}"); s.past("$$"); s.enter(); s.enter();
  // Full-width symbols from the input method → fix after closing $
  s.type("$x＋1$"); see("full-width ＋ → fix", "fix-formula"); tab("fix", "fix-formula"); s.enter(); s.enter();
  // Quiet places: code block, `inline code`, money
  s.type("```py"); see("```py → python block", "fence-lang"); tab("code block", "fence-lang");
  quiet("code in a block", "price = 5 * x^2 / 3  # $ and ^ stay as they are");
  s.past("```"); s.enter();
  s.type("变量 `a$b"); see("` → close it", "close-code"); tab("inline code", "close-code");
  quiet("after `inline code`", " 不要动，"); s.type("价格是 $"); quiet("money", "5，比上次便宜。");
  s.enter(); s.enter();
  // Table from a word, Tab through cells
  s.type("表格"); see("表格 → table", "intent:table"); tab("table", "intent:table"); s.type("项目"); tab("next cell", "jump"); s.type("结果");
  tab("next cell", "jump"); s.type("转速"); tab("next cell", "jump"); s.type("1500"); s.past("|"); s.enter(); s.enter();
  // Callout, link, footnote, highlight
  s.type("> [!"); see("callout kinds", "callout-type"); tab("callout", "callout-type"); quiet("callout text", "记得断电再接线"); s.enter(); s.enter();
  // Links and footnotes (with auto pair, Obsidian already added ]] / ]: only the explanation shows, Tab still gets out)
  s.type("详见 [[");
  if (autoPair) { see("[[ with ]] already there", null); s.type("实验记录"); tab("out of ]]", "tab-out"); }
  else { see("[[ → ]]", "wikilink"); tab("link", "wikilink"); s.type("实验记录"); tab("out of ]]", "jump"); }
  s.type("，数据来源[^");
  if (autoPair) { see("[^ with ] already there", null); s.type("1"); tab("out of ]", "tab-out"); }
  else { see("[^ → footnote", "footnote"); tab("footnote", "footnote"); s.type("1"); tab("out of ]", "jump"); }
  s.type("。"); s.enter();
  s.type("==结论"); see("==结论 → close highlight", "close-highlight"); tab("highlight", "close-highlight"); s.enter(); s.enter();
  // The footnote's text at the end
  if (autoPair) { s.type("[^1"); s.tab(); } else { s.type("[^"); s.tab(); s.type("1"); s.tab(); }
  see("[^1] at line start → its text", "footnote-def"); tab("footnote text", "footnote-def");
  s.type("实验室记录本第 12 页"); s.enter(); s.enter();
  // English
  s.type("## Notes"); s.enter();
  quiet("an English sentence", "The motor speed was stable at 1500 rpm, and the current stayed below 2 A."); s.enter();
  quiet("another sentence", "Next time, check the encoder cable before powering on."); s.enter();
  s.type("The area is x squared"); see("x squared → x^{2}", "wrap-math"); tab("English plain math", "wrap-math"); s.type("."); s.enter();
  s.type("Energy: $E = mc^2"); s.type("$"); s.enter();
  return s;
}

{
  const s = write(false);
  const doc = s.doc;
  eq(`e2e: the note is about 1000 characters (${doc.length})`, doc.length > 900, true);
  const want = [
    "# 电机控制实验笔记", "**重点**是闭环。", "1. 接线\n2. 上电\n3. 测速", "- [ ] 写报告\n- [ ] 拍照\n- [ ] 整理数据\n\n转速公式",
    "$n = \\frac{60f}{p}$，其中 $f^{10}$ 是频率。", "$P = U^{10} / R$", "$\\frac{a}{b} + \\left( x+1 \\right)$",
    "所以 $3^{2}+4^{2}=25$。", "误差大约是 $\\sqrt{2}$，或者 $\\sqrt{3}$。", "$S = x^{2}$", "由勾股定理可得 $a^2 + b^2 = c^2$",
    "另外 $c = 5$", "三十除以12，除以16乘以300=200", "$$\n\\sum_{i=1}^{n} x_i^2\n$$", "\\begin{pmatrix}\n1 & 0\\\\\n0 & 1\n\\end{pmatrix}",
    "$x+1$", "价格是 $5，比上次便宜。", "```python\nprice = 5 * x^2 / 3  # $ and ^ stay as they are\n```", "| 项目 | 结果 |", "| 转速 | 1500 |",
    "> [!note] 记得断电再接线", "$\\alpha + \\alpha = x^{2}$", "$\\lim_{x \\to 0} \\int_{0}^{1} f(x)\\,dx$", "f(x) = \\begin{cases}\n1 & \\text{if x > 0} \\\\\n0 & \\text{otherwise}\n\\end{cases}", "详见 [[实验记录]]，数据来源[^1]。", "==结论==", "[^1]: 实验室记录本第 12 页", "The area is $x^{2}$.",
  ];
  eq("e2e: every part came out right", want.filter(w => !doc.includes(w)), []);
  if (process.env.E2E_DOC) console.log("\n" + doc + "\n\n" + s.log.map(l => `${l.id.padEnd(16)} ${JSON.stringify(l.line)} → ${JSON.stringify(l.insert)}`).join("\n"));
}
{
  // Same note with Obsidian's "auto pair brackets" on: ( [ { come with their closing partner
  const s = write(true);
  eq("e2e (auto pair): no doubled brackets", [s.doc.includes("))"), s.doc.includes("]]]"), s.doc.includes("}}}")], [false, false, false]);
}
