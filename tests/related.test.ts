// Stage 3 S8 (user 12-20): related notes found on this computer only, each with why; nothing read or sent before you add it.
import { eq } from "./harness";
import { type NoteFacts, formulasOf, rankRelated, termsOf, worthReading } from "../src/context/related";

const note = (path: string, o: Partial<NoteFacts> = {}): NoteFacts => ({ path, name: path.replace(/^.*\//, "").replace(/\.md$/, ""), aliases: [], tags: [], headings: [], links: [], ...o });

eq("terms: Chinese pieces without question words, English words without small ones", [termsOf("为什么这个极限等于 0？").includes("极限"), termsOf("为什么这个极限").includes("什么"), termsOf("Why is the squeeze theorem used?")], [true, false, ["squeeze", "theorem", "used"]]);
eq("terms: formulas and links are not words", termsOf("看 $\\frac{a}{b}$ 和 [[某篇]]").some(t => t.includes("frac") || t.includes("某篇")), false);
eq("formulas: the same whatever the spaces", formulasOf("$$\\frac{\\sin x}{x}$$")[0], formulasOf("$\\frac{ \\sin x }{ x }$")[0]);

const me = note("数学/极限.md", { tags: ["#微积分"], links: ["数学/夹逼定理.md"] });
const others = [
  note("数学/夹逼定理.md"),
  note("数学/连续.md", { links: ["数学/极限.md"] }),
  note("数学/导数.md", { tags: ["#微积分"] }),
  note("生活/购物清单.md"),
  note("数学/无穷小.md", { headings: ["极限的比较"] }),
  note("数学/习题.md"),
  note("关了AI/秘密.md", { name: "极限秘密" }),
];
const bodies = new Map([["数学/习题.md", "第三题：$$\\frac{\\sin x}{x}$$ 求极限。"], ["生活/购物清单.md", "牛奶 面包"]]);
const r = rankRelated(me, "为什么 $\\frac{\\sin x}{x}$ 的极限等于 0", others.filter(o => !o.path.startsWith("关了AI/")), bodies);
const by = new Map(r.map(x => [x.path, x]));
eq("links both ways come first, and say so", [r[0].path, r[0].why[0], by.get("数学/连续.md")?.why[0]], ["数学/夹逼定理.md", "这篇笔记链接到它", "它链接到这篇笔记"]);
eq("same tag, heading, formula: each says why", [by.get("数学/导数.md")?.why[0], by.get("数学/无穷小.md")?.why[0], by.get("数学/习题.md")?.why.some(w => w.startsWith("也有公式"))], ["同标签 #微积分", "小标题「极限的比较」", true]);
eq("nothing in common: not offered", by.has("生活/购物清单.md"), false);
eq("never itself", by.has("数学/极限.md"), false);
eq("with no note (a new discussion): by its words only", rankRelated(null, "极限", [note("极限的定义.md"), note("购物.md")]).map(x => x.path), ["极限的定义.md"]);
eq("few bodies read: the likely ones and the latest", worthReading(me, "极限", [note("a.md", { mtime: 1 }), note("b.md", { mtime: 9 }), note("极限二.md", { mtime: 0 })], 1), ["极限二.md", "b.md"]);
