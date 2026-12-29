// What a trial with 30 questions about papers found wrong in the check of answers (2026-12-28), with made-up examples:
// units it could not read were never compared, counts neither, right numbers of tables and right sums were called wrong,
// AI's own conclusions were given a source, and words were missing where a tag had stood.
import { eq } from "./harness";
import { readTags } from "../src/context/cite";
import { quoteInNote, readyNote } from "../src/context/plain-note";
import { numbersIn, sameNumber, turnedInto } from "../src/core/numbers";
import { rowNumbers } from "../src/core/row-units";
import { convert } from "../src/core/units";
import { partsOf } from "../src/editor/source-marks";
import { countsIn, wrongCounts } from "../src/services/answer-counts";
import { checkAnswer, piecesWithTags } from "../src/services/answer-check";
import { pickItems } from "../src/tasks/pick";

const look = (raw: string, text: string) => {
  const { text: answer, tags } = readTags(raw), pieces = piecesWithTags(answer, tags), r = checkAnswer(pieces, { sent: [{ kind: "note", path: "a.pdf", name: "a", text }], said: "", typed: "" });
  const of = (is: string[]) => r.marks.filter(m => is.includes(m.is)).map(m => answer.slice(m.from, m.to).trim());
  return { answer, pieces, r, bad: of(["number", "other", "lost", "unit"]), ticks: of(["source"]), guess: of(["guess"]), sums: r.marks.flatMap(m => m.sums ?? []) };
};
const q = (s: string) => `<src n="1">${s}</src>`, units = (s: string) => numbersIn(s).map(n => `${n.value} ${n.unit}`);

// ---- numbers without a unit (user 12-29: an invented 0.92 passed) -----------------------------------------------
{
  const T = "The score of blend A is 0.87, that of blend B 0.83 (Fig. 12). In 2021 the share was 61%, at up to 14 000 g.", say = (n: string) => look(`A 的得分是 ${n}。${q("The score of blend A is 0.87, that of blend B 0.83 (Fig. 12).")}`, T).bad;
  eq("one that stands nowhere is marked, one that stands there is not", [say("0.92"), say("0.87"), say("0.9"), say("约 0.9")], [["0.92"], [], ["0.9"], []]);
  eq("no value: names, links, formulas, references, lists, headings", ["GPT-35 的 0.87", "[[a.pdf#page=17|第 17 页]]的 0.87", "$x = 12.5$ 时的 0.87", "[31] 0.87", "图 12 里的 0.87"].flatMap(say).concat(look("## 12.5 结果\n\n25. 第一项\n", T).bad), []);
  eq("worked out, or what AI calls its own", [look("两者差 0.04。" + q("The score of blend A is 0.87, that of blend B 0.83 (Fig. 12)."), T).bad, look("比值是 1.05。<calc>0.87/0.83 = 1.05</calc>", T).bad, look("一般是 0.97。<known/>", T).bad], [[], [], []]);
  eq("thousands set apart by a space are one number", [look("最高 14000 g。" + q("at up to 14 000 g."), T).bad, look("最高 14 000 g。", T).bad, look("最高 15 000 g。", T).bad, numbersIn("45 100 200 ml").map(n => n.value)], [[], [], ["15 000 g"], [200]]);
}

