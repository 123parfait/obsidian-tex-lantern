// 「给这句话加上出处」 (0.5.5, user 12-29): AI judges, the plugin only finds its sentences and puts links after your text. Above
// all: whatever AI writes, not one character of yours is changed.
import { eq } from "./harness";
import { SOURCE_RULE, asksStand, readStands, sourcePrompt } from "../src/context/source-ask";
import { buildNew } from "../src/context/request";
import type { Sent } from "../src/context/sent";
import { readStand } from "../src/core/stand";
import { readRound, roundOut } from "../src/discuss/round-format";
import { saysNoSource, whyNoSource } from "../src/papers/cite";
import { outsideLink, sourceLink } from "../src/papers/link";
import { standsOf } from "../src/papers/stand";
import { standWords } from "../src/papers/stand-words";

const P4 = "[[x.pdf#page=4|Smith 2022，第 4 页]]", P9 = "[[x.pdf#page=9|Smith 2022，第 9 页]]", C2 = sourceLink("y.pdf", 2, "Lee 2020，第 2 页", "3,0,5,9");
const LID = "With a lid the water cooled by up to 9 °C in ten min-\nutes.", OPEN = "Cups without a lid cooled by 22 °C.", NO = "The lid made no difference for cold drinks.";
const sent: Sent[] = [
  { kind: "note", here: true, path: "记录.md", name: "记录", text: "加盖以后降温慢。我自己量过一次，杯子放在窗边，降得不多。" },
  { kind: "note", path: "x.pdf", name: "Smith 2022 原文", text: `${P4}\nIntroduction. ${LID} ${OPEN}\n[…]\n\n${P9}\n${NO}` },
  { kind: "note", path: "资料/Lee.md", name: "Lee 2020 Cups", text: `论文: Cups\n核心结论: 双层杯子保温更好\n${C2} “A double wall kept the water warm for 30 min.”` },
  { kind: "note", path: "杂记/杯子.md", name: "杯子", text: "- 纸杯在十分钟里烫手，要加一个杯套。\n- 杯套的数据见 https://example.org/cups 那一页的第三张表。" },
];
const how = { card: (l: string) => (l === "x.pdf" ? "Smith 2022 Lids" : ""), note: (p: string) => p.replace(/^.*\//, "").replace(/\.md$/, ""), spot: () => Promise.resolve("1,0,1,9") };
type Found = { quote: string; side?: string; link?: string };
const reply = (...l: { text: string; is: string; differs?: string; found: Found[] }[]) => "Here it is:\n" + JSON.stringify({ statements: l });
const go = (own: string, raw: string) => standsOf(readStands(raw)!, own, sent, how);
const IN4 = "[[Smith 2022 Lids|Smith 2022]]，[[x.pdf#page=4&selection=1,0,1,9|第 4 页]]", S = "加盖以后降温慢得多。";

// ---- what goes in
{
  const a = await go(S, reply({ text: "加盖以后降温慢得多", is: "supports", found: [{ quote: LID.replace("min-\nutes", "minutes"), side: "for" }, { quote: OPEN, side: "for" }] }));
  eq("supported: two sentences of one page, one link that lights up its sentence, before the full stop", [a.text, a.stands[0].is, a.stands[0].quotes.map(q => q.at)], [`加盖以后降温慢得多（${IN4}）。`, "supports", ["Smith 2022，第 4 页", "Smith 2022，第 4 页"]]);
  eq("…each to look at before Tab, as it is read", [a.stands[0].quotes[0].text, a.stands[0].quotes[0].link], ["With a lid the water cooled by up to 9 °C in ten minutes.", "x.pdf#page=4&selection=1,0,1,9"]);
  const c = await go("双层杯子能保温半小时。", reply({ text: "双层杯子能保温半小时", is: "supports", found: [{ quote: "A double wall kept the water warm for 30 min.", side: "for" }] }));
  eq("a sentence of a card: its own link", c.text, `双层杯子能保温半小时（${C2}）。`);
  const n = await go("纸杯十分钟里会烫手。", reply({ text: "", is: "supports", found: [{ quote: "纸杯在十分钟里烫手，要加一个杯套。", side: "for" }] }));
  eq("another note of yours: a link to it", n.text, "纸杯十分钟里会烫手（[[杯子]]）。");
  const w = await go("杯套有数据。", reply({ text: "杯套有数据", is: "supports", found: [{ quote: "杯套的数据见 https://example.org/cups 那一页的第三张表。", side: "for", link: "https://example.org/cups" }] }));
  eq("…or the address it gives, never one of AI's own", [w.text, (await go("杯套有数据。", reply({ text: "杯套有数据", is: "supports", found: [{ quote: "杯套的数据见 https://example.org/cups 那一页的第三张表。", link: "https://made.up/x" }] }))).text], ["杯套有数据（https://example.org/cups）。", "杯套有数据（[[杯子]]）。"]);
}
// ---- what does not
{
  const no = async (own: string, is: string, quote: string, side = "for") => { const x = await go(own, reply({ text: own, is, differs: "原文说冷饮没有差别", found: [{ quote, side }] })); return [x.text, x.stands[0].is, x.stands[0].quotes.length]; };
  eq("the opposite: nothing goes in, its sentence is shown", await no("加盖对冷饮也有用。", "opposite", NO, "against"), ["", "opposite", 1]);
  eq("a sentence that stands nowhere, one letter changed, AI's own line of a card, the note being written", [await no(S, "supports", "The lid keeps every drink warm all day."), await no(S, "supports", LID.replace("cooled", "warmed")), await no(S, "supports", "双层杯子保温更好"), await no(S, "supports", "我自己量过一次，杯子放在窗边，降得不多。")], Array(4).fill(["", "none", 0]));
  eq("…also when AI says it is the opposite: not on its word alone", await no(S, "opposite", "A lid cools the water faster than no lid at all."), ["", "none", 0]);
  const p = await go(S, reply({ text: "加盖以后降温慢得多", is: "partly", differs: "原文说的是热水，冷饮没有差别", found: [{ quote: LID, side: "for" }, { quote: NO, side: "against" }] }));
  eq("only partly: the source may go in, with that said beside it, the one against it never does, and both are shown", [p.text, p.stands[0].quotes.map(q => !!q.against)], [`加盖以后降温慢得多（${IN4}，只支持一半）。`, [false, true]]);
  eq("…in English", (await go("A lid keeps drinks warm.", reply({ text: "A lid keeps drinks warm", is: "partly", found: [{ quote: LID }] }))).text, `A lid keeps drinks warm (${IN4}, supports only a part).`);
  eq("…and what differs comes first", standWords(p.stands), { warn: ["原文只支持一半：原文说的是热水，冷饮没有差别"], says: [] });
}
// ---- a number of yours that the document does not give
{
  const one = async (own: string, quote = LID, is = "supports") => { const x = await go(own, reply({ text: own, is, found: [{ quote, side: "for" }] })); return [!!x.text, x.stands[0].is, x.stands[0].lost ?? []]; };
  eq("not there: no source, whatever AI judged", [await one("加盖以后只降了 12 ℃。"), await one("加盖以后只降了 12 ℃。", LID, "partly")], [[false, "partly", ["12 ℃"]], [false, "partly", ["12 ℃"]]]);
  eq("there, in another unit or in words: it goes in", [await one("加盖的杯子 10 min 里降 9 ℃。"), await one("加盖的杯子 600 s 里降 9 ℃。")], Array(2).fill([true, "supports", []]));
  eq("in the sentence right beside it: as well; pages on: not", [await one("加盖降 9 ℃，不加盖降 22 ℃。"), await one("加盖降 9 ℃，双层杯子 30 min。")], [[true, "supports", []], [false, "partly", ["30 min"]]]);
  eq("the year of the paper and the marks of a reference are no such numbers", [await one("Smith（2022）说加盖降温慢 [3, 4]。"), await one("加盖降温慢（[[z.pdf#page=71|Wu，第 71 页]]）。")], Array(2).fill([true, "supports", []]));
  const x = await go("加盖以后只降了 12 ℃。", reply({ text: "加盖以后只降了 12 ℃", is: "supports", found: [{ quote: LID }] }));
  eq("it is said which one, with the sentences", [standWords(x.stands).warn, whyNoSource(x.stands, []).split("\n")[0], whyNoSource(x.stands, []).includes("up to 9 °C"), saysNoSource(whyNoSource(x.stands, []))], [["在有关的原文里没找到 12 ℃，没有加出处"], "原文里没找到这句话里的数，笔记没有改。没找到的是 12 ℃。下面是说到这件事的原句：", true, true]);
  eq("kept with its round", readStand(JSON.parse(JSON.stringify(x.stands[0])))?.lost, ["12 ℃"]);
}
// ---- your text
{
  const own = "加盖以后降温慢得多。冷饮没有差别；双层杯子更好！\n\n- 纸杯会 **烫手**", raw = reply(
    { text: "加盖以后，降温慢得多", is: "supports", found: [{ quote: LID }] }, { text: "冷饮没有差别", is: "supports", found: [{ quote: NO }] },
    { text: "双层杯子更好", is: "opposite", found: [{ quote: "A double wall kept the water warm for 30 min.", side: "against" }] }, { text: "纸杯会烫手", is: "supports", found: [{ quote: "纸杯在十分钟里烫手，要加一个杯套。" }] });
  const x = await go(own, raw), IN9 = "[[Smith 2022 Lids|Smith 2022]]，[[x.pdf#page=9&selection=1,0,1,9|第 9 页]]";
  eq("several statements: each at its own end", x.text, `加盖以后降温慢得多（${IN4}）。冷饮没有差别（${IN9}）；双层杯子更好！\n\n- 纸杯会 **烫手**（[[杯子]]）`);
  eq("…each said for itself", standWords(x.stands), { warn: ["「双层杯子更好」原文说的相反，没有加出处"], says: ["「加盖以后，降温慢得多」原文支持这句话", "「冷饮没有差别」原文支持这句话", "「纸杯会烫手」原文支持这句话"] });
  eq("a statement that is not in your text, among several: no place is guessed", (await go(own, reply({ text: "别的话", is: "supports", found: [{ quote: LID }] }, { text: "x", is: "none", found: [] }))).text, "");
  const ends: [string, string][] = [["It cools slower.", `It cools slower ([[Smith 2022 Lids|Smith 2022]]，[[x.pdf#page=4&selection=1,0,1,9|第 4 页]]).`], ["降了 $\\Delta T = 9$。", `降了 $\\Delta T = 9$（${IN4}）。`], ["降了 9 ℃，", `降了 9 ℃（${IN4}），`], ["他说「慢」（[[z.pdf#page=1|Wu，第 1 页]]）。", `他说「慢」（[[z.pdf#page=1|Wu，第 1 页]]）（${IN4}）。`], ["| 盖 | 慢 |", `| 盖 | 慢（${IN4.replace(/\|/g, "\\|")}） |`]];
  for (const [t, want] of ends) eq(`where it goes: ${t}`, (await go(t, reply({ text: t, is: "supports", found: [{ quote: LID }] }))).text, want);
  // Whatever AI sends back, taking the links out again gives your text, character for character
  const wild = ["加盖以后降温快得多。", "<new>改好的句子</new>", "", "降温 慢", "加盖", "9", "$x^2$", "慢得多。冷饮", "İ加盖", "**烫手**"], texts = [own, S, "  \n加盖以后\t降温慢得多  。\n", "```\ncode 加盖\n```\n加盖以后降温慢得多", "İstanbul 加盖 👍 慢得多。", "", "$$\nx=1\n$$"];
  let changed = 0;
  for (const t of texts) for (const a of wild) for (const b of wild) {
    const got = (await go(t, reply({ text: a, is: "supports", found: [{ quote: LID }] }, { text: b, is: "partly", found: [{ quote: NO }] }))).text;
    if (got && [IN4, IN9].reduce((x, l) => x.split(`（${l}）`).join("").split(`（${l}，只支持一半）`).join("").split(` (${l}, supports only a part)`).join("").split(` (${l})`).join(""), got) !== t) changed++;
  }
  eq("nothing AI writes changes your text", changed, 0);
}
// ---- the reply, the prompt, what is kept
{
  eq("no JSON, another JSON, a judgement that is none", [readStands("sorry"), readStands("{\"a\":1}"), readStands(reply({ text: "a", is: "maybe", found: [] }))], [null, null, []]);
  eq("a lone backslash of a formula", readStands("{\"statements\":[{\"text\":\"$\\alpha$ 大\",\"is\":\"none\",\"found\":[]}]}")?.[0].text, "$\\alpha$ 大");
  const doc = { length: 9, sliceString: (a: number, b = 9) => "甲。乙很大。丙。丁".slice(a, b) }, ask = { request: "加上出处", deep: false, math: false, at: 2, to: 6, selected: "乙很大。", where: "text" as const, rules: ["x"], style: "" };
  const p = buildNew(doc, { ...ask, source: true }).prompt;
  eq("asked to judge, never to write it again", [asksStand(p), p.includes("<new>"), p.includes("乙很大。"), p.endsWith("Request: 加上出处")], [true, false, true, true]);
  eq("any other request: as before", asksStand(buildNew(doc, ask).prompt), false);
  eq("the judgement comes after the sentences", SOURCE_RULE.indexOf("\"found\"") < SOURCE_RULE.lastIndexOf("\"is\""), true);
  eq("a deep one has the note around", sourcePrompt({ request: "r", text: "t", before: "BB" }).includes("BB⟨SELECTED TEXT⟩"), true);
  const s = { is: "partly" as const, of: "a", why: "b", quotes: [{ at: "c", text: "d", link: "e", against: true as const }] };
  eq("kept with its round", readRound(JSON.parse(JSON.stringify(roundOut({ request: "", answer: "x", taken: false, stands: [s] }))))?.stands, [s]);
  eq("a broken one is none", [readStand(null), readStand({ is: "x" }), readStand({ is: "none", quotes: [1, {}] })], [undefined, undefined, { is: "none", of: "", why: "", quotes: [] }]);
  eq("a document outside the vault", (await standsOf(readStands(reply({ text: "a", is: "supports", found: [{ quote: LID }] }))!, "甲。", [{ kind: "note", path: outsideLink("0123456789abcdef0123", "a.pdf"), name: "a", text: `${sourceLink(outsideLink("0123456789abcdef0123", "a.pdf"), 3, "Smith, p. 3")}\n${LID}` }], { card: () => "", note: () => "" })).text.startsWith("甲（[Smith, p. 3](obsidian://"), true);
}
