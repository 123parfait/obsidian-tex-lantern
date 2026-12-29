// Phones and tablets (user 12-23), the rules that need no page: the places of a template and the way out of it, a
// matrix filled in cell by cell, what the bar above the keyboard offers, where a discussion stands, ✦ on the toolbar.
// The same things on a screen, with taps and a keyboard: tests/ui/cases/touch-*.mjs.
import { EditorState, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { columnWidths, keepMatrix, matrixAt, matrixCells } from "../src/editor/matrix-cells";
import { leaveSpec, placeState, placesOf, stepSpec } from "../src/editor/places";
import { slotEffect, slotField } from "../src/editor/state";
import { dockPlace } from "../src/editor/talk-dock";
import { foldTalk, openTalk, talkUi } from "../src/editor/talk-ui";
import { type BarSource, ghostBar, pickedBar, placesBar } from "../src/editor/touch-acts";
import { loneSign } from "../src/editor/ask-sign";
import { boxedCells } from "../src/editor/widget";
import { platform, usePlatform } from "../src/platform";
import { mobile } from "../src/platform/mobile";
import { toolbarList, withStar } from "../src/settings/toolbar-row";
import { selBar, showPart } from "../src/editor/sel-bar";
import { intentRules } from "../src/features/intents/rules";
import { fixTex } from "../src/features/fix/fix";
import { eq } from "./harness";

const computer = { ...platform };
usePlatform(mobile);

/** A note in which `tpl` was just put in after `before` (its first place = `caret` in it). */
function put(before: string, tpl: string, caret: number, after = "", extra: typeof matrixCells = []): EditorState {
  const from = before.length, all = placesOf(tpl, caret, from);
  return EditorState.create({ doc: before + tpl + after, selection: { anchor: from + caret }, extensions: [slotField, extra] })
    .update({ effects: slotEffect.of({ list: all.slice(1).map(p => p.a), from, to: from + tpl.length, all }) }).state;
}
const go = (s: EditorState, spec: TransactionSpec | null) => (spec ? s.update(spec).state : s);
const type = (s: EditorState, text: string) => { const at = s.selection.main.head; return s.update({ changes: { from: at, insert: text }, selection: { anchor: at + text.length }, userEvent: "input.type" }).state; };
const spot = (s: EditorState) => s.doc.toString().slice(0, s.selection.main.head) + "¦" + s.doc.toString().slice(s.selection.main.head);

const TODO = "- [ ] \n- [ ] \n- [ ] ";
let s = put("", TODO, 6);
eq("places: three to-dos, you are in the first", placeState(s), { at: 0, n: 3, lines: true });
s = go(type(s, "买菜"), stepSpec(type(s, "买菜"), 1));
eq("next place: the second to-do", [spot(s), placeState(s)?.at], ["- [ ] 买菜\n- [ ] ¦\n- [ ] ", 1]);
eq("back: behind what was written in the first", spot(go(s, stepSpec(s, -1))), "- [ ] 买菜¦\n- [ ] \n- [ ] ");
eq("back from the first place: stays there", spot(go(put("", TODO, 6), stepSpec(put("", TODO, 6), -1))), "- [ ] ¦\n- [ ] \n- [ ] ");
s = go(s, stepSpec(s, 1));
eq("after the last place: out, one line free under a list", [spot(go(s, stepSpec(s, 1))), placeState(go(s, stepSpec(s, 1)))], ["- [ ] 买菜\n- [ ] \n- [ ] \n\n¦", null]);
eq("done in the middle: the same way out", spot(go(put("", TODO, 6), leaveSpec(put("", TODO, 6)))), TODO + "\n\n¦");
eq("text under it: a line free on both sides", spot(go(put("", TODO, 6, "\n下文"), leaveSpec(put("", TODO, 6, "\n下文")))), TODO + "\n\n¦\n\n下文");
eq("free lines already there are used", spot(go(put("", TODO, 6, "\n\n\n\n下文"), leaveSpec(put("", TODO, 6, "\n\n\n\n下文")))), TODO + "\n\n¦\n\n下文");
eq("in a line: behind the template, past the closing $", spot(go(put("设 $", "\\frac{}{}", 6, "$ 则"), leaveSpec(put("设 $", "\\frac{}{}", 6, "$ 则")))), "设 $\\frac{}{}$¦ 则");

const MX = "$$\n\\begin{bmatrix}\n & \\\\\n & \n\\end{bmatrix}\n$$";
const first = MX.indexOf(" & ");
let m = put("", MX, first, "", matrixCells);
eq("matrix: two rows of two cells, the lines around them hidden", [matrixAt(m)?.rows.map(r => r.cells.length), matrixAt(m)?.hidden.length, matrixAt(m)?.kind], [[2, 2], 4, "b"]);
m = type(m, "12");
eq("typing in a cell", m.doc.line(3).text, "12 & \\\\");
const enter = m.update({ changes: { from: m.selection.main.head, insert: "\n" }, userEvent: "input" }).state;
eq("Enter: the next cell, no line added", [enter.doc.lines, placeState(enter)?.at], [m.doc.lines, 1]);
const h = enter.selection.main.head, back = enter.update({ changes: { from: h - 1, to: h }, userEvent: "delete.backward" }).state;
eq("Backspace in an empty cell: the one before, the & stays", [back.doc.toString() === m.doc.toString(), placeState(back)?.at], [true, 0]);
eq("Backspace on what you wrote deletes it", back.update({ changes: { from: first + 1, to: first + 2 }, userEvent: "delete.backward" }).state.doc.line(3).text, "1 & \\\\");
eq("Delete at the end of a cell: nothing", keepMatrix(m, { from: first + 2, to: first + 3, text: "" }, true), {});
let end = m;
for (let i = 0; i < 4; i++) end = go(end, stepSpec(end, 1));
eq("after the last cell: a line of its own under $$", [spot(end), matrixAt(end)], [m.doc.toString() + "\n¦", null]);
eq("a list is no matrix", matrixAt(put("", TODO, 6)), null);
eq("columns: at least a finger wide, wider for long cells", columnWidths([{ cells: [{ a: 0, b: 0 }, { a: 1, b: 11 }] }, { cells: [{ a: 0, b: 1 }, { a: 0, b: 0 }] }]), [54, 123]);
eq("preview: empty cells show as boxes, filled ones as they are", boxedCells("\\begin{bmatrix}\n1 & \\\\\n & \n\\end{bmatrix}").split("□").length - 1 + (boxedCells("\\begin{bmatrix}\n1 & \\\\\n & \n\\end{bmatrix}").match(/\\square/g)?.length ?? 0), 3);

const words = (b: ReturnType<typeof ghostBar>) => b && b.acts.map(a => a.text + (a.off ? " (off)" : ""));
const did: string[] = [], act = (n: string) => () => { did.push(n); };
const ghost = (o: object) => ({ text: "", hint: "", onAccept: act("take"), onDismiss: act("no"), ...o }) as unknown as BarSource;
const bar = ghostBar(ghost({ text: "abc", replace: true }), "三阶矩阵");
eq("bar, gray text: what you typed, no, use it", [bar?.words, words(bar)], ["三阶矩阵", ["不要", "✓ 用它"]]);
bar?.acts.forEach(a => a.run(null as unknown as EditorView));
eq("…and its buttons do that", did, ["no", "take"]);
eq("bar, words only: nothing to press, no bar", ghostBar(ghost({ hint: "一句说明", onAccept: undefined }), ""), null);
const task = (state: string, more = {}) => ({ state, dismiss: act("esc"), run: act("run"), ...more });
eq("bar, an answer with versions", words(ghostBar(ghost({ text: "答案", task: task("task", { versions: [1, 2] }) }), "")), ["先收起", "‹ (off)", "›", "✓ 用它"]);
eq("bar, it failed", words(ghostBar(ghost({ task: task("task-error") }), "")), ["取消", "↻ 再试一次"]);
eq("bar, a template: how far, done, next", [placesBar(put("", TODO, 6))?.words, words(placesBar(put("", TODO, 6)))], ["1 / 3", ["‹ (off)", "完成", "下一处 ›"]]);
eq("bar, a matrix names its cells", words(placesBar(put("", MX, first))), ["‹ (off)", "完成", "下一格 ›"]);
eq("bar, plain writing: none", placesBar(EditorState.create({ doc: "正文", extensions: [slotField] })), null);

// something picked in a drawing: its buttons in the same bar, AI last
const picking = { state: EditorState.create({ doc: "图", extensions: selBar({ on: () => false, can: () => true }) }), dispatch(t: TransactionSpec) { this.state = this.state.update(t).state; } };
const note = picking as unknown as EditorView, how = { tag: "", how: "" };
showPart(note, { sel: { from: 0, to: 1, nodes: ["A"] }, words: "已选 1 个", btns: [{ id: "remove", label: "删除", ...how }, { id: "ask", label: "灯笼", ...how, ai: true }], run: id => { did.push(id); } });
const pick = pickedBar(picking.state);
eq("bar, a box picked in a drawing", [pick?.words, words(pick), pick?.acts.map(x => x.kind)], ["已选 1 个", ["删除", "✦ 让 AI 改"], ["quiet", "main"]]);
pick?.acts[0].run(note);
eq("…its button does its work, then the bar is gone", [did.at(-1), pickedBar(picking.state)], ["remove", null]);

eq("a discussion on a phone: from the bottom, however it is held", [dockPlace({ w: 390, h: 844, phone: true }, "right"), dockPlace({ w: 844, h: 390, phone: true }, "right")], ["sheet", "sheet"]);
eq("on a wide tablet: at the right, or where it was last", ["", "right", "below"].map(l => dockPlace({ w: 1180, h: 820, phone: false }, l)), ["right", "right", "below"]);
eq("on an upright tablet: under the note", ["", "right"].map(l => dockPlace({ w: 820, h: 1180, phone: false }, l)), ["below", "below"]);
let t = EditorState.create({ extensions: [talkUi] });
t = t.update({ effects: openTalk.of(1) }).state.update({ effects: openTalk.of(2) }).state;
eq("on touch one discussion is open at a time", t.field(talkUi).open, [2]);
eq("closed", t.update({ effects: foldTalk.of(2) }).state.field(talkUi).open, []);
usePlatform(computer);
t = EditorState.create({ extensions: [talkUi] }).update({ effects: openTalk.of(1) }).state.update({ effects: openTalk.of(2) }).state;
eq("on a computer they stand beside each other as before", t.field(talkUi).open, [1, 2]);

eq("✦ goes first on Obsidian's toolbar, once", withStar(["editor:undo", "tex-lantern:open-request"], true), ["tex-lantern:open-request", "editor:undo"]);
eq("✦ off: only it goes", withStar(["tex-lantern:open-request", "editor:undo"], false), ["editor:undo"]);
const vault = (lists: Record<string, string[]>) => ({ getConfig: (k: string) => lists[k], setConfig: () => undefined });
eq("✦ goes into the list the bar is drawn from: Obsidian 1.16's, or the only one before it", [toolbarList(vault({ mobileToolbarCommands: ["a"], mobileToolbarButtons: ["b"] }))?.key, toolbarList(vault({ mobileToolbarCommands: ["a"] }))?.key, toolbarList({}), toolbarList(undefined)], ["mobileToolbarButtons", "mobileToolbarCommands", null, null]);

// A pinyin keyboard on a phone offers ✖ (as an emoji too) where you meant x (user's iPhone, 12-23)
const table = (l: string) => { const t = intentRules(l, "", l.length, {})[0]; return t && [t.id, t.insert.split("\n").length, t.insert.split("\n")[0].split("|").length - 2]; };
for (const x of ["x", "X", " x ", "×", " ✖ ", "✖\uFE0F", " ✖\uFE0F ", "✕", "*", "╳", "Ｘ"]) eq(`table 3${x}5 and 3${x}5表格: a table of 3 by 5`, [table(`table 3${x}5`), table(`3${x}5表格`)], [table("table 3x5"), table("3x5表格")]);
eq("…and that is a table", table("table 3 ✖\uFE0F 5")?.[0], "intent:table");
eq("a matrix as well", intentRules("3✖3矩阵", "", 6, {})[0]?.insert, intentRules("3x3矩阵", "", 6, {})[0]?.insert);
eq("in a formula ✖ becomes \\times", fixTex("a✖b")?.fixed, fixTex("a×b")?.fixed);

// One ";" on a phone (its keyboard goes back to letters after each): the bar offers the request
eq("one sign alone, of either width", ["；", ";", "好；", "a;", "", "好", ";;", "；;", "; "].map(t => loneSign(t, "")), [true, true, true, true, false, false, false, false, false]);
eq("your own trigger: its first sign, if there is a second", [loneSign("字/", "/ai"), loneSign("字;", "/ai"), loneSign("字、", "、"), loneSign("字、", "、、")], [true, false, false, true]);
