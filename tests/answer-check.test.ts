// 0.5.3: what an answer rests on is compared by the plugin (user 12-24: nothing made up). A quoted sentence is there
// word for word or it is not; a number with its unit is in what was sent, or worked out from it; a sum is done again.
import { eq } from "./harness";
import { citeRules, hideTags, readTags } from "../src/context/cite";
import { plainNote, quoteInNote, readyNote, sentenceAt, shownQuote } from "../src/context/plain-note";
import { type Sent, inNote, piecesOf, sentEarlier, sentFound, sentHere } from "../src/context/sent";
import { bareNumbers, numbersIn, sameNumber, turnedInto } from "../src/core/numbers";
import { findQuote, saysEnough } from "../src/core/quote-check";
import { checkSum } from "../src/core/sum-check";
import { checkAnswer, piecesWithTags, textOf } from "../src/services/answer-check";

// ---- a quoted sentence ------------------------------------------------------------------------------------------
{
  const page = "手冲三次，萃取率 19.8%、20.1%、20.4%。平均下来\n是 20.1%。粉 120.1 克。The extrac-\ntion was co-operative, 3–5 min (ﬁne).";
  const at = (q: string) => findQuote({ text: page }, q).map(x => page.slice(x.from, x.to));
  eq("quote: full-width signs, spaces and the full stop make no difference", at("手冲三次,萃取率19.8％、20.1％、20.4％。"), ["手冲三次，萃取率 19.8%、20.1%、20.4%"]);
  eq("quote: over a line break", at("平均下来是 20.1%"), ["平均下来\n是 20.1%"]);
  eq("quote: a word broken over two lines, a ligature, a long dash", at("The extraction was cooperative, 3-5 min (fine)."), ["The extrac-\ntion was co-operative, 3–5 min (ﬁne)"]);
  eq("quote: one other character, and it is not there", [at("手冲两次，萃取率 19.8%"), at("手冲三次，萃取率 19.9%"), at("the extractions was")], [[], [], []]);
  eq("quote: never from the middle of a number or a word", [at("20.1 克"), at("9.8%"), at("xtraction was")], [[], [], []]);
  eq("quote: a hyphen and a space where the line broke; a dash after a word is no such hyphen", [findQuote({ text: "all M-\ncores are thin" }, "all M- cores are thin").length, findQuote({ text: "Abstract- This paper is short" }, "This paper is short").length], [1, 1]);
  eq("quote: spaces between two numbers count", findQuote({ text: "3 5 杯" }, "35 杯"), []);
  eq("quote: ² is not 2", findQuote({ text: "x² = 5" }, "x2 = 5"), []);
  eq("quote: which page, and over two pages (for a PDF)", findQuote({ text: "one page here\ntwo pages now", pages: [0, 14] }, "here two").map(x => [x.page, x.pageEnd]), [[1, 2]]);
  eq("quote: 8 Chinese characters or 4 words are enough, less is only a whole line", [saysEnough("手冲三次的萃取率"), saysEnough("手冲三次萃取率"), saysEnough("a b c d"), saysEnough("a b c"), saysEnough("20.1 %", true)], [true, false, true, false, true]);
}

