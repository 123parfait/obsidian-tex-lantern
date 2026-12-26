// Old request lines (before 0.5.3): found for the clean-up command, never touched by themselves.
import { EditorState } from "@codemirror/state";
import { history, undo } from "@codemirror/commands";
import { eq } from "./harness";
import { cutsOf, findOldRequests } from "../src/services/old-requests";

const doc = (s: string) => EditorState.create({ doc: s }).doc;
const note = "---\ntags: [a]\nx: ;;no\n---\n第一段\n;;写一个三行表格\n正文后面 ;;;为什么是这样\n```\n;;in code\n```\n`a;;b` 代码\nhttps://x.com/a;;b\n| a | ;;b |\n最后一行\n;;最后";
const found = findOldRequests(doc(note), ";;");
eq("old requests: found in text only (not properties, code, `code`, address, table)", found.map(r => [r.line, r.request, r.deep, r.before]),
  [[6, "写一个三行表格", false, ""], [7, "为什么是这样", true, "正文后面"], [15, "最后", false, ""]]);
const st = EditorState.create({ doc: note, extensions: [history()] });
let s2 = st.update({ changes: cutsOf(found), userEvent: "delete.old-requests" }).state;
eq("old requests: removed whole lines, text before a request stays, no empty last line", s2.doc.toString(),
  "---\ntags: [a]\nx: ;;no\n---\n第一段\n正文后面\n```\n;;in code\n```\n`a;;b` 代码\nhttps://x.com/a;;b\n| a | ;;b |\n最后一行");
undo({ state: s2, dispatch: tr => { s2 = tr.state; } });
eq("old requests: one undo brings all back", s2.doc.toString(), note);
eq("old requests: none in a plain note", findOldRequests(doc("a;b\n；c\n\n"), ";;"), []);
eq("old requests: full width and mixed count", findOldRequests(doc("x\n；；问\n;；问二"), ";;").map(r => r.request), ["问", "问二"]);
eq("old requests: your own trigger", findOldRequests(doc("a\n@@hello\n;;not"), "@@").map(r => r.request), ["hello"]);
