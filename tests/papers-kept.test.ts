// 0.5.5: what was lost or let through when a researcher's eight papers were read (12-28): a fact keeps its condition or
// goes whole, right numbers are not left out for how they are written, and swapped ones still are.
import { eq } from "./harness";
import { everyNumber, factsOf } from "../src/core/facts";
import { checkReply, placeQuote } from "../src/papers/check";
import { wantsPapers } from "../src/papers/cite";
import type { PartName } from "../src/papers/ask";

const EMPTY = { question: [], finding: [], method: [], limits: [], about: [], data: [], flow: [], keywords: [], topic: "", title: "", author: "", year: "", venue: "" };
/** What of it is on the card, from this very sentence. */
function kept(say: string, quote: string, part: PartName | "data" = "finding"): string {
  const r = checkReply({ ...EMPTY, [part]: [{ say, quotes: [{ page: 1, text: quote }] }] }, { pages: [{ n: 1, text: quote }], whole: true });
  return part === "data" ? r.data[0]?.say ?? "" : r[part].say;
}
const same = (name: string, say: string, quote: string, part?: PartName | "data") => eq(name, kept(say, quote, part), say);

{
  // ---- conditions
  const Q = "At the largest size (11 billion cells), the thin lid matches the thick one.";
  same("110 亿 is 11 billion, the condition stays", "多到 110 亿个时，薄盖追平厚盖", Q);
  eq("a number its sentence does not have: the line stays, that number is marked (user 12-29)", kept("多到 130 亿个时，薄盖追平厚盖", Q), "多到 130 亿〔待查〕个时，薄盖追平厚盖");
  same("超过数十亿 is billions", "超过数十亿个以后，薄盖追平厚盖", "As cups exceed billions of cells, the thin lid matches the thick one.");
  eq("数百万 is not billions, nor is 数十亿 tens of billions", [kept("有数百万个细胞", "There are billions of cells in one cup."), kept("有数十亿个细胞", "There are tens of billions of cells in one cup.")], ["有数百万〔待查〕个细胞", "有数十亿〔待查〕个细胞"]);
  eq("each number of a method by itself", [kept("3 只杯子，每组重复 5 次", "Each run was repeated 5 times with a lid.", "method"), kept("水温 95 ℃ 时，每组重复 5 次", "Each run was repeated 5 times with a lid.", "method")], ["3〔待查〕 只杯子，每组重复 5 次", "水温 95 ℃〔待查〕 时，每组重复 5 次"]);
}
{
  // ---- sizes and names
  eq("13B, 330M", everyNumber("13B, 330M").map(n => [n.text, n.unit]), [["13B", "billion"], ["330M", "million"]]);
  eq("20K is 2 万, and 20 K (kelvin) is not", [factsOf("训练 2 万步", ["for 20K steps"])[0].missing.length, factsOf("训练 2 万步", ["at 20 K"])[0].missing.length], [0, 1]);
  eq("500 万 is 5,000,000", factsOf("有 500 万个细胞", ["It has 5,000,000 cells."])[0].missing, []);
  eq("65B is no 65, and the 3 of a name no value", [factsOf("保持 65 位", ["a 65B model with 16 bits"])[0].missing.length, factsOf("只要 3 次", ["Cup-3 was used."])[0].missing.length], [1, 1]);
  eq("a name with another digit does not stand there", [factsOf("用 CupNet-7B 做", ["We use CupNet-7B/13B."])[0].missing, factsOf("用 CupNet-13B 做", ["We use CupNet-7B/13B."])[0].missing, factsOf("用 CupNet-8B 做", ["We use CupNet-7B/13B."])[0].missing, factsOf("CO₂ 浓度稳定", ["CO2 stayed the same."])[0].missing], [[], [], ["CupNet-8B"], []]);
}
{
  // ---- not taken for swapped
  same("without degrading …: no group that goes without", "热量从 >780 J 降到 <48 J", "The lid reduces the heat lost from >780 J to <48 J without degrading the taste compared to an open cup.", "data");
  same("another order, but the words beside the numbers say whose they are", "预算 0.08% 时，CupNet 的 F1 为 88.7%", "CupNet achieves 88.7% F1 with the smallest budget 0.08%.", "data");
  const L = "The lid helps (+3.7/+1.0 on Cup-7B/13B, and +4.4 on Mug-8B).";
  same("values and names in two lists", "加盖更好：Cup-7B +3.7，13B +1.0，Mug-8B +4.4", L, "data");
  same("outperforming the others by 6%: the sentence compares by itself", "比此前最好的杯子高 6%", "Our cup is the first of its kind, outperforming all earlier cups by 6%.", "data");
}
{
  // ---- limits of their own
  same("we did not establish", "没有证明加盖在 33 ℃ 时也有用", "Despite this evidence, we did not establish that the lid also helps at 33 °C.", "limits");
  same("we limit our study to", "只看了纸杯", "We limit our study to only paper cups and leave the mugs out.", "limits");
  same("whether plans are one is for AI to say (user 12-29)", "以后再看玻璃杯", "We are interested in applying the lid to glass cups in future work.", "limits");
}
{
  // ---- a footnote in the middle of a sentence
  const text = "As shown in Table 2, the lid obtains slightly lower losses than an un-\n9250 ml for tea, and 500 ml\nvs. 345 ml for soup.\n10The other columns are\nfor milk.\ncovered cup (36 vs. 37 kJ in ten minutes). With only\none more.";
  eq("the sentence is found over it, as it is read", placeQuote([{ n: 1, text }], { page: 1, text: "As shown in Table 2, the lid obtains slightly lower losses than an uncovered cup (36 vs. 37 kJ in ten minutes)." }), { page: 1, text: "As shown in Table 2, the lid obtains slightly lower losses than an uncovered cup (36 vs. 37 kJ in ten minutes)." });
  eq("another digit is still not there", "why" in placeQuote([{ n: 1, text }], { page: 1, text: "the lid obtains slightly lower losses than an uncovered cup (36 vs. 38 kJ in ten minutes)." }), true);
  eq("lines that are no note are never jumped over", "why" in placeQuote([{ n: 1, text: text.replace("\n9250", "\nabout 9250").replace("\n10The", "\nThe") }], { page: 1, text: "the lid obtains slightly lower losses than an uncovered cup (36 vs. 37 kJ in ten minutes)." }), true);
}
eq("documents are asked for in so many words", ["把 8 篇资料都带上，写一段发展脉络", "哪几篇说了加盖更保温", "对比这些论文的方法", "which papers say so"].map(wantsPapers), [true, true, true, true]);
eq("…and here not", ["写成论文的语气", "帮我写一篇总结", "润色这段论文", "这段的依据是什么"].map(wantsPapers), [false, false, false, false]);