// ---- in a note ---------------------------------------------------------------------------------------------------
{
  eq("note: marks go, words stay", ["手冲**三次**，==20.1%==", "# 标题 [[手冲记录|手冲]] 和 [[b]] [链](http://x.y)", "> - [ ] 做 $U_{dc}*2$ 和 $5 and $6", "| 手冲 | **20.1** |\n|---|---|\n| x | y |", "2*3 a_b x == y \\*星\\*"].map(s => plainNote(s).text.replace(/ +/g, " ")),
    ["手冲三次，20.1%", "标题 手冲 和 b 链", "做 U_{dc}*2 和 $5 and $6", " 手冲 20.1 \n\n x y ", "2*3 a_b x == y *星*"]);
  const md = "# 手冲\n手冲**三次**，萃取率 19.8%、==20.1%==、20.4%。水温 92 ℃。并不是手冲比法压更甜的原因。\n\n| 方法 | 萃取率 |\n|---|---|\n| 法压壶 | 18.6% |\n- 粉 15 g", n = readyNote(md);
  const got = (q: string) => { const r = quoteInNote(n, q); return [r.enough, r.at.map(a => { const s = sentenceAt(md, a.from, a.to); return md.slice(s.from, s.to); })]; };
  eq("note: bold and highlights in the sentence", got("手冲三次，萃取率 19.8%、20.1%"), [true, ["手冲**三次**，萃取率 19.8%、==20.1%==、20.4%。"]]);
  eq("note: a row of a table, with or without its bars", [got("| 法压壶 | 18.6% |"), got("法压壶 18.6%")], [[true, ["| 法压壶 | 18.6% |"]], [true, ["| 法压壶 | 18.6% |"]]]);
  eq("note: a list item is a whole line, a word out of a row is not", [got("粉 15 g"), got("18.6%")[0]], [[true, ["粉 15 g"]], false]);
  eq("note: a piece that left out the “not” is shown with it", got("是手冲比法压更甜的原因"), [true, ["并不是手冲比法压更甜的原因。"]]);
  eq("note: shown without its marks", shownQuote("| 手冲 | **20.1%** |"), "手冲 20.1%");
  const p = piecesOf([{ text: "abc", at: 10 }, { text: "def", at: 13 }, { text: "ghi", at: 30 }]);
  const s = sentHere("a.md", { length: 40, sliceString: () => "" }, p)[0];
  eq("sent: pieces that follow each other are one; places go back to the note", [p?.text, p?.parts, inNote(s, 1, 5), inNote(s, 7, 9), inNote(s, 5, 9)], ["abcdef\nghi", [[0, 10], [7, 30]], { from: 11, to: 15 }, { from: 30, to: 32 }, null]);
}

// ---- numbers -----------------------------------------------------------------------------------------------------
{
  const show = (s: string, words = false) => numbersIn(s, { words }).map(n => `${n.ratio ?? n.value} ${n.unit ?? "-"}`);
  eq("numbers: a row of them shares the unit at the end", [show("19.8、20.1、20.4 %"), show("3–5 分钟"), show("粉水比 1:15，92 ℃")], [["19.8 %", "20.1 %", "20.4 %"], ["3 min", "5 min"], ["1:15 -", "92 °C"]]);
  eq("numbers: a table cell takes the unit of its head", show("| 方法 | 萃取率（%） | 时间 / min |\n|---|---|---|\n| 手冲 | 20.1 | 3 |"), ["20.1 %", "3 min"]);
  eq("numbers: list numbers, headings, code, formulas and names are left alone", [show("1. 手冲\n2. 法压"), show("第 3 天"), show("`5 m` $$x = 5\\,\\mathrm{m}$$"), show("$5 m$，M20 5 more")], [[], [], [], []]);
  eq("numbers: with a unit in a formula", show("$3\\times10^8\\,\\mathrm{m/s}$ 和 $\\eta = 20.1\\%$"), ["300000000 m/s", "20.1 %"]);
  eq("numbers: Chinese numbers and dates, in what is compared against", [show("四分钟，十五克", true), show("2019-03-05", true)], [["4 min", "15 g"], ["2019 年", "3 月", "5 日"]]);
  const N = (s: string) => numbersIn(s, { words: true })[0], same = (a: string, b: string) => sameNumber(N(a), N(b)), turned = (a: string, b: string) => turnedInto(N(a), N(b));
  eq("numbers: another unit or another digit is another number", [same("20.1 %", "20.1 g"), same("20.1 %", "20.2 %"), same("4 分钟", "四分钟"), same("5 个百分点", "5%"), same("-5 %", "5 %"), same("5 %", "-5 %")], [false, false, true, false, false, true]);
  eq("numbers: turned into another unit is worked out, not the same", [same("3 min", "180 s"), turned("3 min", "180 s"), turned("68 °F", "20 ℃"), turned("3 min", "200 s"), turned("20.1 g", "20.1 %")], [false, true, true, false, false]);
}