// ---- units -------------------------------------------------------------------------------------------------------
{
  const all = "μL,µL,微升,nL,ng/mL,mM,μM,nM,mol/L,M,Wm⁻²,W/m²,cGy,mGy,keV,MeV,eV,Nm,N·m,ps,wt%,vol%,U/mL,IU,cells/mL,个/mL,C,mF,mPa·s,mA g⁻¹,Ω cm²,cm⁻¹,kJ mol⁻¹".split(",");
  eq("units: every one of these is read", all.filter(u => numbersIn(`加入 737 ${u}。`)[0]?.value !== 737), []);
  eq("units: one amount, whichever way its unit is written", [units("5 mA g⁻¹"), units("5 mA g−1"), units("5 mA/g"), units("$5\\ \\mathrm{mA\\,g^{-1}}$"), units("0.4 Wm−2"), units("0.4 W/m²"), units("8 Ω cm2"), units("$8\\ \\Omega\\,\\mathrm{cm}^2$"), units("$50\\ \\mu\\mathrm{L}$")],
    [["5 mA/g"], ["5 mA/g"], ["5 mA/g"], ["5 mA/g"], ["0.4 W/m^2"], ["0.4 W/m^2"], ["8 Ω·cm^2"], ["8 Ω·cm^2"], ["50 μL"]]);
  eq("units: a dash between two amounts is no power; 3M tape and 7M parameters are no moles", [units("20 h−2 h"), units("3 h-2 h"), units("5 g -1 g"), units("3M 胶带"), units("7M 参数"), units("3C 产品")], [["20 h", "2 h"], ["3 h", "2 h"], ["5 g", "1 g"], [], [], []]);
  eq("units: they turn into each other, and 5 wt% is not 5 vol%", [convert(50, "μL", "mL"), convert(2, "keV", "eV"), convert(1, "M", "mM"), convert(5, "wt%", "%"), convert(5, "wt%", "vol%")].map(v => v && Number(v.toFixed(9))), [0.05, 2000, 1000, 5, null]);
  const T = "Then 50 μL of buffer was added to each well.";
  eq("units: another amount beside the quoted sentence is seen, the right one passes", [look(`每孔加入 700 μL 缓冲液。${q(T)}`, T).bad, look(`每孔加入 700 微升缓冲液。${q(T)}`, T).bad, look(`每孔加入 50 微升缓冲液。${q(T)}`, T).bad, look(`每孔加入 0.05 mL 缓冲液。${q(T)}`, T).bad], [["700 μL"], ["700 微升"], [], []]);
  eq("units: how old, also with the spread between number and unit", [look(`平均 41.2 岁（标准差 8.7）。${q("The mean age was 41.2 (SD = 8.7) years.")}`, "The mean age was 41.2 (SD = 8.7) years.").bad, look(`平均 44.2 岁。${q("The mean age was 41.2 (SD = 8.7) years.")}`, "The mean age was 41.2 (SD = 8.7) years.").bad], [[], ["44.2 岁"]]);
  eq("the % of an interval is not the unit of the number before it", numbersIn("比值为 1.50，95% 置信区间为 0.8–2.9").map(n => n.text), ["95%"]);
  const long = "5 mA ".repeat(8000) + "5 " + " ".repeat(20000), t0 = Date.now();
  numbersIn(long, { words: true });
  eq("units: a long text takes no time", Date.now() - t0 < 3000, true);
}
// ---- how many ----------------------------------------------------------------------------------------------------
{
  const T = "Each tray held 5 seedlings.\nEach group consisted of 5 samples cut from one sheet.\nAll measurements were done in triplicate.\nA total of 48 patients took part (n = 48).", G = "Each group consisted of 5 samples cut from one sheet.";
  eq("counts: another number than the quoted sentence has is seen", ["每组 7 个样品。", "每组有七个样品。", "每组有 64 个样品。", "每组 7 个。", "Each group had 7 samples."].map(s => look(s + q(G), T).bad), [["7 个"], ["七个"], ["64 个"], ["7 个"], ["7 samples"]]);
  eq("counts: the right one passes, in digits, in words, put together, or of another thing", ["每组 5 个样品。", "每组有五个样品。", "两组共 10 个样品。", "共 3 组，每组 5 个样品。", "用三种材料各做 5 个样品。", "第 3 组有 5 个样品。"].map(s => look(s + q(G), T).bad), [[], [], [], [], [], []]);
  eq("counts: triplicate is three times; 48 人 for (n = 48)", [look("每项测了 3 次。" + q("All measurements were done in triplicate."), T).bad, look("每项测了 5 次。" + q("All measurements were done in triplicate."), T).bad, look("共 48 人参加。" + q("A total of 48 patients took part (n = 48)."), T).bad, look("共 84 人参加。" + q("A total of 48 patients took part (n = 48)."), T).bad], [[], ["5 次"], [], ["84 人"]]);
  eq("counts: 148 次/分 is a rate, 两个方面 and 第 2 个 count nothing", [countsIn("平均 148 次/分"), countsIn("有两个方面"), countsIn("第 2 个样品")], [[], [], []]);
  eq("counts: nothing quoted, nothing said", wrongCounts("每组 7 个样品", [], () => false), []);
}
// ---- numbers of a table out of a PDF ------------------------------------------------------------------------------
const TABLE = `The beams were dried for 24 h.
Table 2. Strength and stiffness of the beams.
Property Oak Pine Birch
Bending strength [MPa] 91.5 ± 2.1 74.2 ± 1.8 88.7 ± 3.0
Stiffness [GPa] 11.62 9.84 12.35
Table 3. Loads used.
Wood
Strength
(MPa)
Load
(N)
Moisture
(%)
Oak 91.5 1250 8.4
Pine 74.2 1100 9.1
The span was 12 mm wide in all tests.`;
{
  eq("rows: each number has the unit of its own head", rowNumbers(TABLE).filter(n => !n.maybe).map(n => `${n.text} ${n.unit}`), ["91.5 MPa", "2.1 MPa", "74.2 MPa", "1.8 MPa", "88.7 MPa", "3.0 MPa", "11.62 GPa", "9.84 GPa", "12.35 GPa", "91.5 MPa", "1250 N", "8.4 %", "74.2 MPa", "1100 N", "9.1 %"]);
  const row = q("Oak 91.5 1250 8.4"), strong = q("Bending strength [MPa] 91.5 ± 2.1 74.2 ± 1.8 88.7 ± 3.0");
  eq("rows: right numbers of a quoted row are found", [look(`橡木的强度为 91.5 MPa，载荷为 1250 N，含水率 8.4%。${row}`, TABLE).bad, look(`橡木的抗弯强度为 91.5 ± 2.1 MPa。${strong}`, TABLE).bad], [[], []]);
  eq("rows: a wrong number, and a right one with the unit of another column, are not", [look(`橡木的强度为 95.1 MPa。${row}`, TABLE).bad, look(`橡木的载荷为 1250 MPa。${row}`, TABLE).bad], [["95.1 MPa"], ["1250 MPa"]]);
  eq("rows: words are no row", rowNumbers("Values (mm) are given.\nIn 2015 and 2016 we measured 12 beams of oak wood."), []);
}
// ---- sums --------------------------------------------------------------------------------------------------------
{
  const T = TABLE + "\nTen beams of oak, 10 of pine and 10 of birch were cut, and 2 more were kept for 10 days at 2 m height and 5 N.\nEach was 3 mm thick.";
  eq("sums: bare numbers do not get units of something else in the paper", [look("一共 32 根。<calc>10+10+10+2 = 32</calc>", T), look("2 种 × 2 组 × 5 根 × 3 批 = 60 根。<calc>2*2*5*3 = 60</calc>", T)].map(x => [x.bad, x.r.wrong, x.sums]), [[[], [], ["10 + 10 + 10 + 2 = 32"]], [[], [], ["2 × 2 × 5 × 3 = 60"]]]);
  eq("sums: they have the units of their sentence", [look(`橡木比松木高 17.3 MPa。<calc>91.5-74.2 = 17.3</calc>`, TABLE), look(`载荷约为 91.5 MPa × 12 mm² = 1098 N。<calc>91.5*12 = 1098</calc>`, TABLE + "\nThe area was 12 mm2.")].map(x => [x.r.wrong, x.sums]), [[[], ["91.5 MPa − 74.2 MPa = 17.3 MPa"]], [[], ["91.5 MPa × 12 mm^2 = 1098 N"]]]);
  eq("sums: a wrong one still does not hold", [look("一共 34 根。<calc>10+10+10+2 = 34</calc>", T).r.wrong.length, look(`橡木比松木高 18.3 MPa。<calc>91.5-74.2 = 18.3</calc>`, TABLE).bad], [1, ["18.3 MPa"]]);
}
// ---- whose conclusion, whose sentence ----------------------------------------------------------------------------
{
  const T = "The frame weighed 2.4 g.\nThe drop in stiffness was not significant (640 MPa vs. 655 MPa).\nThe sample was heated in air.";
  const g = look("文中没有给出整件的重量，因此 2.4 g 不能当作差值。<guess/>", T), both = look(`作者没有称整件，所以差多少不知道。${q("The frame weighed 2.4 g.")}<guess/>`, T);
  eq("AI's own conclusion has no source, whatever number stands in it", [g.ticks, g.guess.length, g.bad, g.r.cited.length], [[], 1, [], 0]);
  eq("…with a sentence it quoted for it that one is named, and it is still called its own", [both.ticks, both.guess.length, partsOf({ answer: both.answer, marks: both.r.marks }, pickItems(both.answer)).map(p => [p.kind, p.ids])], [[], 1, [["guess", [1]]]]);
  const place = `刚度从 655 MPa 变为 640 MPa，变化不显著。（[[a.pdf#page=5|某文 2020，第 5 页]]）${q("The drop in stiffness was not significant (640 MPa vs. 655 MPa).")} 样品在空气中加热。${q("The sample was heated in air.")}`;
  eq("a tag behind the place in brackets belongs to the sentence before it", piecesWithTags(readTags(place).text, readTags(place).tags).map(p => p.tags.map(t => t.text.slice(0, 10))), [["The drop i"], ["The sample"]]);
}
// ---- quoted sentences that are there -----------------------------------------------------------------------------
{
  const n = readyNote("It is still not clearly understood pres-\nently [3]. The data of cell 1 and 2 are from ref. 18.\n0 20 40 60");
  eq("a word broken over two lines, copied as it stands; a line of numbers after the full stop", [quoteInNote(n, "It is still not clearly understood pres-\nently [3].").at.length, quoteInNote(n, "The data of cell 1 and 2 are from ref. 18.").at.length, quoteInNote(n, "The data of cell 1 and 2 are from ref. 1").at.length], [1, 1, 0]);
  eq("words in translation between quotation marks are not called a false quotation", [look(`商家说它“更甜、更顺滑，口感也更饱满”。${q("The vendor calls it sweeter and smoother.")}`, "The vendor calls it sweeter and smoother.").bad, look(`它说“sweeter and rather more smooth than others”。${q("The vendor calls it sweeter and smoother.")}`, "The vendor calls it sweeter and smoother.").bad.length], [[], 1]);
}
// ---- nothing missing ---------------------------------------------------------------------------------------------
{
  const S = q("Each cycle had 8 h of light at 0.4 W/m².");
  eq("no empty brackets", [readTags(`共 127 名（${S}）。`).text, readTags(`见表（见 ${S}）。`).text, readTags(`12 kg (${S}).`).text], ["共 127 名。", "见表。", "12 kg."]);
  eq("words that were only in the tag are put there", [readTags(`灯的辐照度为 ${S} 地面的更低。`).text, readTags(`原文称${S} 但表里写的是 12。`).text], ["灯的辐照度为「Each cycle had 8 h of light at 0.4 W/m²」。地面的更低。", "原文称「Each cycle had 8 h of light at 0.4 W/m²」。但表里写的是 12。"]);
  eq("…and so is what a sum comes to", [readTags("比值为 <calc>0.43/0.25 = 1.72</calc>，说明更强。").text, readTags("比值为 1.72<calc>0.43/0.25 = 1.72</calc>，说明更强。").text], ["比值为 1.72，说明更强。", "比值为 1.72，说明更强。"]);
  eq("…but not beside the same number rounded; a small count is no rounded one", [readTags("高出 1.3 个标准差<calc>(24.1 - 22.1)/1.5 = 1.33</calc>。").text, readTags("1 号杯的比值为 <calc>4/3 = 1.33</calc>。").text], ["高出 1.3 个标准差。", "1 号杯的比值为 1.33。"]);
  // exam 12-28, shown as 「在 到 mAh/g 之间」: told by the numbers of that part of the sentence, not by the words before the tag
  eq("…two sums in the place of two numbers", readTags("按 ±20 mAh/g 的误差，第 200 圈容量在 <calc>110-20 = 90</calc> 到 <calc>110+20 = 130</calc> mAh/g 之间，不确定性很大。").text, "按 ±20 mAh/g 的误差，第 200 圈容量在 90 到 130 mAh/g 之间，不确定性很大。");
  eq("…in English, and with its unit", [readTags("That makes <calc>15 g * 2 = 30 g</calc> for two cups.").text, readTags("一共 <calc>3*5 = 15</calc> 次。").text], ["That makes 30 g for two cups.", "一共 15 次。"]);
  eq("…a sum after its number, after the sentence, or after a rounder number adds nothing", ["两倍是 30 g。<calc>15 g * 2 = 30 g</calc>", "两倍是 30 g<calc>15 g * 2 = 30 g</calc>，够两杯。", "平均约 20%<calc>(19.8+20.1+20.4)/3 = 20.1%</calc>，比法压高。", "约为 20 g<calc>60.3/3 = 20.1 g</calc>。", "高出不少，<calc>92-88 = 4 ℃</calc>但原因不明。", "一共三十克<calc>15 g * 2 = 30 g</calc>。"].map(r => readTags(r).text), ["两倍是 30 g。", "两倍是 30 g，够两杯。", "平均约 20%，比法压高。", "约为 20 g。", "高出不少，但原因不明。", "一共三十克。"]);
  eq("nothing is put where nothing is missing", [readTags(`灯的辐照度为 0.4 W/m²。${S}`).text, readTags(`灯的辐照度为 ${S} 0.4 W/m²。`).text, readTags(`作者认为 ${S} 光照是主因。`).text], ["灯的辐照度为 0.4 W/m²。", "灯的辐照度为 0.4 W/m²。", "作者认为 光照是主因。"]);
}
eq("the same amount in a power of another sign", [sameNumber(numbersIn("3 mg mL⁻¹")[0], numbersIn("3 mg/mL")[0]), turnedInto(numbersIn("3 g/L")[0], numbersIn("3 mg mL-1")[0])], [true, true]);

