// 0.5.5, what the user's own test of 12-27 asked for: a source goes to its very sentence and lights it, none is said in
// words and never put into the note, sources stand the same way everywhere, limits are the authors' own, letters with
// accents are read right, and the page number a journal printed is told only where the pages say it.
import { eq } from "./harness";
import { checkReply } from "../src/papers/check";
import { cardData, quotePage } from "../src/papers/card";
import { cardLinks, nearCards, realLinks, saysNoSource, surelyNear, tidyMarks, wantsSource, whyNoSource } from "../src/papers/cite";
import { foundLink, outsideLink, readLink, readOutside, SOURCE_LINKS, sourceLink, targetOf } from "../src/papers/link";
import { type TextPiece, pageText } from "../src/papers/pdf-text";
import { printedShift } from "../src/papers/printed";
import { proofOf } from "../src/papers/proof";
import { boxesAt, spotOf } from "../src/papers/spot";
import { cardsShort } from "../src/context/find-parts";

const at = (str: string, x: number, y: number, h = 10, width = str.length * h * 0.5): TextPiece => ({ str, transform: [h, 0, 0, h, x, y], width });

// ---- where a sentence stands
{
  const page = [at("With a lid the water cooled by 9 °C in 10 min, with-", 0, 100), { str: "", hasEOL: true }, at("out one by 22 °C. The room was at 21 °C.", 0, 88), at("Caf´e e", 0, 40), at("The ﬁrst result was coﬀee at 90 °C.", 0, 20)];
  const words = (s: string) => { const [a, b, c, d] = s.split(",").map(Number); return page.slice(a, c + 1).map((p, i, l) => (p.str ?? "").slice(i ? 0 : b, i === l.length - 1 ? d : undefined)).join("|"); };
  eq("over a line, a hyphen and an empty piece, its full stop too", words(spotOf(page, "With a lid the water cooled by 9 °C in 10 min, without one by 22 °C.")), "With a lid the water cooled by 9 °C in 10 min, with-||out one by 22 °C.");
  eq("from the middle of a piece", words(spotOf(page, "The room was at 21 °C.")), "The room was at 21 °C.");
  eq("ﬁ and ff in one letter", words(spotOf(page, "The first result was coffee at 90 °C.")), "The ﬁrst result was coﬀee at 90 °C.");
  eq("one other digit, or too short: no place", [spotOf(page, "The room was at 23 °C."), spotOf(page, "21 °C")], ["", ""]);
  const twice = [at("The room was warm. The room was warm.", 0, 100)], long = "Each run was repeated five times with a thermocouple in the middle of the cup.";
  eq("a few words twice on the page: no place", spotOf(twice, "The room was warm."), "");
  eq("a whole sentence twice: the words are the same, the first", spotOf([at(long, 0, 100), at(long, 9, 104)], long), `0,0,0,${long.length}`);
  eq("it goes on on the next page: the part on this one", words(spotOf(page, "The first result was coffee at 90 °C. The next page says so.", [at("The next page says so.", 0, 100)])), "The ﬁrst result was coﬀee at 90 °C.");
  eq("…and does not go on there: no place", spotOf(page, "The first result was coffee at 90 °C. Another page says so.", [at("The next page says so.", 0, 100)]), "");
  const box = boxesAt([at("0123456789", 100, 100)], "0,5,0,10", { width: 200, height: 200, transform: [1, 0, 0, -1, 0, 200] })[0];
  eq("its box: the second half of the line", [box.x, box.w, box.y < 0.5 && box.y + box.h > 0.5].map(x => (typeof x === "number" ? Number(x.toFixed(3)) : x)), [0.625, 0.125, true]);
  eq("a place that is not on the page has none", boxesAt([at("a", 0, 0)], "0,0,7,3", { width: 1, height: 1, transform: [1, 0, 0, 1, 0, 0] }), []);
}
// ---- links with a place
{
  const OUT = outsideLink("0123456789abcdef0123", "a b.pdf"), IN = sourceLink("x.pdf", 7, "Smith 2021，第 7 页", "4,0,5,13"), OUTSIDE = sourceLink(OUT, 7, "Smith 2021", "4,0,5,13");
  eq("Obsidian's own form for one of the vault", IN, "[[x.pdf#page=7&selection=4,0,5,13|Smith 2021，第 7 页]]");
  eq("read back, and what a click opens", [readLink(IN), targetOf(readLink(IN)!), targetOf(readLink(OUTSIDE)!), readOutside(targetOf(readLink(OUTSIDE)!))?.spot], [{ link: "x.pdf", page: 7, spot: "4,0,5,13", words: "Smith 2021，第 7 页" }, "x.pdf#page=7&selection=4,0,5,13", `${OUT}&page=7&at=4,0,5,13`, "4,0,5,13"]);
  eq("links from before go to the page", [readLink("[[x.pdf#page=7|a]]")?.spot, targetOf(readLink(`[a](${OUT}&page=7)`)!)], ["", `${OUT}&page=7`]);
  eq("a made-up place is none", readOutside(`${OUT}&page=7&at=1,2,x`)?.spot, "");
  const other = sourceLink("x.pdf", 7, "Smith 2021，第 7 页", "9,0,9,40"), given = `${IN} “a”\n${other} “b”`;
  eq("AI kept the link", realLinks(`甲（${IN}）`, given), `甲（${IN}）`);
  eq("AI mixed the place up: the page only, never another sentence", realLinks("甲（[[x.pdf#page=7&selection=1,1,1,1|Smith 2021，第 7 页]]）", given), "甲（[[x.pdf#page=7|Smith 2021，第 7 页]]）");
  eq("every link of a text is found", [...`${IN} ${OUTSIDE}`.matchAll(SOURCE_LINKS())].map(m => foundLink(m).page), [7, 7]);
  const p = proofOf("加盖降温慢。", `加盖降温慢（${IN}）。`, [`${IN} “With a lid it cooled by 9 °C.”\n${other} “The cups were white.”`]);
  eq("加出处: only the sentence of this very link", p?.quotes.map(q => q.text), ["With a lid it cooled by 9 °C."]);
  const old = "[[x.pdf#page=7|第 7 页]]", p2 = proofOf("加盖降温慢。", `加盖降温慢（${old}）。`, [`${old} “With a lid it cooled by 9 °C.”\n${old} “The cups were white.”`], ["With a lid it cooled by 9 °C."]);
  eq("…a card from before: of the page's sentences the one AI named", p2?.quotes.map(q => q.text), ["With a lid it cooled by 9 °C."]);
}
// ---- a source is asked for
{
  eq("asked for one", ["给这句话加上出处", "帮我找个来源", "add a source"].map(wantsSource), [true, true, true]);
  eq("not: taking one away, its form", ["把出处去掉", "引用格式统一一下", "把这句话说短一点"].map(wantsSource), [false, false, false]);
  const none = whyNoSource([], ["Smith 2021 Lids"]);
  eq("none found: said, with what was looked in", [saysNoSource(none), none.includes("《Smith 2021 Lids》"), none.includes("笔记没有改")], [true, true, true]);
  eq("nothing went along: that is why", whyNoSource([], []).includes("没有带上资料"), true);
  eq("AI's marks for a missing one: one form, no link", [tidyMarks("常模 [来源?]，二是", ""), tidyMarks("甲[出处待补]。", ""), tidyMarks("a [citation needed].", "")], ["常模〔出处待查〕，二是", "甲〔出处待查〕。", "a〔出处待查〕."]);
  eq("your own words, a link, a footnote stay", [tidyMarks("甲[来源?]。", "甲[来源?]。"), tidyMarks("[来源](https://a.b)", ""), tidyMarks("见（来源）", "")], ["甲[来源?]。", "[来源](https://a.b)", "见（来源）"]);
}
// ---- which cards go along
{
  const cards = Array.from({ length: 9 }, (_, i) => ({ text: `杯盖 保温 实验 ${i}` }));
  eq("one word in common is not enough", [surelyNear("给这句话加上出处 喝咖啡可以减少测量误差", "测量杯子的温度"), surelyNear("哪篇论文说双层杯子保温", "双层杯子保温更好")], [false, true]);
  eq("加盖 is a word of the question, 加上 is not", nearCards("哪篇论文说加盖以后降得少", [{ text: "加盖以后只降 9 ℃" }]).length, 1);
  eq("six at most", nearCards("哪些论文说杯盖保温", cards).length, 6);
  eq("more fit than go: said; all of them go: not", [cardsShort([1, 2, 3].map(n => ({ path: `${n}`, fits: 9 }))), cardsShort([1, 2, 3].map(n => ({ path: `${n}`, fits: 3 }))), cardsShort([{ path: "a" }])], [3, 0, 0]);
}
// ---- a limitation: AI says which sentence is one, the plugin that the sentence stands there (user 12-29)
{
  const none = { method: [], question: [], about: [], data: [], finding: [], flow: [], keywords: [], topic: "", title: "", author: "", year: "", venue: "" };
  const text = "The colour of the cups plays no part here. Lids of other makers are left for later work.", say = (q: string) => checkReply({ ...none, limits: [{ say: "只测了一家的杯盖", quotes: [{ page: 1, text: q }] }] }, { pages: [{ n: 1, text }], whole: true }).limits.say;
  eq("whatever words it is said in; a sentence that is not there is none", [say("Lids of other makers are left for later work."), say("Only one lid was tested in this study.")], ["只测了一家的杯盖", ""]);
}
// ---- names and accents
eq("an accent kept apart from its letter", [pageText([at("´", 0, 100, 10, 3), at("Swierk", 0, 100)]), pageText([at("Jasi", 0, 100), at("´", 21, 100, 10, 3), at("nska", 21, 100)])], ["Świerk", "Jasińska"]);
{
  const text = "We measured the effect of COVID-19 rules on cafés in the second year of the trial.", none = { method: [], limits: [], about: [], data: [], finding: [], flow: [], keywords: [], topic: "", title: "", author: "", year: "", venue: "" };
  const say = (s: string) => checkReply({ ...none, question: [{ say: s, quotes: [{ page: 1, text }] }] }, { pages: [{ n: 1, text: `Cafés\n${text}` }], whole: true }).question.say;
  eq("a name with a number, 「第二年」: no numbers to hold against it", [say("试行第二年，COVID-19 的规定对咖啡馆有什么影响"), say("COVID-19 的规定在 3 年里的影响")], ["试行第二年，COVID-19 的规定对咖啡馆有什么影响", "COVID-19 的规定在 3 年〔待查〕里的影响"]);
}
// ---- the page numbers of a journal
{
  const pages = (from: (n: number) => string) => [2, 3, 4, 5, 6].map(n => ({ n, items: [at(from(n), 0, 780), at("Some words of the page", 0, 700), at("More words of 2021", 0, 600), at("The last line", 0, 40)] }));
  eq("a number that goes up with the pages", printedShift(pages(n => `${n + 148} World Journal of Cups`)), 148);
  eq("the same as the file's, a year, none", [printedShift(pages(n => `Page ${n}`)), printedShift(pages(() => "Cups 2021")), printedShift(pages(() => "Cups"))], [0, 0, 0]);
  eq("two pages are too few to be sure", printedShift(pages(n => `${n + 148}`).slice(0, 2)), 0);
  eq("shown with it", [quotePage("zh", { page: 1, print: 149 }), quotePage("zh", { page: 1, pageEnd: 2, print: 149 }), quotePage("en", { page: 1, print: 149 }, true), quotePage("zh", { page: 1 })], ["第 1 页（刊印 149）", "第 1–2 页（刊印 149–150）", "p. 1, printed 149", "第 1 页"]);
  const q = { page: 1, text: "It cooled by 9 °C.", spot: "4,0,4,18", print: 149 }, empty = { say: "", quotes: [] };
  const d = cardData({ path: "a.pdf", link: "a.pdf", doi: "", id: "1", count: 1, read: [1], title: "Cups", author: "J. Smith", year: "2021", venue: "", topic: "", question: empty, finding: { say: "降 9 ℃", quotes: [q] }, method: empty, limits: empty, about: empty, flow: [], keywords: [], data: [{ say: "降 9 ℃", quotes: [q] }] }, "zh");
  eq("on the card", [d["关键数据"], d["原文依据"]], [["[[a.pdf#page=1&selection=4,0,4,18|降 9 ℃（第 1 页，刊印 149）]]"], ["[[a.pdf#page=1&selection=4,0,4,18|核心结论，第 1 页（刊印 149）：“It cooled by 9 °C.”]]"]]);
}
// ---- two links: the name to the card, the page to the document
{
  const IN = "[[x.pdf#page=7&selection=4,0,5,13|Smith 2021，第 7 页]]", OUT = `[Lee 2020, p. 3](${outsideLink("0123456789abcdef0123", "a b.pdf")}&page=3)`, name = (l: string) => (l === "x.pdf" ? "Smith 2021 Lids" : l.startsWith("obsidian") ? "Lee 2020 Cups" : "");
  const two = "[[Smith 2021 Lids|Smith 2021]]，[[x.pdf#page=7&selection=4,0,5,13|第 7 页]]";
  eq("the name to its card, the page to its place", [cardLinks(`慢（${IN}）。`, "慢。", name), cardLinks(`Slow (${OUT}).`, "", name)], [`慢（${two}）。`, `Slow ([[Lee 2020 Cups|Lee 2020]], [p. 3](${outsideLink("0123456789abcdef0123", "a b.pdf")}&page=3)).`]);
  eq("yours stays as you have it, no card = one link, once is enough", [cardLinks(`甲（${IN}）`, `甲（${IN}）`, name), cardLinks("[[y.pdf#page=1|A，第 1 页]]", "", name), cardLinks(`慢（${two}）。`, "", name)], [`甲（${IN}）`, "[[y.pdf#page=1|A，第 1 页]]", `慢（${two}）。`]);
  const page7 = "[[x.pdf#page=7&selection=4,0,5,13|第 7 页]]", card = "[[Smith 2021 Lids|Smith 2021]]";
  eq("the name stands in the sentence: it is the link, only the page follows (12-29)", [cardLinks(`Smith 2021 只说慢（${IN}）。`, "", name), cardLinks(`Smith 2021 只说慢（${IN}）。`, "", () => ""), cardLinks(`Smith 2021 说快。它慢（${IN}）。`, "", name), cardLinks(`Smith 20210 慢（${IN}）。`, "", name)],
    [`${card} 只说慢（${page7}）。`, `Smith 2021 只说慢（${page7}）。`, `Smith 2021 说快。它慢（${two}）。`, `Smith 20210 慢（${two}）。`]);
  eq("a row of a table keeps its form", cardLinks(`| 甲 ${IN} |`, "", name), `| 甲 ${IN} |`);
  eq("…its page with the words of the single one: not said twice", cardLinks(realLinks(`慢（${two}）。`, IN), "", name), `慢（${two}）。`);
  const p = proofOf("加盖 9 °C，不加盖 22 °C，慢得多。", `加盖 9 °C，不加盖 22 °C，慢得多（${two}）。`, [`${IN} “With a lid it cooled by 9 °C, without one by 22 °C.”`]);
  eq("加出处 finds its sentence, the name is no part of yours", [p?.quotes.length, p?.lacks], [1, ""]);
}
{
  const one = "[[x.pdf#page=7&selection=4,0,5,13|第 7 页]]", given = `甲（[[Smith 2021 Lids|Smith 2021]]，${one}）。\n[[x.pdf#page=9|Smith 2021，第 9 页]] “a”`;
  eq("AI took only the page of two links in your note: whose it is comes back", realLinks(`乙（${one}）。`, given), "乙（[[x.pdf#page=7&selection=4,0,5,13|Smith 2021，第 7 页]]）。");
  eq("…both taken: as they are", realLinks(`乙（[[Smith 2021 Lids|Smith 2021]]，${one}）。`, given), `乙（[[Smith 2021 Lids|Smith 2021]]，${one}）。`);
}
