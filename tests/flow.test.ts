// 0.5.5 灯笺 · flowcharts: read, change the words of a box, take one out, and AI's version merged with yours.
import { eq } from "./harness";
import { byLabel, linesOf, findFlow, flowBlock, mergeFlow, readFlow, removeNode, sameFlow, setLabel } from "../src/core/flow";

const F = "flowchart TD\n  A[倒入热水] --> B[每分钟记温度]\n  B --> C[画出曲线]";
const ids = (c: string) => [...(readFlow(c)?.nodes.keys() ?? [])];
const edges = (c: string) => readFlow(c)?.edges.map(e => e.from + ">" + e.to);
eq("boxes and lines", [ids(F), edges(F), readFlow(F)?.nodes.get("B")?.label], [["A", "B", "C"], ["A>B", "B>C"], "每分钟记温度"]);
eq("shapes, words on lines, chains, &", (() => { const c = 'graph LR\nA(["开始 (1)"]) -->|是| B{好吗?} -- 否 --> C((停)) & D\nD -.-> E:::x ==> F-1[[子]]\nA --- F-1'; return [ids(c), edges(c), readFlow(c)?.nodes.get("A")?.label]; })(), [["A", "B", "C", "D", "E", "F-1"], ["A>B", "B>C", "B>D", "D>E", "E>F-1", "A>F-1"], "开始 (1)"]);
eq("not a flowchart", [readFlow("sequenceDiagram\nA->>B: hi"), readFlow("xychart-beta\nbar [1]")], [null, null]);
eq("comments, subgraphs and styles are left alone", ids("%% 注\nflowchart TD\nsubgraph S\nA --> B\nend\nstyle A fill:#fff\nclassDef x fill:#000\nclass A x"), ["A", "B"]);
eq("found by what is shown on screen", [byLabel(readFlow("graph TD\nA[一<br>二] --> B[同] --> C[同]")!, "一 二"), byLabel(readFlow("graph TD\nA[一] --> B[同] --> C[同]")!, "同")], [["A"], ["B", "C"]]);

eq("new words: only they change", setLabel(F, "B", "每 2 分钟记温度"), F.replace("每分钟", "每 2 分钟"));
eq("…quoted when Mermaid needs it", setLabel(F, "C", '画 "T(t)"').includes('C["画 #quot;T(t)#quot;"]'), true);
eq("…a box shown by its id gets words", setLabel("graph TD\nA --> B\nA --> C", "A", "开始"), "graph TD\nA[开始] --> B\nA --> C");
eq("…empty words change nothing", setLabel(F, "B", "  "), F);

eq("box out of the middle: its neighbours joined, their words kept", (() => { const c = removeNode(F, "B"); return [ids(c), edges(c), readFlow(c)?.nodes.get("C")?.label]; })(), [["A", "C"], ["A>C"], "画出曲线"]);
eq("box out of a chain", (() => { const c = removeNode("graph TD\nA[一] --> B[二] --> C[三]", "B"); return [edges(c), readFlow(c)?.nodes.get("A")?.label, readFlow(c)?.nodes.get("C")?.label]; })(), [["A>C"], "一", "三"]);
eq("box at the end", [edges(removeNode(F, "C")), ids(removeNode(F, "C"))], [["A>B"], ["A", "B"]]);
eq("box with two lines out: not joined, the rest stays", edges(removeNode("graph TD\nA --> B\nB --> C\nB --> D\nC --> D", "B")), ["C>D"]);

const good = "flowchart TD\n  A[倒入热水] --> B[每分钟记温度]\n  B --> N[和第二支温度计核对]\n  N --> C[画出曲线]";
eq("AI adds a box between the two picked", (() => { const m = mergeFlow(F, good, ["B", "C"])!; return [m.code === good, m.added, m.newLines, m.changed, m.lost, m.kept]; })(), [true, ["N"], 2, [], [], 0]);
const sly = "flowchart TD\n  A[倒入开水] --> B[每分钟记温度]\n  B --> N[核对] --> C[画图]";
eq("AI changes a box you did not pick: put back", (() => { const m = mergeFlow(F, sly, ["B", "C"])!; return [readFlow(m.code)?.nodes.get("A")?.label, m.changed, m.kept]; })(), ["倒入热水", ["C"], 1]);
eq("AI drops a box and a line you did not pick: put back", (() => { const old = F + "\n  A -->|旁路| D[称重]\n  D --> E[记录]"; const m = mergeFlow(old, good, ["B", "C"])!; return [ids(m.code).includes("D"), edges(m.code)?.includes("A>D"), edges(m.code)?.includes("D>E"), m.code.includes("A -->|旁路| D"), readFlow(m.code)?.nodes.get("E")?.label, m.lost]; })(), [true, true, true, true, "记录", []]);
eq("no pick: AI's chart as it is", mergeFlow(F, sly)?.code, sly);
eq("the same chart: nothing to do", sameFlow(mergeFlow(F, F + "\n")!), true);
eq("the block in a note, the chart in an answer", [flowBlock("```mermaid\n" + F + "\n```")?.code === F, flowBlock("```mermaid\npie\n```"), findFlow("好的\n\n```mermaid\n" + F + "\n```\n完") === F, findFlow("没有图")], [true, null, true, null]);

// Words of several lines (user 12-27: such boxes could not be clicked at all)
{
  const code = 'flowchart TD\n    A["早上冲煮<br/>粉 15 g<br/>粉水比 1:16"] --> B["得到咖啡"]', f = readFlow(code)!;
  eq("found by the words as they are drawn, without a space between the lines", byLabel(f, "早上冲煮粉 15 g粉水比 1:16"), ["A"]);
  eq("written over line by line", linesOf(f.nodes.get("A")!.label), "早上冲煮\n粉 15 g\n粉水比 1:16");
  eq("…the breaks stay as they were written", setLabel(code, "A", "早上冲煮\n粉 16 g\n粉水比 1:16"), code.replace("15 g", "16 g"));
}

// The words on arrows (user 12-28: 是 / 否 could not be changed)
import { arrowOf, arrowWords, setArrow } from "../src/core/flow-lines";
{
  const code = 'flowchart TD\n  A{"热吗"} -->|是| B[喝]\n  A -->|"否 (冷)"| C[加热]\n  C -- 好了 --> A\n  C --> B\n  B ==> D & E\n  A -. 等 .-> C';
  eq("each with its place in the drawing", arrowWords(code).map(a => [a.id, a.words]), [["L_A_B_0", "是"], ["L_A_C_0", "否 (冷)"], ["L_C_A_0", "好了"], ["L_A_C_1", "等"]]);
  const put = (id: string, shown: string, words: string) => setArrow(code, arrowOf(code, id, shown)!, words);
  eq("only those characters change", [put("L_A_B_0", "是", "够热"), put("L_C_A_0", "好了", "水 开了"), put("L_A_C_1", "等", "再等")], [code.replace("|是|", "|够热|"), code.replace("好了", "水 开了"), code.replace("等 .->", "再等 .->")]);
  eq("words that would end the arrow are put in quotes", put("L_A_B_0", "是", "是 | 对"), code.replace("|是|", '|"是 | 对"|'));
  eq("another drawer without names: by the words, only when one arrow has them", [arrowOf(code, "", "好了")?.id, arrowOf(code.replace("|是|", "|好了|"), "", "好了")], ["L_C_A_0", null]);
  eq("nothing written: as it was", put("L_A_B_0", "是", " "), code);
}