// ---- orange for nothing (12-29: 41 marks on 24 right answers of a real trial; neutral sentences of the same kinds) -------
{
  const T = ["表 2：研磨度 18 μm、24 μm、30 μm 时的萃取率", "Extraction (%) 19.8 20.6 21.4", "The larger the grind, the longer it takes. While the paper filter is thin, the cloth filter has a signifi-", "cantly larger flow at 2.4 mL/s.", "The kettle holds 6 g/cm 2 at most.", "Blend A makes 39 cups, whereas blend B makes only 24 cups.", "The new valve can sometimes give 5–10 as much flow.", "Volume B is only 67% of volume A."].join("\n"), far = `${T}\n${"Nothing of note here. ".repeat(60)}\nThe room was at 31 ℃.`;
  const bad = (s: string) => look(s, far).bad;
  eq("near the quoted sentence: no mark; far from it: marked", [bad(`研磨度 24 μm 时是 20.6%。${q("Extraction (%) 19.8 20.6 21.4")}`), bad(`当时室温 31 ℃。${q("The larger the grind, the longer it takes.")}`)], [[], ["31 ℃"]]);
  eq("in place of the one the quoted sentence has: marked, also close by", bad(`布滤网的流量是 67%。${q("Volume B is only 67% of volume A.")}B 只有 A 的 50%。${q("Volume B is only 67% of volume A.")}`), ["50%"]);
  eq("copied line by line, a word broken at its end; begun with a capital", [bad(`布滤网流量大得多。${q("the cloth filter has a signifi-")}${q("cantly larger flow at 2.4 mL/s.")}`), bad(`布滤网更快。${q("The cloth filter has a significantly larger flow")}`), bad(`更快。${q("cantly larger flow at 2.5 mL/s.")}`).length > 0], [[], [], true]);
  eq("never from the middle of a word elsewhere", bad(`更快。${q("arger the grind, the longer it takes.")}`).length, 1);
  eq("a power out of a PDF, behind a space", bad(`最多 6 g/cm²。${q("The kettle holds 6 g/cm 2 at most.")}`), []);
  eq("one divided by the other, rounded as it is written", [bad(`B 约为 A 的 0.62 倍。${q("Blend A makes 39 cups, whereas blend B makes only 24 cups.")}<calc>24/39 = 0.615</calc>`), bad(`B 是 A 的 0.72 倍。${q("Blend A makes 39 cups, whereas blend B makes only 24 cups.")}<calc>24/39 = 0.615</calc>`)], [[], ["0.72 倍"]]);
  eq("5–10 as much is 5–10 倍", bad(`流量有时是 5–10 倍。${q("The new valve can sometimes give 5–10 as much flow.")}`), []);
  eq("67% is 0.67, where AI quotes it", [bad(`B 的体积是 0.67。${q("Volume B is only 67% of volume A.")}`), bad(`B 的体积是 0.76。${q("Volume B is only 67% of volume A.")}`)], [[], ["0.76"]]);
}
