// Read again it only adds (user 12-28: a second reading lost two lines of the card); all of a document goes with a question about it.
import { eq } from "./harness";
import { cardData } from "../src/papers/card";
import type { Item } from "../src/papers/check";
import { docName } from "../src/papers/cite";
import { marksOf } from "../src/papers/edits";
import { merge, onCard, quotesOf, settled, topicOn } from "../src/papers/merge";
import { paperPrompt, readReply } from "../src/papers/ask";
import { mustHave } from "../src/papers/must";
import { wholeOf } from "../src/papers/sections";
import { pageLink } from "../src/services/doc-parts";

const F = (say: string, page: number, text: string): Item => ({ say, quotes: [{ page, text }] });
const COOLED = F("加盖后 10 分钟只降 9 ℃", 2, "With a lid the water cooled by 9 °C in 10 min."), WIDTH = F("杯口宽 10% 到 30% 时都低于 4 ℃", 4, "With the width from 10% to 30% the values were below 4 °C."), DATA = F("不加盖降 22 ℃", 2, "Without one it cooled by 22 °C."), LIMIT = F("只测了一种杯子", 6, "One limitation of our test is that only one cup was tested.");
const part = (...x: Item[]) => ({ say: x.map(i => i.say).join("；"), quotes: x.flatMap(i => i.quotes), ...(x.length > 1 ? { facts: x } : {}) });
const draft = (o: object = {}) => ({ path: "cup.pdf", link: "cup.pdf", doi: "", id: "ab12", count: 8, read: [1, 2, 3], title: "Lids", author: "Jane Smith", year: "2021", venue: "", topic: "保温/杯盖", question: part(), finding: part(COOLED, WIDTH), method: part(), limits: part(LIMIT), about: part(), flow: [], keywords: [], data: [DATA], ...o }) as unknown as Parameters<typeof cardData>[0];
const written = (d: Parameters<typeof cardData>[0]) => { const c = cardData(d, "zh"); return { ...c, 核对记录: marksOf(c, "zh") } as Record<string, unknown>; };
const card = written(draft()), all = () => true;

eq("a card is read back line by line", [onCard(card, "zh").items.finding.map(x => x.say), onCard(card, "zh").items.data], [[COOLED.say, WIDTH.say], [DATA]]);
{
  const now = draft({ topic: "热学/杯子", read: [1, 7], finding: part(F("加盖后 10 分钟只降 9 ℃", 2, COOLED.quotes[0].text)), limits: part(), data: [F("室温 21 ℃", 3, "The room was at 21 °C.")] }), l = merge(card, now, "zh", all), out = settled(now, card, "zh", l);
  eq("nothing of the card goes, what is new is added", [l.finding.map(x => x.is), l.data.map(x => [x.is, x.say]), l.limits.map(x => x.is)], [["kept", "kept"], [["kept", DATA.say], ["new", "室温 21 ℃"]], ["kept"]]);
  eq("written: the old words, the topic as it was, the pages of both", [out.finding.say, out.topic, out.read], [`${COOLED.say}；${WIDTH.say}`, "保温/杯盖", [1, 2, 3, 7]]);
  eq("every sentence stays with it", (written(out)["原文依据"] as string[]).filter(p => [COOLED, WIDTH, LIMIT].some(x => p.includes(x.quotes[0].text))).length, 3);
}
{
  const l = merge(card, draft({ finding: part(), limits: part(), data: [] }), "zh", (_, x) => x.say !== WIDTH.say);
  eq("one that does not stand there any more is shown, not taken off", [l.finding.map(x => x.is), settled(draft(), card, "zh", l).finding.say.includes(WIDTH.say)], [["kept", "lost"], true]);
  l.finding[1].off = true;
  eq("…you take it off", settled(draft(), card, "zh", l).finding.say, COOLED.say);
  const mine = { ...card, 局限性: "我自己写的一句" };
  eq("what you wrote is yours", merge(mine, draft(), "zh", all).limits.map(x => [x.is, x.say]), [["yours", "我自己写的一句"]]);
}
eq("the topic you gave it stays", topicOn({ tags: ["重要", "厨房/杯子"] }, "zh"), "厨房/杯子");
eq("a document by its short name", docName(card), "Smith 2021");

