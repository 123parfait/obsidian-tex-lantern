// 0.5.5: "平均值 ± 标准差" (12-28): both numbers are looked at, and how far the values spread is worked out from the sum
// of the mean. Also tables pasted from a spreadsheet (an empty head), years, and two values that changed places.
import { eq } from "./harness";
import { readTags } from "../src/context/cite";
import { numbersIn } from "../src/core/numbers";
import { notMatching } from "../src/editor/number-says";
import { checkAnswer, piecesWithTags } from "../src/services/answer-check";

function say(note: string, raw: string) {
  const { text, tags } = readTags(raw), r = checkAnswer(piecesWithTags(text, tags), { sent: [{ kind: "note", here: true, path: "a.md", name: "a", text: note }], said: "", typed: "" });
  const kept = { answer: text, marks: r.marks };
  return { marked: r.marks.filter(m => m.is === "number" || m.is === "other").map(m => text.slice(m.from, m.to)), says: notMatching(kept).map(x => x.text) };
}
const fine = { marked: [], says: [] };
eq("how ± is written", ["85.97±0.57%", "(85.97 ± 0.57)%", "85.97%±0.57%", "$85.97 \\pm 0.57$ mm"].map(s => numbersIn(s).map(n => [n.value, n.unit, !!n.spread])).slice(0, 3), Array(3).fill([[85.97, "%", false], [0.57, "%", true]]));

const RAW = "| 杯 | 第几次 | 温度(℃) |\n| --- | --- | --- |\n| 薄杯 | 1 | 86.6 |\n| 薄杯 | 2 | 85.5 |\n| 薄杯 | 3 | 85.8 |\n", MEAN = "<calc>(86.6 + 85.5 + 85.8) / 3 = 85.97 ℃</calc>";
const EMPTY = RAW.replace(/^(.*)\n(.*)\n/, (_, head: string, line: string) => `|  |  |  |\n${line}\n${head}\n`);
for (const [name, note] of [["a head", RAW], ["an empty head, as pasted from a spreadsheet", EMPTY]]) {
  eq(`${name}: right`, say(note, `薄杯平均 85.97 ± 0.57 ℃。${MEAN}`), fine);
  eq(`${name}: the mean is wrong, only that is marked`, say(note, `薄杯平均 88.97 ± 0.57 ℃。${MEAN}`).marked, ["88.97"]);
  eq(`${name}: the spread is wrong, with the right one`, say(note, `薄杯平均 85.97 ± 0.21 ℃。${MEAN}`), { marked: ["0.21 ℃"], says: ["0.21 ℃ 算得不对：SD(86.6, 85.5, 85.8) = 0.57 ℃"] });
}
eq("of all there are, or of the mean: right as well", ["0.46", "0.33"].map(x => say(RAW, `薄杯平均 85.97 ± ${x} ℃。${MEAN}`)), [fine, fine]);
eq("said in words", [say(RAW, `薄杯平均 85.97 ℃，标准差 0.57 ℃。${MEAN}`), say(RAW, `薄杯平均 85.97 ℃，标准差 0.21 ℃。${MEAN}`).marked], [fine, ["0.21 ℃"]]);

const T = "| 杯 | 温度(℃) |\n| --- | --- |\n| 厚杯 | 86.77±0.35 |\n| 薄杯 | 85.97±0.57 |\n";
eq("from a table that has them", say(T, "厚杯 86.77±0.35 ℃，薄杯 85.97±0.57 ℃。"), fine);
eq("the other cup's spread", say(T, "厚杯 86.77±0.57 ℃。"), { marked: ["0.57 ℃"], says: ["原文：86.77±0.35"] });
eq("…a change from one to the other is none", say("| 杯 | 开始(℃) | 结束(℃) |\n| --- | --- | --- |\n| 厚杯 | 92 | 88 |\n", "厚杯从 92 ℃ 降到 88 ℃。"), fine);

const CARD = "作者：Bo Chen\n年份：2019\n加盖后 10 分钟只降 9 ℃（Chen 2019，第 1 页）。";
eq("…also when a sentence of it is quoted, and not the year of another row", [say("论文: Smith（2018）\n核心结论: 加盖后 10 分钟只降 9 ℃", "2018 年，加盖后 10 分钟只降 9 ℃。<src n=\"1\">加盖后 10 分钟只降 9 ℃</src>"), say("# 产量\n\n2019 年产量 5 kg。\n\n2020 年产量 8 kg。", "2019 年产量 8 kg。<src n=\"1\">2020 年产量 8 kg。</src>").marked.length > 0], [fine, true]);
eq("the year of a source", [say(CARD, "2019 年，加盖后 10 分钟只降 9 ℃。"), say(CARD, "2018 年，加盖后 10 分钟只降 9 ℃。").marked], [fine, ["2018 年"]]);
