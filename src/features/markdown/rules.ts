import { Suggestion, endsInUnitPrice, ins, inFilePath, mathChain, messyMath, plainMath, spokenSoFar, spokenTail } from "../../core";

/** Every Obsidian-native Markdown syntax (no other plugins). */
export function markdownRules(pos: number, before: string, after: string, firstLine: boolean, nextLine: string | null, prevLine: string | null = null): Suggestion | Suggestion[] | null {
  // At the end of the line (a lone "]" that Obsidian paired with "[" counts as the end too)
  const atEnd = after.trim() === "" || after.trim() === "]";
  let m: RegExpMatchArray | null;
  if (atEnd) {
    // Properties (frontmatter) — only on the very first line of the note
    if (firstLine && before === "---")
      return ins("properties", pos, "\ntags: §\naliases: \n---", "给笔记加属性（标签、别名），会显示在笔记最上面");
    if (/^---$/.test(before)) return ins("hr", pos, "", "这会画一条横线。上面要先空一行");
    if (/^--$/.test(before)) return ins("hr", pos, "-", "再加一个 - 就是一条横线");

    m = before.match(/^(#{1,6})$/);
    if (m) return ins("heading", pos, " ", `加个空格就是${["", "大", "二级", "三级", "四级", "五级", "六级"][m[1].length]}标题（# 越多字越小）`, String(m[1].length));
    m = before.match(/^(#{2,6})([^#\s].*)$/); // a single "#word" is a tag in Obsidian
    if (m) return { id: "fix-heading", from: pos - before.length, pos, insert: m[1] + " " + m[2] + "§", replace: true, hint: "# 后面加个空格才会变成标题", math: false };

    m = before.match(/^(\s*)([-*+])$/);
    if (m) return [
      ins("ul", pos, " §\n" + m[1] + m[2] + " \n" + m[1] + m[2] + " ", "列一串要点（圆点列表）"),
      ins("ul-one", pos, " ", "只要一个圆点"),
    ];
    m = before.match(/^(\s*)(\d+)([.)])$/);
    if (m) {
      const n = parseInt(m[2]);
      return [
        ins("ol", pos, " §\n" + m[1] + (n + 1) + m[3] + " \n" + m[1] + (n + 2) + m[3] + " ", "列 1、2、3 编号清单，回车会自动接着编号"),
        ins("ol-one", pos, " ", "只要一条，自己往下写"),
      ];
    }
    // Obsidian may have added the ] already ("Auto pair brackets"): write over it
    const paired = after.startsWith("]") ? 1 : 0;
    m = before.match(/^(\s*)[-*+] \[$/);
    if (m) return [
      { ...ins("task", pos, " ] §\n" + m[1] + "- [ ] \n" + m[1] + "- [ ] ", "待办清单，前面的小方框可以点勾"), to: pos + paired },
      { ...ins("task-done", pos, "x] §", "一条已经打勾的待办"), to: pos + paired },
    ];
    // "- [买咖啡", "- [买咖啡]", "- []买咖啡": the box needs a space inside it, then the words
    m = before.match(/^(\s*)[-*+] ?\[(?:\])?\s*([^[\]\s][^[\]]*?)\]?$/);
    if (m && !/^[xX]$/.test(m[2]) && !/^\s*[-*+] \[[ xX]\] /.test(before))
      return { id: "fix-task", from: pos - before.length, pos, to: pos + paired, insert: m[1] + "- [ ] " + m[2] + "§", replace: true, math: false,
        hint: "待办的方框要写成 [ ]，中间空一格" };

    m = before.match(/^(\s*)>$/);
    if (m) return [
      ins("callout", pos, " [!note] §\n" + m[1] + "> ", "一个带颜色的提示框，第一行是标题，下面写内容"),
      ins("callout-fold", pos, " [!tip]- §\n" + m[1] + "> ", "可以点开/收起的提示框"),
      ins("quote", pos, " ", "引用别人的话，左边会有一条竖线"),
    ];
    m = before.match(/^(\s*)> \[!([a-z]*)$/i);
    if (m) {
      const types = ["note", "tip", "warning", "info", "question", "success", "failure", "danger", "bug", "example", "quote", "abstract", "todo"];
      // Obsidian may have added the ] already ("Auto pair brackets"): write over it
      const closed = after.startsWith("]") ? 1 : 0;
      return types.filter(t => t.startsWith(m![2].toLowerCase()) && t !== m![2]).map(t =>
        ({ ...ins("callout-type", pos, t.slice(m![2].length) + "] §", "换个颜色：note 蓝色笔记、tip 技巧、warning 警告、question 问题", t), to: pos + closed }));
    }

    if (/^\|$/.test(before)) return [
      ins("table", pos, " § |  |\n| --- | --- |\n|  |  |", "一个两列表格，在格子里填字就行"),
      ins("table3", pos, " § |  |  |\n| --- | --- | --- |\n|  |  |  |", "三列表格"),
    ];
    // A table header row typed by hand → add the separator row (not on a row of a table that is already there)
    m = before.match(/^\|(.+)\|\s*$/);
    if (m && (nextLine === null || !/^\s*\|/.test(nextLine)) && (prevLine === null || !/^\s*\|/.test(prevLine)) && !/^[\s|:-]+$/.test(m[1])) {
      const cols = m[1].split("|").length;
      return ins("table-sep", pos, "\n|" + " --- |".repeat(cols) + "\n|" + "  |".repeat(cols).replace(/^ /, " §"), "想做表格？补上这一行分隔线，它才会变成表格");
    }

    m = before.match(/^```([a-z]*)$/);
    if (m) {
      const langs = ["python", "matlab", "c", "cpp", "javascript", "latex", "bash", "mermaid", "query"];
      const typed = m[1];
      if (!typed) return [
        ins("fence", pos, "§\n\n```", "放一段代码，会用等宽字体显示"),
        ins("fence-py", pos, "python\n§\n```", "一段 Python 代码，会自动上色"),
        ins("fence-mermaid", pos, "mermaid\ngraph LR\n  A[§] --> B[]\n```", "画流程图：A --> B 就是一个箭头"),
        ins("fence-query", pos, "query\n§\n```", "在笔记里放一个搜索结果，写要搜的词"),
      ];
      return langs.filter(l => l.startsWith(typed) && l !== typed).map(l =>
        ins("fence-lang", pos, l.slice(typed.length) + "\n§\n```", "代码语言：" + l, l));
    }
    if (/^%%$/.test(before)) return ins("comment-block", pos, "\n§\n%%", "写给自己的悄悄话，阅读时看不到");
    if (/^\[\^[^\]]+\]$/.test(before)) return ins("footnote-def", pos, ": ", "在这里写这个脚注的内容");
  }

  // ---- inline ----
  if (/\[\[[^\]]*#\^$/.test(before)) return ins("block-ref", pos, "", "链到那篇笔记里的某一段");
  if (/\[\[[^\]|]*#$/.test(before)) return ins("heading-link", pos, "", "链到那篇笔记里的某个标题");
  if (/\[\[[^\]|]+\|$/.test(before)) return ins("link-alias", pos, "", "竖线后面写你想显示的文字");
  if (/!\[\[[^\]]+\.(png|jpe?g|gif|svg|webp)$/i.test(before) && !after.startsWith("|"))
    return ins("embed-size", pos, "|§300", "想调图片大小？写个宽度，比如 300");
  // When Obsidian already added the closing ]] / ] ("Auto pair brackets"), only the explanation is shown
  if (before.endsWith("![["))
    return ins("embed", pos, after.startsWith("]]") ? "" : "§]]", "把图片或另一篇笔记直接显示在这里");
  if (before.endsWith("[["))
    return ins("wikilink", pos, after.startsWith("]]") ? "" : "§]]", "写一篇笔记的名字，点它就能跳过去");
  if (/(^|[^![])\[\^$/.test(before))
    return ins("footnote", pos, after.startsWith("]") ? "" : "§]", "加一个小角标注释，内容会放到文末");
  if (before.endsWith("^["))
    return ins("inline-footnote", pos, after.startsWith("]") ? "" : "§]", "直接在这里写注释，会变成小角标");
  // [text] → (url)
  m = before.match(/(^|[^![])\[([^[\]^]+)\]$/);
  if (m && !after.startsWith("(")) return ins("md-link", pos, "(§)", "变成网页链接：括号里贴网址");
  if (/!\[[^[\]]*\]$/.test(before) && !after.startsWith("(")) return ins("md-image", pos, "(§)", "显示网上的图片：括号里贴图片网址");
  if (/ \^$/.test(before) && atEnd) return ins("block-id", pos, "", "给这一段起个名字，别的笔记就能链到这一段");
  if (/(^|\s)#$/.test(before) && before.trim() !== "#") return ins("tag", pos, "", "这是标签，方便以后按标签找笔记（中间别加空格）");
  if (/(^|[^%])%%$/.test(before) && before.trim() !== "%%" && !after.includes("%%"))
    return ins("comment", pos, "§%%", "写给自己的悄悄话，阅读时看不到");

  // Math typed as plain text (no $ yet) → wrap it in $...$
  if (/公式\s*[：:]\s*$/.test(before))
    return ins("formula-start", pos, "$§$", "数学式写在两个 $ 中间，就会排成公式");
  // Right after a formula, more math typed outside it ("$3^{2}+4^{2}$=25"): move it inside the formula
  const more = before.match(/(^|[^$])(\$[^$\n]*[^\s$])\$((?:\s*(?:<=|>=|!=|[=+\-*/<>]))+)\s*([0-9.]+|[A-Za-z](?![A-Za-z]))?$/);
  if (more && !(more[3].trim() === "-" && more[4] && /[A-Za-z]/.test(more[4]))) {
    const formula = more[2], rest = more[3] + (more[4] ?? "");
    const whole = formula + "$" + rest;
    return { id: "extend-math", from: pos - whole.length, pos, insert: formula + rest + (more[4] ? "$§" : "§$"), replace: true, math: false,
      hint: `${rest.trim()} 也是算式，放进公式里`, preview: { tex: (formula + rest).slice(1) } };
  }
  // "costs $5/month", "3.99/月": a price per unit is no formula, with or without the $ in front
  const pm = endsInUnitPrice(before) ? null : plainMath(before);
  const wrap = (start: number, tex: string, hint: string, label?: string): Suggestion => {
    const dollar = before[start - 1] === "$" ? 1 : 0; // "$8开根号" read as money: the $ already typed opens it
    // A space between the words and the formula ("所以 $3^{2}$"): a $ stuck to the text before it may not be read as math
    const space = !dollar && start > 0 && !/[\s(（「“'"：:，,。、；;！？]/.test(before[start - 1]) ? " " : "";
    return { id: "wrap-math", from: pos - before.length + start - dollar, pos, insert: space + "$" + tex + "$" + (tex.includes("§") ? "" : "§"), replace: true, math: false, hint, label };
  };
  // Math said in words ("二分之一", "根号下x加一", "x的三次方"): the same reading as inside a formula, when all of it reads
  // Long, messy plain-text math that the rules cannot read as a whole: no hint (AI may offer one), never half of it
  const messy = messyMath(before, false);
  const said = inFilePath(before) ? null : spokenTail(before);
  if (said && (!pm || said.start < pm.start) && !(messy && messy.start < said.start)) return wrap(said.start, said.tex, "白话变成公式");
  const chain = !pm || pm.fixed.length || before[pm.start - 1] === "$" ? null : mathChain(before, pm); // "设x=3，y=4": both, not only the last
  if (pm && !(messy && messy.start < pm.start && !(chain && chain.start <= messy.start))) {
    const what = pm.square === "2" ? "变成真正的平方" : pm.square === "3" ? "变成真正的立方" : "变成真正的公式";
    const typo = pm.fixed.map(([bad, good]) => `「${good}」不是「${bad}」`).join("，");
    if (chain) return wrap(chain.start, chain.tex, "变成真正的公式");
    return wrap(pm.start, pm.tex, typo ? `${what}（是${typo}）` : what, pm.fixed.length ? pm.fixed.map(f => f.join("→")).join(" ") : undefined);
  }
  // Said halfway ("x的平方加"): it is understood so far; say so instead of going quiet
  const soFar = spokenSoFar(before);
  if (soFar) return { id: "spoken-wait", from: pos, pos, insert: "", replace: false, math: false, hint: "接着写，写完就能变成公式", preview: { tex: soFar.tex } };

  // Unclosed inline markers on this line (what is inside $...$ or `...` does not count)
  const text = before.replace(/\$[^$]*\$/g, "x").replace(/`[^`]*`/g, "x");
  const pairs: [string, string, string][] = [
    ["**", "bold", "补上 ** 收尾，中间的字会变粗"],
    ["==", "highlight", "补上 == 收尾，中间的字会被荧光笔涂上"],
    ["~~", "strike", "补上 ~~ 收尾，中间的字会被划掉"],
    ["%%", "comment-close", "补上 %% 收尾"],
  ];
  for (const [mk, id, hint] of pairs) {
    const count = text.split(mk).length - 1;
    // "** 123" / "** 123**": a space right after the opening ** and it is not bold at all. Offer it without the space
    // (only when nothing else on the line uses the marker, so the pair is sure)
    if (mk !== "%%" && (count === 1 || (count === 2 && before.endsWith(mk))) && text.length === before.length) {
      const open = before.indexOf(mk), inner = before.slice(open + mk.length, count === 2 ? -mk.length : undefined);
      if (/^\s/.test(inner) && inner.trim() && !after.includes(mk) && !/[\d)\]]\s*$/.test(before.slice(0, open))) // not 2 ** 3
        return { id: "fix-" + id, from: pos - before.length + open, pos, insert: mk + inner.trim() + mk + "§", replace: true, math: false,
          hint: `${mk} 和字之间不能有空格，不然不会生效` };
    }
    if (count % 2 === 1 && !before.endsWith(mk) && !before.endsWith(mk[0]) && !/\s$/.test(before) && !after.includes(mk))
      return ins("close-" + id, pos, mk, hint);
  }
  // Italic: a single * or _ (not part of ** / __), not a list bullet
  for (const [ch, id] of [["*", "italic"], ["_", "italic-u"]] as const) {
    const singles = text.replace(/^\s*[*-] /, "").replace(ch === "*" ? /\*\*/g : /__/g, "").split(ch).length - 1;
    if (ch === "_" && (/\w_\w*$/.test(before) || inFilePath(before))) continue; // snake_case words are not italic
    if (singles % 2 === 1 && !before.endsWith(ch) && !/\s$/.test(before) && !after.includes(ch))
      return ins("close-" + id, pos, ch, `补上 ${ch} 收尾，中间的字会变斜`);
  }
  // Inline code closes with a run of as many ` as opened it ("``a`b" → "``")
  const open = openTicks(before.replace(/```/g, ""));
  if (open && !before.endsWith("`") && !after.includes("`")) {
    const run = "`".repeat(open);
    return ins("close-code", pos, run, `补 ${run} 收尾，中间会显示成代码字体`);
  }
  return null;
}

/** How many ` opened the inline code the text ends inside (0 = not in inline code). */
function openTicks(text: string): number {
  let open = 0;
  for (const m of text.matchAll(/`+/g)) {
    if (!open) open = m[0].length; else if (m[0].length === open) open = 0;
  }
  return open;
}