const page = (n: number, text: string) => ({ n, text });
{
  const m = mustHave([page(1, "Lids\nAbstract\nResults: With a lid the water cooled by 9 °C in 10 min. The lids were white and round and new.\n1. Introduction\nIt is known that water of 90 °C cools fast in a cup."), page(2, "Cups are used by many people."), page(3, "One limitation of this study is that only one kind of cup was tested. Smith et al. limited their study to glass cups.")]);
  eq("numbers of the abstract, limitations of their own, nothing else", [m.data.map(x => x.text), m.limits.map(x => [x.page, x.text])], [["Results: With a lid the water cooled by 9 °C in 10 min."], [[3, "One limitation of this study is that only one kind of cup was tested."]]]);
  const heads = ["5. Conclusions", "VIII. CONCLUSION", "VIII. C ONCLUSION", "IV CONCLUSIONS", "CONCLUDING REMARKS"].map(h => mustHave([page(1, "Lids"), page(2, "Cups."), page(3, `${h}\nWith a lid the water cooled by 9 °C in 10 min.\nREFERENCES\nLee, Limitations of cups that lose 5 °C, 2020.`)]));
  eq("a conclusion under any number, also in small capitals; nothing out of the references", heads.map(h => [h.data.length, h.limits.length]), heads.map(() => [1, 0]));
}
// The abstract says it without its condition: where the same number stands in the results goes along (12-29)
{
  const abstract = "Lids\nAbstract\nWith a lid the water cooled by only 9 °C. Lids are cheap and easy to wash.\n1. Introduction\nCups are used by many people.", results = "3. Results\nAll cups held 200 mL and stood at 21 °C. After 10 min the water had cooled by 9 °C with a lid. It had cooled by 22 °C without one, which is much more.", axis = "0 5 9 °C 10 15 20 25 30 35 40 45 50 55 60 65 70 75 80";
  const m = mustHave([page(1, abstract), page(2, results), page(3, axis), page(4, "4. Conclusion\nA lid saves 13 °C and is worth it.")]);
  eq("where the number stands in the results, with the sentence before it; not the axis of a figure, not the abstract itself", m.data, [
    { page: 1, text: "With a lid the water cooled by only 9 °C.", body: [{ page: 2, text: "Results All cups held 200 mL and stood at 21 °C. After 10 min the water had cooled by 9 °C with a lid." }] }, { page: 4, text: "A lid saves 13 °C and is worth it." }]);
  const says = paperPrompt({ pages: [], whole: true, count: 4, lang: "English", topics: [], must: m });
  eq("AI is shown both places", [says.includes("p. 1: With a lid the water cooled by only 9 °C.\n    the same number in the text, p. 2: Results All cups held"), says.includes("often gives a result without its condition")], [true, true]);
  eq("a number that stands everywhere names no place", mustHave([page(1, abstract), ...Array.from({ length: 9 }, (_, i) => page(i + 2, `In run ${i + 2} the lid was tried and it cooled by 9 °C again.`))]).data[0].body, undefined);
}
{
  const long = (w: string, n: number) => `${w} `.repeat(n);
  const doc = [page(1, long("cup", 300)), page(2, "THE MIDDLE " + long("lid", 300)), page(3, "The end.\nReferences\n" + long("[1] NEVER this.", 30)), page(4, "Appendix\nTHE REST")], whole = wholeOf(doc);
  eq("all of it but the references", [whole?.map(p => p.n), ["THE MIDDLE", "The end.", "THE REST", "NEVER"].map(w => !!whole?.some(p => p.text.includes(w)))], [[1, 2, 3, 4], [true, true, true, false]]);
  eq("…also when the PDF spaces its heading out", wholeOf(doc.map(p => ({ ...p, text: p.text.replace("References", "RE FERENCES") })))?.some(p => p.text.includes("NEVER")), false);
  eq("too long: in parts, as for its card", wholeOf([page(1, long("wort", 80000))]), null);
}
{
  const text = "论文: Lids\n[[cup.pdf#page=4|Smith 2021，第 4 页]]\nEach run was repeated.\n[[cup.pdf#page=5|Smith 2021，第 5 页]]\nOnly water.";
  eq("the page a sentence of its text is on", [pageLink(text, text.indexOf("Each"))?.page, pageLink(text, text.indexOf("Only"))?.page, pageLink(text, 0)], [4, 5, null]);
}
// Read again, the same thing in other words (user 12-29)
{
  const again = (say: string, page: number, text: string) => merge(card, draft({ data: [F(say, page, text)] }), "zh", all).data;
  const l = again("没有盖子的杯子：22 ℃", 2, DATA.quotes[0].text);
  eq("the same numbers from the same sentence: beside the old line, not one more", l.map(x => [x.is, x.say, x.now?.say, x.both]), [["kept", DATA.say, "没有盖子的杯子：22 ℃", true]]);
  eq("…nothing goes into the card by itself", settled(draft(), card, "zh", { ...merge(card, draft(), "zh", all), data: l }).data.map(x => x.say), [DATA.say]);
  l[0].swap = true;
  eq("…you take the new wording", settled(draft(), card, "zh", { ...merge(card, draft(), "zh", all), data: l }).data.map(x => x.say), ["没有盖子的杯子：22 ℃"]);
  eq("the same number elsewhere is another fact, so is another number", [again("室温 22 ℃", 3, "The room was at 22 °C.").map(x => x.is), again("玻璃杯降 25 ℃", 2, DATA.quotes[0].text).map(x => x.is)], [["kept", "new"], ["kept", "new"]]);
  eq("the sentences to hold against it: those with its numbers", quotesOf({ say: "降 22 ℃", quotes: [COOLED.quotes[0], DATA.quotes[0], LIMIT.quotes[0]] }).map(q => q.text), [DATA.quotes[0].text]);
}
eq("a line has no full stop, its page comes after it; three dots are one sign", readReply(JSON.stringify({ data: [{ say: "杯口 5. . .20 mm。", quotes: [] }, { say: "It cooled.", quotes: [] }, { say: "约 3 min.", quotes: [] }] }))?.data.map(x => x.say), ["杯口 5…20 mm", "It cooled", "约 3 min"]);
