// 「给这句话加上出处」: the sentence behind a source is shown before Tab; without one the source does not go in.
import { eq } from "./harness";
import { proofOf } from "../src/papers/proof";
import { sourceLink, outsideLink, readLink, targetOf } from "../src/papers/link";

const L = sourceLink("8834021.pdf", 13, "Smith 2021，第 13 页"), OUT = sourceLink(outsideLink("7b3973a9741057714c85", "8834021.pdf"), 13, "Smith 2021，第 13 页");
const BOTH = "With a lid the water cooled by 9 °C in 10 min, without one by 22 °C.", ONE = "With a lid the water cooled by 9 °C in 10 min.", OPEN = "Without a lid it cooled by 22 °C in 10 min.";
const card = (link: string, ...quotes: string[]) => ["论文: Lids（2021）", ...quotes.map(q => `${link} “${q}”`)].join("\n");
const say = "热水加盖以后降温少得多。", cite = (l: string) => `热水加盖以后降温少得多（${l}）。`;

for (const [name, l] of [["in the vault", L], ["outside", OUT]] as const) {
  eq(`${name}: the sentence is shown`, proofOf(say, cite(l), [card(l, BOTH)]), { quotes: [{ at: "第 13 页", text: BOTH, link: targetOf(readLink(l)!) }], lacks: "" });
  eq(`${name}: several sentences`, proofOf(say, cite(l), [card(l, ONE, OPEN)])?.quotes.length, 2);
  eq(`${name}: whether one side is enough is for AI to say, never for a rule here (user 12-29)`, proofOf(say, cite(l), [card(l, ONE)])?.lacks, "");
}
eq("no source was added", proofOf(say, "热水加盖后降温明显更少。", [card(L, ONE)]), null);
eq("one that was there already", proofOf(cite(L), cite(L).replace("热水", "开水"), [card(L, ONE)]), null);
eq("after the full stop as well", proofOf(say, say + L, [card(L, ONE)])?.quotes.length, 1);
eq("a page of the document without a sentence of it: not put in", /没找到能对上的原文/.test(proofOf(say, cite(L), [`${L}\n${BOTH} More words of the page.`])?.lacks ?? ""), true);
eq("…with the sentence AI named, found on that page", proofOf(say, cite(L), [`${L}\n${BOTH} More words of the page.`], [BOTH])?.quotes, [{ at: "第 13 页", text: BOTH, link: "8834021.pdf#page=13" }]);
eq("a sentence named from another page is none for this one", proofOf(say, cite(L), [`${L}\nOther words.\n${sourceLink("8834021.pdf", 4, "x")}\n${BOTH}`], [BOTH])?.quotes, []);