// ---- sums --------------------------------------------------------------------------------------------------------
{
  const src = numbersIn("手冲三次，萃取率 19.8%、20.1%、20.4%；法压 18.6%。粉 15 g 水 250 g，路 36 km 用 2 h", { words: true });
  const sum = (s: string) => { const r = checkSum(s, n => src.find(x => sameNumber(n, x))); return "bad" in r ? r.bad : r.shown; };
  eq("sum: a mean, done again and shown with its units", sum("(19.8+20.1+20.4)/3 = 20.1%"), "(19.8% + 20.1% + 20.4%) ÷ 3 = 20.1%");
  eq("sum: a difference, a share, rounding is said", [sum("20.1% - 18.6% = 1.5%"), sum("(20.1-18.6)/18.6 = 8.1%"), sum("15/250*100 = 6%"), sum("\\frac{19.8+20.1+20.4}{3} = 20.1\\%"), sum("36 km / 2 h = 18 km/h")],
    ["20.1% − 18.6% = 1.5%", "(20.1% − 18.6%) ÷ 18.6% ≈ 8.1%", "15 g ÷ 250 g × 100 = 6%", "(19.8% + 20.1% + 20.4%) ÷ 3 = 20.1%", "36 km ÷ 2 h = 18 km/h"]);
  eq("sum: wrong result, a number from nowhere, a wrong count, a wrong unit", [sum("(19.8+20.1+20.4)/3 = 20.2%"), sum("(19.8+20.1+20.5)/3 = 20.1%"), sum("(19.8+20.1+20.4)/4 = 15.1%"), sum("(20.1% - 18.6%)/18.6% = 0.081%"), sum("19.8 + 20.1 = 39.9 g")], ["value", "from", "from", "value", "value"]);
  // The text says 10 分钟: "/ 10 = 2.2 ℃" only left "per minute" out (user test 12-25); added up, minutes stay no degrees
  const cup = numbersIn("纸杯 90 ℃，10 分钟后 68 ℃", { words: true }), cups = (s: string) => { const r = checkSum(s, n => cup.find(x => sameNumber(n, x) || (n.unit === undefined && n.value === x.value))); return "bad" in r ? r.bad : r.shown; };
  eq("sum: a rate said without its \"per minute\" counts", [cups("(90 ℃ - 68 ℃) / 10 = 2.2 ℃"), cups("(90 - 68) / 10 = 2.2"), cups("(90 ℃ - 68 ℃) / 10 = 2.3 ℃"), cups("90 ℃ + 10 = 100 ℃"), cups("(90 ℃ - 68 ℃) / 10 = 2.2 g")],
    ["(90 ℃ − 68 ℃) ÷ 10 min = 2.2 ℃/min", "(90 ℃ − 68 ℃) ÷ 10 min = 2.2 ℃/min", "value", "value", "value"]);
  eq("sum: never run as code, never divided by nothing", [sum("alert(1) = 3"), sum("15 g / (20.1% - 20.1%) = 3 g"), sum("20.1%"), sum("20.1% = 20%")], ["form", "value", "form", "form"]);
}

// ---- tags --------------------------------------------------------------------------------------------------------
{
  const full = "手冲是 20.1%。<src n=\"2\">手冲三次</src> 法压低。<guess/>\n\n| a |\n|---|\n| 1 |\n<src n=1>x\ny</src>\n<calc>1+1=2</calc>\n\n完。<known></known>";
  const r = readTags(full);
  eq("tags: gone from the answer, and read", [r.text, r.tags.map(t => [t.kind, t.n ?? 0, t.text, t.at])], ["手冲是 20.1%。法压低。\n\n| a |\n|---|\n| 1 |\n\n完。", [["src", 2, "手冲三次", 6], ["guess", 0, "", 9], ["src", 1, "x\ny", 11], ["calc", 0, "1+1=2", 11], ["known", 0, "", 12]]]);
  const seen = Array.from({ length: full.length + 1 }, (_, i) => hideTags(full.slice(0, i)));
  eq("tags: never seen while the answer is written, not even begun", seen.filter(s => /[<>]|src|calc|guess|known|三次/.test(s)), []);
  eq("tags: an answer that says nothing of the kind stays as it is", [readTags("a < b, <b>x</b>\n").text, readTags("One. Two").tags], ["a < b, <b>x</b>\n", []]);
  eq("tags: Latin sentences keep the space between them", readTags("One. <src n='1'>one</src> Two.<guess/> Three").text, "One. Two. Three");
  const pieces = piecesWithTags(r.text, r.tags);
  eq("tags: each one belongs to the part right before it", [textOf(pieces) === r.text, pieces.map(p => [p.src.trim().slice(0, 4), p.tags.map(t => t.kind).join(",")])], [true, [["手冲是 ", "src"], ["法压低。", "guess"], ["| a ", "src,calc"], ["完。", "known"]]]);
}

