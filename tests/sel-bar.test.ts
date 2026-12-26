// The selection toolbar: which buttons for which selection, and what the local ones do (one undo each).
import { EditorState } from "@codemirror/state";
import { history, undo } from "@codemirror/commands";
import { eq } from "./harness";
import { barButtons, barChange, barKind } from "../src/editor/sel-bar-acts";

const st = (doc: string) => EditorState.create({ doc, extensions: [history()] });
const ids = (doc: string, from: number, to: number) => { const s = st(doc), k = barKind(s, from, to); return k ? [k, barButtons(k, s, from, to).map(b => b.id + (b.ai ? "✦" : ""))] : null; };
const apply = (doc: string, from: number, to: number, id: string) => {
  const s = st(doc), c = barChange(id, s, from, to);
  if (!c) return null;
  const t = s.update(c), m = t.state.selection.main;
  return [t.state.doc.toString(), t.state.doc.sliceString(m.from, m.to)];
};

eq("bar: Chinese text → B I S link formula ✦lantern", ids("函数极限的定义很重要", 0, 4), ["text", ["bold", "italic", "strike", "link", "formula", "ask✦"]]);
eq("bar: an English sentence → translate and polish (AI) too", ids("The limit of a function is defined here", 0, 39), ["en", ["bold", "italic", "link", "translate✦", "polish✦", "ask✦"]]);
eq("bar: several lines → list, to-do, quote, ✦lantern", ids("苹果\n香蕉\n橙子", 0, 8), ["lines", ["ul", "todo", "quote", "ask✦"]]);
eq("bar: lines with cells → table too", ids("名字,年龄\n小明,12", 0, 11), ["lines", ["ul", "todo", "table", "quote", "ask✦"]]);
eq("bar: lines around a whole table → no list, to-do or quote made of its rows", ids("前\n\n| a | b |\n| --- | --- |\n| x | y |\n\n后", 0, 39), ["lines", ["ask✦"]]);
eq("bar: inside a table → B I ✦lantern", ids("| a | b |\n| --- | --- |\n| x | y |", 2, 3), ["table", ["bold", "italic", "ask✦"]]);
eq("bar: never in code, formulas or the properties", [ids("```\ncode\n```", 4, 8), ids("$$\nx^2\n$$", 3, 6), ids("$x+1$ y", 1, 4), ids("---\ntitle: a\n---\nbody", 4, 9)], [null, null, null, null]);
eq("bar: never on spaces only", ids("a   b", 1, 4), null);

eq("bold: wraps, the words stay selected", apply("重点在这里", 0, 2, "bold"), ["**重点**在这里", "重点"]);
eq("bold: spaces stay outside the marks", apply("a word here", 1, 7, "bold"), ["a **word** here", "word"]);
eq("bold again (marks around): unwraps", apply("**重点**在这里", 2, 4, "bold"), ["重点在这里", "重点"]);
eq("bold again (marks selected): unwraps", apply("**重点**在这里", 0, 6, "bold"), ["重点在这里", "重点"]);
eq("italic inside bold is not taken for italic marks", apply("**重点**", 2, 4, "italic"), ["***重点***", "重点"]);
eq("strike", apply("旧的说法", 0, 2, "strike"), ["~~旧的~~说法", "旧的"]);
eq("link: [[ ]] around, the name selected", apply("看看 极限 这篇", 3, 5, "link"), ["看看 [[极限]] 这篇", "极限"]);
eq("formula: local when it is plain math", apply("x平方加1", 0, 5, "formula")?.[0].startsWith("$"), true);
eq("formula: words only AI can write → no local change (the request box opens)", apply("函数的极限", 0, 5, "formula"), null);
eq("lines → list", apply("苹果\n香蕉", 0, 5, "ul"), ["- 苹果\n- 香蕉", "- 苹果\n- 香蕉"]);
eq("lines → to-do", apply("苹果\n香蕉", 0, 5, "todo")?.[0], "- [ ] 苹果\n- [ ] 香蕉");
eq("lines → table", apply("名字,年龄\n小明,12", 0, 11, "table")?.[0], "| 名字 | 年龄 |\n| --- | --- |\n| 小明 | 12 |");
{
  const s = st("重点在这里"), c = barChange("bold", s, 0, 2)!;
  let s2 = s.update(c).state;
  undo({ state: s2, dispatch: tr => { s2 = tr.state; } });
  eq("one undo takes a button back", s2.doc.toString(), "重点在这里");
}
