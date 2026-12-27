// AI's answer at its request (user 12-27): what goes on behind the cursor and what gets lines of its own; what is said
// beside it (only what is wrong); the box you waited for.
import { EditorState, type TransactionSpec } from "@codemirror/state";
import { eq } from "./harness";
import { inParts } from "../src/editor/answer-view";
import { answerWords } from "../src/editor/source-rows";
import { talkUi, focusTalk, foldTalk, openTalk, waitTalk } from "../src/editor/talk-ui";
import type { Mark } from "../src/core/source";

eq("a sentence goes on where the cursor is", inParts("水温低了 4 ℃。"), { line: "水温低了 4 ℃。", under: "" });
eq("a table has lines of its own", inParts("\n\n| a |\n|---|\n| 1 |\n"), { line: "", under: "| a |\n|---|\n| 1 |" });
eq("words, then a table: each where it goes", inParts("如下：\n\n| a |\n|---|"), { line: "如下：", under: "| a |\n|---|" });
eq("a list, a formula, a quote, code, a heading: their own lines", ["- 一", "1. 一", "$$x$$", "> 一", "```js\n1\n```", "## 一"].map(x => inParts(x).line), ["", "", "", "", "", ""]);
eq("a minus, a number, one formula in a sentence: words", ["-3 ℃", "3.5 g", "$x$ 很小"].map(x => inParts(x).under), ["", "", ""]);

const answer = "萃取率 21%。", mark = (is: Mark["is"], more = {}): Mark => ({ from: 4, to: 7, is, ...more });
eq("all found: nothing said", answerWords({ answer, marks: [mark("source", { ids: [1] })], sources: [] }), { warn: [], says: [] });
eq("found nowhere: said, in orange", answerWords({ answer, marks: [mark("number")] }).warn, ["AI 写的 21% 在笔记里找不到"]);
eq("a quote that was not found", answerWords({ answer, marks: [mark("lost")] }).warn.length, 1);
eq("common knowledge: told quietly", answerWords({ answer, marks: [mark("known")] }), { warn: [], says: ["数字来自常识，没对照过"] });

// The box you waited for: aside once you write on, until you open or fold it
{
  let s = EditorState.create({ doc: "水温 92 ℃。\n\n后文", selection: { anchor: 8 }, extensions: [talkUi] });
  const go = (a: TransactionSpec) => { s = s.update(a).state; return s.field(talkUi); };
  eq("just asked: it waits", go({ effects: [openTalk.of(1), waitTalk.of(1)] }), { open: [1], waits: 1 });
  eq("you write on: it stands aside, not folded", go({ changes: { from: 8, insert: "好" }, userEvent: "input.type" }), { open: [1], aside: 1 });
  eq("another one opened meanwhile: it still does", go({ effects: openTalk.of(2) }), { aside: 1, open: [1, 2] });
  eq("into its line: it is one you opened", go({ effects: focusTalk.of({ talk: 1, where: "ask" }) }), { open: [1, 2] });
  eq("folded", go({ effects: foldTalk.of(1) }), { open: [2] });
}