// ---- a whole answer ----------------------------------------------------------------------------------------------
const sent: Sent[] = [
  { kind: "note", here: true, path: "咖啡.md", name: "咖啡", text: "想比较两种做法。粉 15 g。" },
  { kind: "note", path: "手冲记录.md", name: "手冲记录", heading: "3 月测试", text: "手冲**三次**，萃取率 19.8%、20.1%、20.4%。\n水温 92 ℃，时间 180 s。" },
  { kind: "note", path: "法压壶记录.md", name: "法压壶记录", text: "| 次数 | 萃取率 |\n|---|---|\n| 法压壶第一次 | 18.6% |" },
];
const check = (raw: string, over: Partial<Parameters<typeof checkAnswer>[1]> = {}) => {
  const { text, tags } = readTags(raw), r = checkAnswer(piecesWithTags(text, tags), { sent, said: "手冲和法压差多少，我用 200 g 水", ...over });
  return { text, quotes: r.cited.map(c => c.quote), marks: r.marks.map(m => [m.is, text.slice(m.from, m.to), m.ids ?? m.sums ?? []]), sums: r.marks.flatMap(m => m.sums ?? []), wrong: r.wrong.map(w => w.what) };
};
{
  const Q = "手冲**三次**，萃取率 19.8%、20.1%、20.4%。", R = "| 法压壶第一次 | 18.6% |";
  const ok = check(`手冲平均 20.1%。<src n="2">手冲三次，萃取率 19.8%、20.1%、20.4%</src><calc>(19.8+20.1+20.4)/3 = 20.1%</calc> 法压是 18.6%。<src n="3">| 法压壶第一次 | 18.6% |</src> 可能是泡得久。<guess/>`);
  eq("answer: sentences, a sum, a guess", [ok.quotes, ok.marks, ok.sums, ok.wrong], [[Q, R], [["source", "手冲平均 20.1%。", [1]], ["source", "法压是 18.6%。", [2]], ["guess", "可能是泡得久。", []]], ["(19.8% + 20.1% + 20.4%) ÷ 3 = 20.1%"], []]);
  // (12-29: "none of them gives a value" was right, and was called without a source)
  eq("answer: nothing there to quote: said by AI, with no source and no warning", [check("都没有写水的硬度。<src none/> 手冲平均 20.1%。<guess/>").marks, check("都没有写水的硬度。<src none></src>").wrong], [[["absent", "都没有写水的硬度。", []], ["guess", "手冲平均 20.1%。", []]], []]);
  eq("answer: one character changed in the quotation: not a source", check(`手冲更稳定。<src n="2">手冲四次，萃取率 19.8%、20.1%、20.4%</src>`), { text: "手冲更稳定。", quotes: [], marks: [["lost", "手冲更稳定。", []]], sums: [], wrong: ["quote"] });
  // (0.5.5, 12-29: AI counted the texts wrong in 3 of 24 right answers, and 10 of its sentences were called not found)
  eq("answer: the right words under the wrong number: the text they stand in is their source", [3, 7].map(n => { const got = check(`手冲更稳定。<src n="${n}">手冲三次，萃取率 19.8%、20.1%、20.4%</src>`); return [got.wrong, got.marks[0][0], got.quotes[0].includes("20.4%")]; }), [[[], "source", true], [[], "source", true]]);
  eq("answer: words that stand in none of the texts, whatever number is given", [3, 7].map(n => check(`手冲更稳定。<src n="${n}">手冲四次，萃取率 19.8%、20.1%、20.4%</src>`).marks[0][0]), ["lost", "lost"]);
  const bad = check(`法压是 18.9%。<src n="3">| 法压壶第一次 | 18.6% |</src>`);
  eq("answer: a number changed by one digit is marked, the source stays", [bad.marks, bad.wrong], [[["source", "法压是 18.9%。", [1]], ["number", "18.9%", []]], ["number"]]);
  eq("answer: the same number with another unit is marked", check(`法压是 18.6 g。<src n="3">| 法压壶第一次 | 18.6% |</src>`).marks.at(-1), ["number", "18.6 g", []]);
  eq("answer: a sum that does not come to that, or uses a number from nowhere", [check(`平均 20.2%。<calc>(19.8+20.1+20.4)/3 = 20.2%</calc>`).wrong, check(`平均 20.3%。<calc>(19.8+20.1+21.0)/3 = 20.3%</calc>`).wrong], [["sum", "number"], ["sum", "number"]]);
  eq("answer: AI says nothing, but the number stands in one place: that sentence is its source", check("法压是 18.6%。"), { text: "法压是 18.6%。", quotes: [R], marks: [["source", "法压是 18.6%。", [1]]], sums: [], wrong: [] });
  eq("answer: numbers you gave yourself are fine", check("用 200 g 水。<guess/>").marks, [["guess", "用 200 g 水。", []]]);
  eq("answer: a unit changed is worked out by the plugin", check("要 3 分钟。").sums, ["180 s = 3 分钟"]);
  eq("answer: in a table each cell is looked at", check(`| 做法 | 萃取率 |\n|---|---|\n| 手冲 | 20.1% |\n| 法压 | 18.9% |\n<src n="2">手冲三次，萃取率 19.8%、20.1%、20.4%</src>`).marks.at(-1), ["number", "18.9%", []]);
  eq("answer: a formula, code and a bare count are not questioned", check("$$E = 9.8\\,\\mathrm{m}$$\n\n```\n5 kg\n```\n\n再试 3 次。<guess/>").wrong, []);
  eq("answer: general knowledge is only said to be that", check("水在 100 ℃ 沸腾。<known/>").marks, [["known", "水在 100 ℃ 沸腾。", []]]);
  eq("answer: one <guess/> also covers the sentences right before it", check(`第一句。第二句。<guess/>\n\n第三句。`).marks, [["guess", "第一句。", []], ["guess", "第二句。", []]]);
  eq("answer: words between quotation marks have to be there too", check(`笔记里写着「手冲的萃取率总是最高的」。<src n="3">| 法压壶第一次 | 18.6% |</src>`).wrong, ["words"]);
  eq("answer: nothing was sent, nothing to compare", check("水温 92 ℃。", { sent: [] }), { text: "水温 92 ℃。", quotes: [], marks: [], sums: [], wrong: [] });
  eq("answer: a number read in a picture cannot be compared", check("力矩是 7.7 N。", { seen: "Read: 7.7 N" }).marks, [["source", "力矩是 7.7 N。", [1]]]);
  eq("answer: a badly copied quotation is no source, also when the number is found (that place is the plugin's, not AI's)", [check(`法压是 18.6%。<src n="3">法压壶只有 18.6%</src>`).wrong, check(`法压是 18.6%。<src n="3">法压壶只有 18.6%</src>`).quotes], [["quote"], [R]]);
  eq("answer: a title or a translation says so once, and nothing is shown", check("手冲与法压的比较<plain/>").marks, [["plain", "手冲与法压的比较", []]]);
}

