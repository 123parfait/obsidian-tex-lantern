// Round of 12-28: a value you gave that the answer does not have; how a quoted row and formula read; a unit behind a formula; a pasted ";;".
import { EditorState } from "@codemirror/state";
import { eq } from "./harness";
import { quoteToRead } from "../src/context/plain-note";
import { notUsed } from "../src/core/not-used";
import { numbersIn } from "../src/core/numbers";
import { pastedSign } from "../src/editor/pasted-sign";

const got = (asked: string, answer: string) => notUsed(asked, answer).map(x => `${x.said}>${x.now}`);
eq("another value for the same thing is said", [got("写一句话：平均值是 10.2，标准差是 0.72", "平均值为 10.2 ± 0.27（n = 5）。"), got("平均值 10.2 ± 0.72 写成一句", "平均值为 10.2 ± 0.27。"), got("水温是 93 ℃，写进去", "水温为 90 ℃。"), got("write the SD as 0.72", "The mean is 10.2 ± 0.27.")], [["0.72>0.27"], ["0.72>0.27"], ["93 ℃>90 ℃"], ["0.72>0.27"]]);
eq("used, turned into another unit, corrected in the same words: nothing", [got("水温是 93 ℃，写进去", "水温为 93 ℃。"), got("长 2 km，写成米", "长 2000 m。"), got("把水温从 95 ℃ 改成 90 ℃", "水温为 90 ℃。"), got("A 杯 73 ℃，写一句", "B 杯 80 ℃，A 杯 73 ℃。")], [[], [], [], []]);
eq("a question, a limit, a length: nothing", [got("为什么平均值是 10.5", "平均值是 10.2，因为多测了一次。"), got("误差不超过 5% 的有哪些", "误差为 3.2% 的是 A。"), got("把这段压缩到 200 字", "压缩后 150 字。"), got("粉 15 g，水 240 g，粉水比是多少", "粉水比为 1:16。")], [[], [], [], []]);

eq("a row of a table keeps its bars, a formula reads as one", ["| 5 | 10.4 |", "平均 $10.2 \\pm 0.27$ mL", "$3 \\times 10^{-5}\\,\\text{g}$ 以下", "37 $^\\circ$C", "**手冲**三次。"].map(quoteToRead), ["5 | 10.4", "平均 10.2 ± 0.27 mL", "3 × 10⁻⁵ g 以下", "37 °C", "手冲三次。"]);
const nums = (s: string) => numbersIn(s, { words: true }).map(n => `${n.value}${n.unit ?? ""}${n.spread ? "±" : ""}`);
eq("the unit right behind a formula is its number's", [nums("结果是 $10.2 \\pm 0.27$ mL。"), nums("水温 $92$ ℃"), numbersIn("$0.27$ mL")[0]?.text], [["10.2mL", "0.27mL±"], ["92°C"], "0.27 mL"]);
eq("…not a letter of the text, nor the $ of a price", [nums("取 $n=5$ 次平均"), nums("a $5 fee and $6 more")].map(x => x.length), [1, 0]);

const pasted = (before: string, text: string, after = "") => { const state = EditorState.create({ doc: before + text + after }); return pastedSign(state, before.length, text, ";;"); };
eq("a line pasted with ;; in front: said behind it", [pasted("a\n\n", ";; 写一句"), pasted("", "；；写一句", "\nb"), pasted("  ", ";;; 问一下")], [9, 5, 9]);
eq("not for the signs alone, one sign, code, or signs that stood there", [pasted("", ";;"), pasted("", "; x"), pasted("```\n", ";; comment", "\n```"), pasted(";; a ", "b")], [-1, -1, -1, -1]);
