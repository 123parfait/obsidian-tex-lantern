// 0.5.5 灯笺 ⑩: a list as a mind map, and the map after its list changed.
import { eq } from "./harness";
import { followMind, leadOf, mindWords, readList, writeMind } from "../src/core/mindmap";

const list = "- 水温\n  - 绿茶 80 ℃\n  - 红茶 95 ℃\n- 时间\n  - 绿茶 2 分钟";
const code = "mindmap\n  root((泡茶))\n    水温\n      绿茶 80 ℃\n      红茶 95 ℃\n    时间\n      绿茶 2 分钟";
eq("the levels are the branches", writeMind(readList(list)!, "泡茶"), code);
eq("numbers, tabs, to-dos, an empty item being typed", readList("1. 一\n\t2) 二\n\t- [x] 三\n- "), [{ depth: 0, words: "一" }, { depth: 1, words: "二" }, { depth: 1, words: "三" }]);
eq("one top item: it is the middle", writeMind(readList("- 泡茶\n  - 水温\n    - 80\n  - 时间")!, "别的"), "mindmap\n  root((泡茶))\n    水温\n      80\n    时间");
eq("words without signs", ["**粗** 和 `码`", "[[note|名字]] [link](u)", "$x^2$ (约)", "a_b_c", "说 *斜* ^id", "![[a.png]]图"].map(mindWords), ["粗 和 码", "名字 link", "x^2 （约）", "a_b_c", "说 斜", "图"]);
eq("not a list", [readList("一句话"), readList("- 只有一条")], [null, null]);
eq("the line above it", [leadOf("泡茶：\n- a"), leadOf("- a")], ["泡茶", ""]);
const mid = { was: "泡茶", now: "泡茶" };
eq("the list changes, the map follows", followMind(code, list, list.replace("95", "90"), mid), code.replace("95", "90"));
eq("another middle", followMind(code, list, list, { was: "泡茶", now: "喝茶" }), code.replace("泡茶", "喝茶"));
eq("changed by hand, or no list any more: left alone", [followMind(code + "\n    我加的", list, list.replace("95", "90"), mid), followMind(code, list, "没了", mid)], [null, null]);
