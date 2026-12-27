// The empty-line lantern's menu: what each item inserts, and that the typed way it teaches really works.
import { eq } from "./harness";
import { fakeApp } from "./fake-app";
import { LANTERN_ITEMS, lanternInsert, nextItem } from "../src/editor/lantern-menu";

eq("lantern: heading with none above = level 1", lanternInsert("heading", ""), "# §");
eq("lantern: heading under a level-1 title = level 2", lanternInsert("heading", "# 书名\n\n"), "## §");
eq("lantern: heading under ### = the same", lanternInsert("heading", "# a\n## b\n### c\ntext\n"), "### §");
eq("lantern: table = header + 2 rows, 3 columns, cursor in the first cell", lanternInsert("table", ""), "| § |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |");
eq("lantern: to-do = 3 items", lanternInsert("todo", ""), "- [ ] §\n- [ ] \n- [ ] ");
eq("lantern: formula block", lanternInsert("math", ""), "$$\n§\n$$");
eq("lantern: ask inserts nothing (opens the box)", lanternInsert("ask", ""), null);
eq("lantern: ask first, six things to insert, this note's discussions last (user 12-27)", LANTERN_ITEMS.map(x => x.id), ["ask", "heading", "todo", "table", "math", "quote", "link", "talks"]);
const walk = (from: number, ...keys: string[]) => keys.reduce<number>((at, k) => nextItem(at, "Arrow" + k) ?? -1, from), at = (i: number) => LANTERN_ITEMS[i]?.id;
eq("lantern keys: down from the first to the last, by the left column", [1, 2, 3, 4, 5].map(n => at(walk(0, ...Array<string>(n).fill("Down")))), ["heading", "table", "quote", "talks", "talks"]);
eq("lantern keys: up from the last to the first", [1, 2, 3, 4, 5].map(n => at(walk(7, ...Array<string>(n).fill("Up")))), ["quote", "table", "heading", "ask", "ask"]);
eq("lantern keys: right and left between the columns only", [at(walk(1, "Right")), at(walk(1, "Right", "Down", "Down")), at(walk(2, "Left")), at(walk(2, "Right")), at(walk(0, "Right")), at(walk(7, "Left")), at(walk(1, "Right", "Up"))], ["todo", "link", "heading", "todo", "ask", "talks", "ask"]);

// What the cards teach must be true: typed alone on a line, the gray text offers it
const app = fakeApp();
const offers = (line: string) => app.service.candidates({ textBefore: line, lineBefore: line, lineAfter: "", nextLine: null, pos: line.length, scene: "" }).map(x => x.insert);
eq("taught: 3个待办 → to-do list", offers("3个待办").some(x => x.startsWith("- [ ] ")), true);
eq("taught: 表格三行五列 → table", offers("表格三行五列").some(x => x.startsWith("| ") && x.split("\n").length === 5), true);
eq("taught: 3 todos → to-do list", offers("3 todos").some(x => x.startsWith("- [ ] ")), true);
eq("taught: table 3x5 → table", offers("table 3x5").some(x => x.startsWith("| ")), true);
const inMath = (t: string) => app.service.candidates({ textBefore: "$" + t, lineBefore: "$" + t, lineAfter: "$", nextLine: null, pos: t.length + 1, scene: "" }).map(x => x.insert);
eq("taught: x平方 → x^2", offers("x平方").concat(inMath("x平方")).some(x => /x\^\{?2/.test(x)), true);
eq("taught: x squared → x^2", offers("x squared").concat(inMath("x squared")).some(x => /x\^\{?2/.test(x)), true);
