// An amount in several parts is one number (real test 12-26: "2 分 30 秒" was read as 30 秒 only, so a right "150 秒" was
// called found nowhere and a changed "3 分 30 秒" was not noticed). One rule for every kind of unit, no list of writings.
import { eq } from "./harness";
import { chineseNumber } from "../src/core/chinese-number";
import { numbersIn, sameNumber, turnedInto } from "../src/core/numbers";
import { checkAnswer, piecesWithTags } from "../src/services/answer-check";

/** Are all numbers of `answer` in `note`? */
const holds = (answer: string, note: string) => { const have = numbersIn(note, { words: true }), all = numbersIn(answer); return all.length > 0 && all.every(n => have.some(m => sameNumber(n, m) || turnedInto(n, m))); };
const all = (name: string, rows: [string, string][], want: boolean) => eq(name, rows.filter(([a, b]) => holds(a, b) !== want), []);

const T = "用时 2 分 30 秒";
all("a length of time, however it is written", [["150 秒", T], ["2.5 分钟", T], ["2 min 30 s", T], ["2'30\"", T], ["2′30″", T], ["2:30", T], ["2 minutes and 30 seconds", T], ["2 分 30 秒", "用时两分三十秒"], ["2 分 30 秒", "2:30"], ["$2\\,\\text{min}\\,30\\,\\text{s}$", T], ["1 小时 20 分", "80 分钟"], ["1 h 20 min", "1:20"], ["3723 s", "1 小时 2 分 3 秒"], ["17 天", "2 周 3 天"]], true);
all("one part changed, or only a part of it", [["3 分 30 秒", T], ["2 分 20 秒", T], ["2 min", T], ["30 秒", T], ["2:40", T], ["100 分 20 秒", T]], false);
all("the same rule for weight, length, money, angles, years, big numbers", [["1200 g", "1 kg 200 g"], ["1 公斤 200 克", "1.2 kg"], ["1.6 kg", "三斤二两"], ["3.2 m", "3 米 20 厘米"], ["3.52 元", "3 元 5 角 2 分"], ["30.25°", "30°15′"], ["30.5°", "30 度 30 分"], ["15 个月", "1 年 3 个月"], ["3.5 亿", "3 亿 5000 万"], ["35000 元", "3 万 5000 元"], ["2.03 A", "2 A 30 mA"]], true);
all("…and a changed part there too", [["1 kg 300 g", "1 kg 200 g"], ["3 米 25 厘米", "3 米 20 厘米"], ["3 元 6 角", "3 元 5 角"]], false);
all("halves", [["90 分钟", "一个半小时"], ["30 分钟", "半小时"], ["18 个月", "一年半"], ["1.75 kg", "三斤半"]], true);
eq("what only stands side by side stays apart", ["粉 15 g，水 240 g", "3 cm 5 m", "2 kg 300 mL", "5 kg\n200 g", "3 月 5 日", "2.5 h 30 min"].map(s => numbersIn(s).map(n => n.text)), [["15 g", "240 g"], ["3 cm", "5 m"], ["2 kg", "300 mL"], ["5 kg", "200 g"], ["3 月", "5 日"], ["2.5 h", "30 min"]]);
eq("分 alone may be a score: not read", numbersIn("得了 8 分，满分 10 分"), []);
{
  const check = (answer: string, tag = "") => checkAnswer(piecesWithTags(answer, tag ? [{ kind: "calc", text: tag, at: 3 }] : []), { sent: [{ kind: "note", name: "n", path: "n.md", text: "粉 15 g，水 240 g，用时 2 分 30 秒，分成 100 份。" }], said: "" }).marks.filter(m => m.is === "number").map(m => answer.slice(m.from, m.to));
  eq("in an answer: the right one is let be, the changed one is marked whole", [check("用时 150 秒。"), check("每份是 1.5 秒。", "2 分 30 秒 / 100 = 1.5 秒"), check("一共 3 分 10 秒。", "2 分 30 秒 + 40 s = 3 分 10 秒"), check("每份是 1.4 秒。", "2 分 30 秒 / 100 = 1.4 秒"), check("用时 3 分 30 秒。"), check("用时约 2 min。")], [[], [], ["3 分 10 秒"], ["1.4 秒"], ["3 分 30 秒"], ["2 min"]]);
}
{
  const t = performance.now();
  for (const s of ["100 g 2 分 ".repeat(5000), "1分".repeat(10000), "1 h 1 m 1 s ".repeat(4000), "一".repeat(20000), "1 ".repeat(20000) + "分"]) numbersIn(s, { words: true });
  eq("long texts take no time", performance.now() - t < 3000, true);
}
eq("numbers in Chinese, one reading for the whole plugin", ["三十二", "一百零五", "一百五", "一千二", "两万五千", "三亿五千万", "一万零三", "十", "三四", ""].map(s => chineseNumber(s)), [32, 105, 150, 1200, 25000, 350000000, 10003, 10, undefined, undefined]);
eq("…digits in a row only where asked for", [chineseNumber("二〇二五"), chineseNumber("二〇二五", { row: true })], [undefined, 2025]);
eq("…with 万 and 亿 in a text", numbersIn("三万五千元，两万，三亿元", { words: true }).map(n => `${n.value}${n.unit}`), ["35000元", "2万", "300000000元"]);