// ---- named at the end of a sentence with semicolons (user 12-27: 「没有依据」 beside a right 4 ℃) ------------------------
{
  const both = "早上水温 92 ℃、用时 150 s；下午水温 88 ℃、用时 185 s。", other = "晚上水温 90 ℃。", texts: Sent[] = [{ kind: "note", here: true, path: "a.md", name: "a", text: `水温 88 ℃，水温 92 ℃。\n${both}\n${other}` }];
  const said = (raw: string) => check(raw, { sent: texts, said: "比一比" }), tag = `<src n="1">${both}</src>`, sums = "<calc>92-88 = 4 ℃</calc><calc>185-150 = 35 s</calc>";
  eq("semicolon: the parts before belong to it too", said(`下午 88 ℃，比早上的 92 ℃ 低 4 ℃；用时多 35 s。${tag}${sums}`).marks.map(m => [m[0], m[1]]), [["source", "下午 88 ℃，比早上的 92 ℃ 低 4 ℃；"], ["source", "用时多 35 s。"]]);
  eq("semicolon: also one that has no number", said(`下午更凉；用时 185 s。${tag}`).marks.map(m => m[0]), ["source", "source"]);
  const alien = said(`晚上 90 ℃；用时 185 s。${tag}`), wrong = said(`下午 87 ℃；用时 185 s。${tag}`);
  eq("semicolon: not one with a number of another place, nor one from nowhere", [alien.quotes, alien.marks.map(m => m[2]), wrong.marks.map(m => [m[0], m[1]])], [[other, both], [[1], [2]], [["number", "87 ℃"], ["source", "用时 185 s。"]]]);
  eq("semicolon: another sentence before stays without", said(`下午更凉。用时 185 s。${tag}`).marks.map(m => m[1]), ["用时 185 s。"]);
}

