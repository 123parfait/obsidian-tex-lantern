// The morning's and the afternoon's numbers changed over, with a sum beside it that is right in itself: the sum does not
// make it the morning's (found by a review of t-patch 0107). And so much in a time: 3000 rpm = 每秒 50 转.
import { readTags } from "../src/context/cite";
import { numbersIn, sameNumber, turnedInto } from "../src/core/numbers";
import { numberChanges } from "../src/core/number-changes";
import { checkAnswer, piecesWithTags } from "../src/services/answer-check";
import { eq } from "./harness";

const AM = "早上：粉 15 g，水 240 g，用时 2 分 30 秒。", PM = "下午：粉 18 g，水 270 g，用时 3 分 05 秒。", NOTE = `${AM}\n${PM}`;
const q = (s: string) => `<src n="1">${s}</src>`, calc = (s: string) => `<calc>${s}</calc>`;
/** Said to be from elsewhere (with the sentences it is from), and said to be from nowhere. */
function look(raw: string, note = NOTE, over = {}) {
  const { text, tags } = readTags(raw), r = checkAnswer(piecesWithTags(text, tags), { sent: [{ kind: "note", here: true, path: "a.md", name: "a", text: note }], said: "换一下单位", ...over });
  const cut = (is: string) => r.marks.filter(m => m.is === is).map(m => [text.slice(m.from, m.to), ...(m.ids ?? []).map(i => r.cited[i - 1].quote)]);
  return { other: cut("other"), bad: cut("number").map(m => m[0]), wrong: r.wrong.map(w => w.what) };
}
const fine = { other: [], bad: [], wrong: [] };

