// 0.5.5 灯笺 · tables: AI answers with a whole table; only what you picked changes, the rest keeps its characters.
import { eq } from "./harness";
import { cellsOf, findTable, mergeTable, unchanged, wholeTable, type CellBox } from "../src/core/table";

const T = (s: string) => findTable(s)!;
const mine = "| 杯子 | 开始 | 10 分钟后 |\n|---|:-:|---|\n| 纸杯 | 90 | 68 |\n|玻璃杯|90|73|\n| 保温杯 | 90 | 86 |";
const merge = (neu: string, box?: CellBox, old = mine) => mergeTable(T(old), T(neu), box);

eq("cells: \\| stays in its cell, outer pipes may be missing", [cellsOf("| a \\| b | c |"), cellsOf("a | b"), cellsOf("| a | |")], [["a \\| b", "c"], ["a", "b"], ["a", ""]]);
eq("a table is found in an answer; a line of text with | is none", [T("好的：\n\n" + mine + "\n\n完").grid.length, findTable("a | b\nc | d")], [4, null]);
eq("only a table and nothing else", [!!wholeTable("\n" + mine + "\n"), !!wholeTable("说明\n\n" + mine)], [true, false]);

const col = merge("| 杯子 | 开始 | 10 分钟后 | 每分钟降温 |\n| --- | --- | --- | --- |\n| 纸杯 | 90 | 68 | 2.2 |\n| 玻璃杯 | 90 | 73 | 1.7 |\n| 保温杯 | 90 | 86 | 0.4 |");
eq("a new column: added to your own lines, which stay as written", col.text, "| 杯子 | 开始 | 10 分钟后 | 每分钟降温 |\n|---|:-:|---| --- |\n| 纸杯 | 90 | 68 | 2.2 |\n|玻璃杯|90|73| 1.7 |\n| 保温杯 | 90 | 86 | 0.4 |");
eq("…said by name, no cell of yours changed", [col.addedCols, col.changed, col.kept], [["每分钟降温"], 0, 0]);
eq("…the parts are AI's cells", col.parts.map(([a, b]) => col.text.slice(a, b)), ["每分钟降温", "2.2", "1.7", "0.4"]);

const sly = "| 杯子 | 开始 | 10 分钟后 |\n|---|---|---|\n| 纸杯 | 95 | 70 |\n| 玻璃杯 | 90 | 71 |\n| 保温杯 | 90 | 86 |";
const one = merge(sly, { r0: 1, r1: 1, c0: 2, c1: 2 });
eq("one cell picked: only it changes, AI's other edits are left out", [one.text, one.changed, one.kept], [mine.replace("68", "70"), 1, 2]);
eq("…with the old value kept to show", one.grid[1][2], { text: "70", state: "changed", was: "68" });
eq("a pick AI did not touch: nothing changes", unchanged(merge(sly, { r0: 3, r1: 3, c0: 0, c1: 2 })), true);
eq("the same table written with other spaces: nothing changes, not a character", [unchanged(merge(mine.replace(/\| /g, "|  "))), merge(mine.replace(/\| /g, "|  ")).text], [true, mine]);

const row = merge(mine + "\n| 搪瓷杯 | 90 | 62 |", { r0: 1, r1: 1, c0: 0, c1: 2 });
eq("a new row", [row.addedRows, row.text], [["搪瓷杯"], mine + "\n| 搪瓷杯 | 90 | 62 |"]);
const mid = merge("| 杯子 | 材料 | 开始 | 10 分钟后 |\n|---|---|---|---|\n| 纸杯 | 纸 | 90 | 68 |\n| 玻璃杯 | 玻璃 | 90 | 73 |\n| 保温杯 | 钢 | 90 | 86 |");
eq("a column in the middle: right place, its neighbours kept, alignment kept", mid.text.split("\n").slice(0, 3), ["| 杯子 | 材料 | 开始 | 10 分钟后 |", "| --- | --- | :-: | --- |", "| 纸杯 | 纸 | 90 | 68 |"]);

const less = "| 杯子 | 开始 | 10 分钟后 |\n|---|---|---|\n| 纸杯 | 90 | 68 |\n| 保温杯 | 90 | 86 |";
eq("whole table picked: a row AI took out is said by name", [merge(less).lostRows, merge(less).text.includes("玻璃杯")], [["玻璃杯"], false]);
eq("some cells picked: a row outside them never goes", [merge(less, { r0: 1, r1: 1, c0: 0, c1: 2 }).lostRows, merge(less, { r0: 1, r1: 1, c0: 0, c1: 2 }).text], [[], mine]);
const sorted = merge("| 杯子 | 开始 | 10 分钟后 |\n|---|---|---|\n| 保温杯 | 90 | 86 |\n| 玻璃杯 | 90 | 73 |\n| 纸杯 | 90 | 68 |");
eq("sorted: your lines in the new order", sorted.text.split("\n").slice(2), ["| 保温杯 | 90 | 86 |", "|玻璃杯|90|73|", "| 纸杯 | 90 | 68 |"]);
const renamed = merge(mine.replace("10 分钟后", "十分钟后（℃）"));
eq("a renamed header is one changed cell, not a new column", [renamed.changed, renamed.addedCols, renamed.grid[0][2].was], [1, [], "10 分钟后"]);
const two = "| a | a |\n|---|---|\n| 1 | 1 |\n| 1 | 1 |";
eq("equal headers and equal rows: each kept once", merge(two, undefined, two).text, two);
eq("a row of yours with a cell missing is not lost", merge("| a | b | c |\n|---|---|---|\n| 1 | 2 | 3 |", undefined, "| a | b |\n|---|---|\n| 1 |").text, "| a | b | c |\n|---|---| --- |\n| 1 | 2 | 3 |");
