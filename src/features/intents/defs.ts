// What each request turns into: the template (§ = where the cursor lands) and the hint in both languages.
// Some take a detail from the request: a size (表格三行五列, 3x3 matrix), a count (5 个待办), a heading level,
// a code language or a callout color. The words that ask for each one are in data/words-zh.ts and data/words-en.ts.
import { CALLOUT_KINDS } from "./data/extras";

export interface Params { rows?: number; cols?: number; n?: number; level?: number; lang?: { tag: string; name: string }; kind?: string; fold?: boolean }
export type Detail = "size" | "n" | "level" | "lang" | "kind" | "fold";
export interface Built { tpl: string; zh: string; en: string }
export interface Def { id: string; takes?: Detail[]; build: (p: Params) => Built; atTop?: boolean }

export const MAX_ROWS = 20, MAX_COLS = 10, MAX_ITEMS = 20, MAX_MATRIX = 8;

const fixed = (id: string, tpl: string, zh: string, en: string): Def => ({ id, build: () => ({ tpl, zh, en }) });
const items = (prefix: (i: number) => string, n: number) => Array.from({ length: n }, (_, i) => prefix(i) + (i === 0 ? "§" : "")).join("\n");
const block = (body: string) => "$$\n" + body + "\n$$";
const fence = (lang: string, body: string) => "```" + lang + "\n" + body + "\n```";

/** Today on this device, as Obsidian writes dates: 2026-01-31. */
const today = () => { const d = new Date(), two = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };

function table(p: Params): Built {
  const sized = p.rows !== undefined || p.cols !== undefined;
  const r = p.rows ?? 2, c = p.cols ?? 2;
  const head = "| § |" + "  |".repeat(c - 1);
  const sep = "|" + " --- |".repeat(c);
  const row = "|" + "  |".repeat(c);
  const tpl = [head, sep, ...Array.from({ length: r }, () => row)].join("\n");
  return sized
    ? { tpl, zh: `做一个 ${r} 行 ${c} 列的表格（${r} 行内容 + 1 行表头）`, en: `A table: ${c} columns, ${r} rows + 1 header row` }
    : { tpl: "| § |  |\n| --- | --- |\n|  |  |", zh: "做一个表格", en: "Make a table" };
}

function matrix(p: Params, env: string, zhName: string, enName: string): Built {
  const r = p.rows ?? 2, c = p.cols ?? p.rows ?? 2;
  const line = (i: number) => (i === 0 ? "§" : "") + " &".repeat(c - 1) + " ";
  const body = Array.from({ length: r }, (_, i) => line(i)).join("\\\\\n");
  const sized = p.rows !== undefined;
  return { tpl: block(`\\begin{${env}}\n${body}\n\\end{${env}}`), zh: sized ? `一个 ${r}×${c} 的${zhName}` : `一个${zhName}`, en: sized ? `A ${r}×${c} ${enName}` : `A ${enName}` };
}