{
  const swapped = { other: [["18000 mg", PM]], bad: [], wrong: ["other"] };
  eq("the afternoon's 18 g as the morning's, in another unit: said, however the sum is written", [`早上的粉是 18000 mg。${q(AM)}`, `早上的粉是 18000 mg。${q(AM)}${calc("18 g = 18000 mg")}`, `早上的粉是 18000 mg。${q(AM)}${calc("18*1000 = 18000 mg")}`].map(s => look(s)), [swapped, swapped, swapped]);
  eq("what went into the sum too", look(`早上的粉是 18 g，也就是 18000 mg。${q(AM)}${calc("18 g = 18000 mg")}`).other.map(o => o[0]), ["18 g", "18000 mg"]);
  eq("the right one, and the right sentence", [look(`早上的粉是 15000 mg。${q(AM)}${calc("15 g = 15000 mg")}`), look(`下午的粉是 18000 mg。${q(PM)}${calc("18*1000 = 18000 mg")}`)], [fine, fine]);
  eq("a length of time", look(`早上用了 185 秒。${q(AM)}${calc("3*60+5 = 185 秒")}`).other, [["185 秒", PM]]);
  eq("a ratio and a share of it", [look(`早上的粉水比是 1:15。${q(AM)}${calc("270/18 = 15")}`).other, look(`早上的粉水比是 1:16。${q(AM)}${calc("240/15 = 16")}`)], [[["1:15", PM]], fine]);
  eq("through another sum", look(`早上每克粉用的水是 15 g，粉是 18000 mg。${q(AM)}${calc("18 g = 18000 mg")}${calc("270 g / 18000 mg = 15")}`).other.map(o => o[0]).includes("18000 mg"), true);
}
{
  eq("two sentences, one of them quoted: a difference, a mean, a share are no mistake", [
    look(`下午比早上多 35 秒。${q(PM)}${calc("(3*60+5)-(2*60+30) = 35 秒")}`), look(`平均用粉 16.5 g。${q(AM)}${calc("(15+18)/2 = 16.5 g")}`),
    look(`下午的水是早上的 1.125 倍。${q(AM)}${calc("270/240 = 1.125")}`), look(`下午比早上多 3000 mg。${q(AM)}${q(PM)}${calc("(18-15)*1000 = 3000 mg")}`)], [fine, fine, fine, fine]);
  eq("nothing quoted, or nothing of the kind in what is quoted", [look(`早上的粉是 18000 mg。${calc("18 g = 18000 mg")}`), look(`味道偏酸，下午的粉是 18000 mg。<src n="1">味道偏酸，回味短。</src>${calc("18 g = 18000 mg")}`, `味道偏酸，回味短。\n${NOTE}`)], [fine, fine]);
  eq("your own number, next to the note's", look(`你说的 20 g 是 20000 mg，笔记里是 15 g。${q(AM)}${calc("20 g = 20000 mg")}`, NOTE, { said: "20 g 是多少 mg", typed: "20 g 是多少 mg" }), fine);
  const table = "| 时间 | 粉 (g) |\n|---|---|\n| 早上 | 15 |\n| 下午 | 18 |";
  eq("rows of a table, whose unit stands in the head", [look(`早上的粉是 18000 mg。${q("| 早上 | 15 |")}${calc("18 g = 18000 mg")}`, table).other.map(o => o[0]), look(`早上的粉是 15000 mg。${q("| 早上 | 15 |")}${calc("15 g = 15000 mg")}`, table)], [["18000 mg"], fine]);
}
{
  const R = "转速 3000 rpm。";
  eq("turns a minute and a second", ["转速是 50 r/s。", `每秒 50 转。${calc("3000/60 = 50 转/秒")}`, `即 50 转/秒。${calc("3000 转/分 = 50 转/秒")}`, `每秒转 50 转。${q(R)}`, "每分钟 3000 转。"].map(s => look(s, R)), [fine, fine, fine, fine, fine]);
  eq("a wrong one is still said", [look("每秒 3000 转。", R).bad, look("转速是 500 r/s。", R).bad, look(`每秒 60 转。${calc("3000/60 = 60 转/秒")}`, R).bad], [["3000 转"], ["500 r/s"], ["60 转"]]);
  eq("any amount in a time", [look(`每秒 1.6 g。${calc("240/(2*60+30) = 1.6 g/s")}`), look("每分钟 100 g。", "流速：每秒 100 g。").bad, look("每分钟 6 kg。", "流速：每秒 100 g。")], [fine, ["100 g"], fine]);
  eq("Hz is no turns a second by itself: which frequency is meant is not said", look("频率是 50 Hz。", R).bad, ["50 Hz"]);
  const [a, b, c] = ["每天早上喝 15 g", "15 g", "0.015 kg"].map(s => numbersIn(s)[0]);
  eq("a time beside only one of them says nothing against it", [sameNumber(a, b), sameNumber(b, a), turnedInto(c, a)], [true, true, true]);
  eq("a rewrite that makes 每秒 into 每分钟 is named; the same said another way is not", [numberChanges("流速：每秒 100 g。", "流速：每分钟 100 g。"), numberChanges("每秒 50 转。", "转速 50 r/s。"), numberChanges("每天喝 15 g。", "喝 15 g。")],
    [{ gone: ["100 g/s"], came: ["100 g/min"], moved: false }, null, { gone: ["15 g/d"], came: ["15 g"], moved: false }]);
  const kept: [string, string, string?][] = [["每公斤 10 元。", "单价 10 元/公斤。"], ["每月 3000 元。", "房租是 3000 元/月。"], ["转速 3000 rpm。", "每分钟 3000 转。"], ["每小时 60 km。", "时速 60 km/h。"], ["每分钟流出 6 L。", "每秒流出 100 mL。"], ["每人每天喝 2 L。", "每天每人喝 2 L 水。"], ["每天喝 2 L。", "每天早上起来以后先慢慢地喝完 2 L。"], ["每天早上起来以后先慢慢地喝完 2 L。", "每天喝 2 L。"], ["每袋 500 g，买了 3 袋。", "买了 3 袋，每袋 500 g。"], ["每次 15 g，每天 2 次。", "每天 2 次，每次 15 g。"], ["粉 15 g，水 240 g。", "水 240 g，粉 15 g。"], ["每公斤 10 元。", "每斤 10 元。", "改成每斤 10 元"], ["每公斤 10 元。", "每斤 10 元。", "把每公斤改成每斤"], ["每公斤 10 元。", "每斤 10 元。", "单位改成每斤"], ["He ran 5 km a day.", "He ran 5 km per day."], ["每天做 20 个，每个 5 g。", "每天 20 个，一个 5 g。"], ["一袋 500 g。", "每袋 500 g。"], ["每 5 分钟记录一次，水温 92 ℃。", "每 5 分钟记一次水温，水温 92 ℃。"]];
  eq("said of the same, or asked for: no change", kept.filter(([x, y, asked]) => { const r = numberChanges(x, y, asked); return r && (r.gone.length || r.came.length); }).map(([x, y, asked]) => [x, y, numberChanges(x, y, asked)]), []);
  const lost: [string, string, string?][] = [["每公斤 10 元。", "每斤 10 元。"], ["每公斤 10 元。", "10 元/斤。"], ["10 元/公斤。", "10 元/斤。"], ["每小时 60 km。", "一共 60 km。"], ["速度 60 km/h。", "开了 60 km。"], ["每人每天 2 L。", "2 L/人。"], ["每人每天 2 L。", "2 L/天。"], ["每袋 500 g。", "每箱 500 g。"], ["跑 5 km。", "每天跑 5 km。"], ["每天 2 杯。", "每周 2 杯。"], ["每公斤 10 元。", "每斤 10 元。", "每公斤 10 元这句短一点"], ["每分钟 6 L。", "每小时 6 L。"]];
  eq("said of something else now: named", lost.filter(([x, y, asked]) => { const r = numberChanges(x, y, asked); return !r?.came.length || (!asked && !r.gone.length); }).map(([x, y, asked]) => [x, y, numberChanges(x, y, asked)]), []);
  eq("…with what each was said of", [numberChanges("每公斤 10 元。", "每斤 10 元。"), numberChanges("每小时 60 km。", "一共 60 km。")], [{ gone: ["10 元/kg"], came: ["10 元/斤"], moved: false }, { gone: ["60 km/h"], came: ["60 km"], moved: false }]);
  eq("the time of the next words is not taken", numbersIn("粉 15 g，每天两次，用时 30 秒").map(n => n.per), [undefined, undefined]);
}
{
  // your own number in the sum beside it (user 12-27): "20 g" is what you asked about, never said to be from elsewhere
  const said = { said: "如果用 20 g 粉，按早上的比例要多少水", typed: "如果用 20 g 粉，按早上的比例要多少水" }, need = `用 20 g 粉要 320 g 水。${q(AM)}`;
  eq("your own amount with the morning's ratio", [look(need + calc("20*240/15 = 320 g"), NOTE, said), look(need + calc("20 g * 240 g / 15 g = 320 g"), NOTE, said)], [fine, fine]);
  eq("…with the afternoon's numbers it is still said", look(`用 20 g 粉要 300 g 水。${q(AM)}${calc("20*270/18 = 300 g")}`, NOTE, said).other.some(o => o[0] === "300 g"), true);
  eq("your number put in place of the morning's own is still said", look(`早上的粉是 20 g。${q(AM)}`, NOTE, said).other.map(o => o[0]), ["20 g"]);
}
