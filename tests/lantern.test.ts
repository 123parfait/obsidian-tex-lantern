// The empty-line lantern's menu: what each item inserts, and that the typed way it teaches really works.
import { eq } from "./harness";
import { fakeApp } from "./fake-app";
import { LANTERN_ITEMS, lanternInsert } from "../src/editor/lantern-menu";

eq("lantern: heading with none above = level 1", lanternInsert("heading", ""), "# §");
eq("lantern: heading under a level-1 title = level 2", lanternInsert("heading", "# 书名\n\n"), "## §");
eq("lantern: heading under ### = the same", lanternInsert("heading", "# a\n## b\n### c\ntext\n"), "### §");
eq("lantern: table = header + 2 rows, 3 columns, cursor in the first cell", lanternInsert("table", ""), "| § |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |");
eq("lantern: to-do = 3 items", lanternInsert("todo", ""), "- [ ] §\n- [ ] \n- [ ] ");
eq("lantern: formula block", lanternInsert("math", ""), "$$\n§\n$$");
eq("lantern: ask inserts nothing (opens the box)", lanternInsert("ask", ""), null);
eq("lantern: 8 items, ask then search last (the lantern key on text opens the search)", [LANTERN_ITEMS.length, LANTERN_ITEMS.at(-2)?.id, LANTERN_ITEMS.at(-1)?.id], [8, "ask", "search"]);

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
