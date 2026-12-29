// How a document is laid out (papers/outline.ts): headings with their pages, figures and tables with their captions,
// found in the text of the pages and never guessed. Made-up pages in the shapes real papers have.
import { eq } from "./harness";
import { outlineOf } from "../src/papers/outline";

const long = "This line stands for the running text of a paragraph and is as long as such lines are.";
const page = (n: number, ...lines: string[]) => ({ n, text: lines.join("\n") });

{
  const o = outlineOf([
    page(1, "Brewing coffee with cold water", "Jane Smith", "Abstract", long, "1. Introduction", long, long),
    page(2, long, "2. Materials and Methods", "2.1. Beans", long, "Table 1. Roast levels of the beans that were used.", "Light 196 °C", "2.2. Brewing", long, "as can be seen in", "Fig. 1. For the second batch the water was colder."),
    page(3, "Fig. 1. Extraction yield over time for both", "ways of brewing. Bars show the SD.", long, "3. Results", long, "Figure 2 shows the yield of the second batch.", "Method", "Hot brew", "Fig. 2 a Yield of the second batch. b Its pH"),
    page(4, "4. Conclusions", long, "References", "1. Smith J. Table 9. Something in a title. 2020", "Fig. 7. A caption in the list of references"),
  ]);
  eq("headings: the usual ones and the numbered ones that go on from one another, with the pages they run over", o.sections.map(s => [s.level, s.name, s.page, s.to]),
    [[1, "Abstract", 1, 1], [1, "Introduction", 1, 2], [1, "Materials and Methods", 2, 3], [2, "Beans", 2, 2], [2, "Brewing", 2, 3], [1, "Results", 3, 4], [1, "Conclusions", 4, 4]]);
  eq("…what stands in each part", o.sections.map(s => s.figs.map(f => `${f.kind} ${f.n}`)), [[], [], [], ["table 1"], ["fig 1"], ["fig 2"], []]);
  eq("captions: their first sentence, as printed; a sentence that only goes on with 「Fig. 1.」 is none, nor is 「Figure 2 shows…」",
    o.figures.map(f => [f.kind, f.n, f.page, f.caption]), [["fig", "1", 3, "Extraction yield over time for both ways of brewing."], ["fig", "2", 3, "a Yield of the second batch."], ["fig", "7", 4, "A caption in the list of references"], ["table", "1", 2, "Roast levels of the beans that were used."]]);
}
{
  const o = outlineOf([page(1, "冷水萃取咖啡的研究", "摘要", "这一行代表正文里的一段话，它和正文的一行差不多长，一直写到行尾才换行。", "一、引言", "这一行代表正文里的一段话，它和正文的一行差不多长，一直写到行尾才换行。", "表 1 给出了三种做法的参数。", "图 1 三种做法的流程", "二、实验方法", "这一行代表正文里的一段话，它和正文的一行差不多长，一直写到行尾才换行。", "表 1 三种做法的参数", "3 分钟后加水")]);
  eq("Chinese: 一、二、 and 图 / 表; a sentence about a table is not its caption", [o.sections.map(s => s.name), o.sections.map(s => s.figs.map(f => `${f.kind} ${f.n}`)), o.figures.map(f => `${f.kind} ${f.n} ${f.caption}`)], [["摘要", "引言", "实验方法"], [[], ["fig 1"], ["table 1"]], ["fig 1 三种做法的流程", "table 1 三种做法的参数"]]);
}
{
  const o = outlineOf([page(1, "Notes on a talk", long, "1. First point of a list", long, "Method", "Hot brew", "Cold brew", long)]);
  eq("one numbered line, a word of a table: no heading is made of them; nothing found = nothing said", o, { sections: [], figures: [] });
}
{ // small capitals come out of a PDF with the first letter apart
  const o = outlineOf([page(1, "I. I NTRODUCTION", "The extraction and the evaluation of coffee, by a method that is told in the second part of this paper here.", long, "II. A METHOD FOR C OLD B REW", long, "1 In warm rooms, the extraction can usually be com-", "pared with that of the day before, as it is told by all the others who wrote.", "III. E VALUATION OF E XTRACTION A NALYSES", long, "TABLE I", "S ELECTED K ETTLES AND A METHOD", long)]);
  eq("headings and captions are whole again, an article stays a word, a footnote is no heading", [o.sections.map(s => s.name), o.figures.map(f => f.caption)], [["INTRODUCTION", "A METHOD FOR COLD BREW", "EVALUATION OF EXTRACTION ANALYSES"], ["SELECTED KETTLES AND A METHOD"]]);
}
{ // rows, units and columns that begin like a heading (12-29)
  const o = outlineOf([
    page(1, "Contents", "1 Introduction", "2 Kettles and beans", "3 Results", "1 Introduction", long, long, "Table 1. The beans and where they come from.", "2 Light roast", "Sumatra", "3 Dark roast", "Kenya", long, long),
    page(2, "2 Kettles and beans", long, "2.1 MPa", long, "2.1 Kettles", long, "2.2 K", "2.2 Temperature (°C)", "2.2 Beans", long, "3 Pa·s", "Table 2. How much of it was used.", "Water", "3 Results", long, long),
    page(3, "4 A comparison of kettles", long, "5 N·m", "5 Outlook", long)]);
  eq("no row of a table, no unit, no column and no table of contents is a heading; one right under a table is", o.sections.map(s => [s.level, s.name, s.page]), [[1, "Introduction", 1], [1, "Kettles and beans", 2], [2, "Kettles", 2], [2, "Beans", 2], [1, "Results", 2], [1, "A comparison of kettles", 3], [1, "Outlook", 3]]);
}