export const DEFS: Def[] = [
  { id: "table", takes: ["size"], build: table },
  { id: "todo", takes: ["n"], build: p => ({ tpl: items(() => "- [ ] ", p.n ?? 3), zh: p.n ? `列 ${p.n} 条待办` : "列一个待办清单", en: p.n ? `A to-do list with ${p.n} items` : "Make a to-do list" }) },
  fixed("task-done", "- [x] §", "一条已完成的待办", "A finished to-do"),
  { id: "ol", takes: ["n"], build: p => ({ tpl: items(i => `${i + 1}. `, p.n ?? 3), zh: p.n ? `列 ${p.n} 条编号` : "列 1、2、3 编号", en: p.n ? `A numbered list with ${p.n} items` : "Make a numbered list" }) },
  { id: "ul", takes: ["n"], build: p => ({ tpl: items(() => "- ", p.n ?? 3), zh: p.n ? `列 ${p.n} 个要点` : "列几个要点", en: p.n ? `A bullet list with ${p.n} items` : "Make a bullet list" }) },
  fixed("nested-list", "- §\n\t- \n- ", "分层的列表（下一层前面按 Tab 缩进）", "A list with levels (Tab indents the next level)"),
  { id: "heading", takes: ["level"], build: p => {
    const l = p.level ?? 2;
    return { tpl: "#".repeat(l) + " §", zh: p.level ? `写一个 ${l} 级标题` : "写一个标题", en: p.level ? `A level ${l} heading` : "Write a heading" };
  } },
  fixed("bold", "**§**", "加粗一段字", "Bold text"),
  fixed("italic", "*§*", "把字变斜", "Italic text"),
  fixed("strike", "~~§~~", "把字划掉", "Cross out text"),
  fixed("highlight", "==§==", "用荧光笔标出来", "Highlight text"),
  fixed("inline-code", "`§`", "一小段代码字体", "A bit of code font"),
  { id: "code", takes: ["lang"], build: p => p.lang
    ? { tpl: fence(p.lang.tag, "§"), zh: `放一段 ${p.lang.name} 代码`, en: `A block of ${p.lang.name} code` }
    : { tpl: "```§\n\n```", zh: "放一段代码", en: "A block of code" } },
  fixed("quote", "> §", "引用一段话", "Quote someone"),
  { id: "callout", takes: ["kind", "fold"], build: p => {
    const k = CALLOUT_KINDS[p.kind ?? "note"] ?? CALLOUT_KINDS.note, kind = p.kind ?? "note";
    const tpl = `> [!${kind}]${p.fold ? "-" : ""} §\n> `;
    if (p.fold) return { tpl, zh: `可以点开收起的「${k.zh}」框`, en: `A “${k.en}” box you can fold` };
    return p.kind ? { tpl, zh: `一个「${k.zh}」提示框`, en: `A “${k.en}” callout box` } : { tpl, zh: "一个带颜色的提示框", en: "A colored callout box" };
  } },
  { id: "fold-callout", takes: ["kind"], build: p => {
    const kind = p.kind ?? "tip", k = CALLOUT_KINDS[kind] ?? CALLOUT_KINDS.tip;
    return { tpl: `> [!${kind}]- §\n> `, zh: p.kind ? `可以点开收起的「${k.zh}」框` : "可以点开/收起的提示框", en: p.kind ? `A “${k.en}” box you can fold` : "A box you can fold" };
  } },
  fixed("formula", "$§$", "写一个公式", "Write a formula"),
  fixed("display-math", "$$\n§\n$$", "单独一行的大公式", "A big formula on its own line"),
  fixed("aligned", block("\\begin{aligned}\n§ &= \\\\\n &= \n\\end{aligned}"), "等号对齐的多行公式", "Several lines lined up at ="),
  fixed("equations", block("\\begin{cases}\n§ \\\\\n \n\\end{cases}"), "一组方程（左边一个大括号）", "A system of equations"),
  { id: "matrix", takes: ["size"], build: p => matrix(p, "bmatrix", "矩阵", "matrix") },
  { id: "identity", takes: ["size"], build: p => {
    const n = Math.min(p.rows ?? 3, MAX_MATRIX);
    const rows = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? "1" : "0")).join(" & ")).join(" \\\\\n");
    return { tpl: block(`\\begin{bmatrix}\n${rows}\n\\end{bmatrix}`) + "§", zh: `${n} 阶单位矩阵`, en: `A ${n}×${n} identity matrix` };
  } },
  { id: "determinant", takes: ["size"], build: p => matrix(p, "vmatrix", "行列式", "determinant") },
  fixed("piecewise", block("f(x) = \\begin{cases}\n§ & \\text{if } \\\\\n & \\text{otherwise}\n\\end{cases}"), "分段函数", "A piecewise function"),
  fixed("fraction", "$\\frac{§}{}$", "分数：上面分子，下面分母", "A fraction: top, then bottom"),
  fixed("sqrt", "$\\sqrt{§}$", "根号", "A square root"),
  fixed("square", "$§^{2}$", "平方", "Squared"),
  fixed("sum", "$\\sum_{§}^{}$", "求和符号", "A sum sign"),
  fixed("integral", "$\\int_{§}^{} \\,\\mathrm{d}x$", "积分", "An integral"),
  fixed("partial", "$\\frac{\\partial §}{\\partial x}$", "偏导数", "A partial derivative"),
  fixed("limit", "$\\lim_{x \\to §}$", "极限", "A limit"),
  { id: "date", build: () => ({ tpl: today() + "§", zh: "今天的日期", en: "Today's date" }) },
  fixed("link", "[[§]]", "链到另一篇笔记", "Link to another note"),
  fixed("heading-link", "[[§#]]", "链到另一篇笔记里的某个标题", "Link to a heading in a note"),
  fixed("block-link", "[[§#^]]", "链到另一篇笔记里的某一段", "Link to one paragraph in a note"),
  fixed("url-link", "[§]()", "网页链接：方括号写字，圆括号写网址", "A web link: words in [ ], address in ( )"),
  fixed("embed", "![[§]]", "把另一篇笔记嵌进来", "Embed another note here"),
  fixed("image", "![[§]]", "插一张图片", "Insert an image"),
  fixed("footnote", "[^1]: §", "写一条脚注", "Write a footnote"),
  fixed("tag", "#§", "加一个标签", "Add a tag"),
  { id: "properties", atTop: true, build: () => ({ tpl: "---\ntags: §\naliases: \n---", zh: "笔记最上面的属性（标签、别名）", en: "Properties at the top of the note (tags, aliases)" }) },
  fixed("hr", "---\n§", "画一条分割线", "Draw a divider line"),
  fixed("comment", "%%§%%", "写给自己的悄悄话（阅读时看不到）", "A private note, hidden when reading"),
  fixed("block-id", "^§", "给上面这段起个名字，别处能链过来", "Name the paragraph above so you can link to it"),
  fixed("line-break", "<br>§", "在这里硬换一行", "Break the line here"),
  fixed("details", "<details>\n<summary>§</summary>\n\n</details>", "点一下才展开的内容", "Content that opens on click"),
  fixed("mermaid", fence("mermaid", "graph LR\n  A[§] --> B[]"), "画一个流程图", "Draw a flowchart"),
  fixed("sequence", fence("mermaid", "sequenceDiagram\n  A->>B: §"), "画一个时序图（谁给谁发消息）", "Draw a sequence diagram"),
  fixed("gantt", fence("mermaid", "gantt\n  title §\n  dateFormat YYYY-MM-DD\n  section A\n  Task 1 :a1, 2026-01-01, 7d"), "画一个甘特图（项目进度）", "Draw a Gantt chart"),
  fixed("pie", fence("mermaid", "pie title §\n  \"A\" : 50\n  \"B\" : 50"), "画一个饼图", "Draw a pie chart"),
  fixed("mindmap", fence("mermaid", "mindmap\n  root((§))\n    A\n    B"), "画一个思维导图", "Draw a mind map"),
  fixed("class-diagram", fence("mermaid", "classDiagram\n  class §"), "画一个类图", "Draw a class diagram"),
  fixed("state-diagram", fence("mermaid", "stateDiagram-v2\n  [*] --> §"), "画一个状态图", "Draw a state diagram"),
  fixed("er-diagram", fence("mermaid", "erDiagram\n  § ||--o{ B : has"), "画一个实体关系图", "Draw an entity relationship diagram"),
  fixed("timeline", fence("mermaid", "timeline\n  title §\n  2025 : A\n  2026 : B"), "画一条时间线", "Draw a timeline"),
  fixed("query", fence("query", "§"), "在笔记里放一个搜索结果", "Show search results in the note"),
];

export const DEF_BY_ID = new Map(DEFS.map(d => [d.id, d]));