// ---- what is asked for -------------------------------------------------------------------------------------------
{
  const quick = citeRules(sent, { quick: true }), deep = citeRules(sent, { quick: false, partly: true });
  eq("rules: the texts by number; this note is never named", [quick.includes("[1] the note being written; [2] the note \"手冲记录\", under \"3 月测试\"; [3] the note \"法压壶记录\""), quick.includes("\"咖啡\"")], [true, false]);
  eq("rules: only a deep request asks for every sentence", [quick.includes("Nothing else needs a tag"), deep.includes("every sentence"), deep.includes("Only parts of the notes were sent")], [true, true, true]);
  eq("rules: nothing went along, nothing is asked for", citeRules([], { quick: false }), "");
  const found = sentFound([{ key: "k", path: "b.md", name: "b", heading: "H", text: "t", snippet: "", terms: [] }]);
  eq("texts: a passage found elsewhere", found, [{ kind: "note", path: "b.md", name: "b", heading: "H", text: "t" }]);
  const src = (quote: string, path = "b.md", check = "same") => ({ id: 1, kind: "note", path, name: "b", quote, check });
  eq("texts: sentences quoted earlier may be quoted again (once each, not what goes along anyway, not what never matched)", sentEarlier([src("甲句"), src("乙句"), src("甲句"), src("丙句", "a.md"), src("丁", "b.md", "none")], [{ kind: "note", path: "a.md", name: "a", text: "有丙句" }], "a.md").map(s => [s.path, s.text, s.known?.length]), [["b.md", "甲句\n乙句", 2]]);
}

// A long list without any unit is read in one go (12-24): as one pattern it could be cut in ever more ways, and a note
// with 25 values like 100,200,300,… made Obsidian stand still. The limit is wide: it used to take minutes
{
  const t0 = Date.now(), groups = Array.from({ length: 600 }, (_, i) => 100 + (i % 900)).join(","), csv = Array.from({ length: 3000 }, (_, i) => (i * 1.37).toFixed(2)).join(", ");
  eq("a long list of bare numbers: nothing measured in it, and no wait", [numbersIn(groups, { words: true }).length, numbersIn(csv, { words: true }).length, Date.now() - t0 < 3000], [0, 0, true]);
  eq("the numbers before a unit at the end of a row still share it", numbersIn("19.8、20.1、20.4 %, 3–5 分钟, 7, 8").map(n => `${n.value} ${n.unit}`), ["19.8 %", "20.1 %", "20.4 %", "3 min", "5 min"]);
}

// Numbers no unit follows (12-25): a table made from "小红 85" had a mark in every cell
{
  const table = (head: string, ...cells: string[]) => `| 项 | ${head} |\n|---|---|\n` + cells.map((c, i) => `| 第${i + 1}行 | ${c} |\n`).join("");
  const bad = (answer: string, text: string, typed = "做成表格") => { const r = check(answer, { sent: [{ kind: "note", path: "a.md", name: "a", text }], said: typed, typed }); return r.marks.filter(m => m[0] === "number").map(m => m[1]); };
  eq("bare: a table from sentences, a list, pasted rows; one changed digit is still marked", [bad(table("分数", "90", "85", "86"), "小明 90，小红 85。"), bad(table("分数", "90", "-5"), "- 小明：90\n- 小红：-5"), bad(table("分数", "90", "85", "1200", "58"), "```\n小明,90,85\n小红,1,200\n```")], [["86"], [], ["58"]]);
  eq("bare: the unit named before it on its line, and no other", [bad(table("萃取率（%）", "19.8", "18.6", "18.7"), "萃取率（%）：手冲 19.8，法压 18.6"), bad(table("时间（s）", "19.8"), "萃取率（%）：手冲 19.8"), bad("温度 90 ℃。", "温度 90")], [["18.7"], ["19.8"], ["90 ℃"]]);
  eq("typed: yours with the unit of its place; not one of another unit, not how many", [bad(table("温度（℃）", "85", "90"), "温度 80 ℃", "把 90 改成 85"), bad("温度是 85 ℃。", "温度 80 ℃", "改成 85"), bad(table("温度（℃）", "85"), "温度 80 ℃", "萃取率 85%"), bad(table("萃取率（%）", "20"), "萃取率 19 %", "列 20 条")], [[], [], ["85"], ["20"]]);
  eq("bare: names, addresses and list numbers are none; a grouped number is read both ways", [bareNumbers("M20 https://a.b/77 v1.2\n3. 甲 4").map(n => n.value), bareNumbers("1,200").map(n => n.value)], [[4], [1200, 1, 200]]);
  eq("bare: a mean of them is worked out again", check("平均见表。<calc>(90+85)/2 = 87.5</calc>\n\n" + table("分数", "87.5"), { sent: [{ kind: "note", path: "a.md", name: "a", text: "小明 90，小红 85" }] }).wrong, []);
  eq("bare: a unit in the notes comes before a bare one", check("平均 88.5 ℃。<calc>(92+85)/2 = 88.5 ℃</calc>", { sent: [{ kind: "note", path: "a.md", name: "a", text: "第一次 92，后来 92 ℃ 和 85 ℃" }], said: "92", typed: "92" }).sums, ["(92 ℃ + 85 ℃) ÷ 2 = 88.5 ℃"]);
  const t0 = Date.now(), long = Array.from({ length: 20000 }, (_, i) => 100 + (i % 900)).join(",");
  eq("bare: a long pasted list, no wait", [bad(table("值", "100", "99"), long + "\n" + "（".repeat(20000)), Date.now() - t0 < 3000], [["99"], true]);
}

// A ratio or "16 倍" that was worked out rightly was taken for made up (12-26): a sum never ends in a ratio
{
  const text = "粉 15 g，水 240 g，用时 2 分 30 秒。\n甲组 10 人，乙组 20 人。\n旧的水 250 g，牛奶 240 mL。", src = `<src n="1">粉 15 g，水 240 g，用时 2 分 30 秒。</src>`;
  const bad = (answer: string) => check(answer, { sent: [{ kind: "note", path: "a.md", name: "a", text }], said: "算出粉水比" }).marks.filter(m => m[0] === "number").map(m => m[1]);
  eq("ratio: it holds when the division does, whichever number is said first, also from two units", ["粉水比是 1:16。" + src + "<calc>240 g / 15 g = 16</calc>", "粉水比是 1:16。<calc>15/240 = 0.0625</calc>", "水粉比是 16：1。<calc>240/15 = 16</calc>", "人数比是 1:2。<calc>20/10 = 2</calc>", "比是 1:16。<calc>240 mL / 15 g = 16</calc>", "比是 2:3。<calc>10/15 = 0.67</calc>"].map(bad), [[], [], [], [], [], []]);
  eq("ratio: rounded as it is written, or as the sum says it", ["比是 1:16.7。<calc>250 g / 15 g = 16.67</calc>", "比是 1:17。<calc>250 g / 15 g = 17</calc>", "比是 1:16.8。<calc>250 g / 15 g = 16.67</calc>", "比是 1:1。<calc>20/15 = 1.33</calc>"].map(bad), [[], [], ["1:16.8"], ["1:1"]]);
  eq("ratio: both numbers in the sentence it is from, of one unit", ["粉水比是 15:240。" + src, "比是 15:30。" + src, "粉水比是 15:250。" + src].map(bad), [[], ["15:30"], ["15:250"]]);
  eq("ratio: a wrong one is still marked: another number, no sum (a right one needs none), a sum that does not hold, a sum that is no division", ["粉水比是 1:15。" + src + "<calc>240 g / 15 g = 16</calc>", "粉水比是 1:16。" + src, "粉水比是 1:15。<calc>240 g / 15 g = 15</calc>", "比是 1:225。<calc>240 g - 15 g = 225 g</calc>", "比是 1:8。<calc>240 g / 15 g / 2 = 8</calc>"].map(bad), [["1:15"], [], ["1:15"], ["1:225"], ["1:8"]]);
  eq("times as much: from a division of two of its numbers, no other sum", ["水是粉的 16 倍。" + src + "<calc>240/15 = 16</calc>", "水是粉的 16 倍。<calc>240 g / 15 g = 16 倍</calc>", "水是粉的 15 倍。" + src + "<calc>240/15 = 16</calc>", "多了 225 倍。<calc>240 g - 15 g = 225 g</calc>", "平均 15 倍。<calc>(10 + 20)/2 = 15</calc>"].map(bad), [[], [], ["15 倍"], ["225 倍"], ["15 倍"]]);
}
