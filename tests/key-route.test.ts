// Who gets a key (design baseline 1.0, "按键冲突的优先级"): the first layer that holds, from the top, by the real
// focus. And the lantern key with nothing selected on a line with text: the lantern menu, never AI by itself.
import { eq } from "./harness";
import { EditorState } from "@codemirror/state";
import { keyOwner, KeyFacts } from "../src/editor/key-route";
import { lanternPut } from "../src/editor/lantern-menu";
import { lanternKeyPlace, lanternPlace } from "../src/editor/lantern";

const base: KeyFacts = { composing: false, focus: "note", edit: false, ghost: false };
const all = [true, false];
let wrong = 0, n = 0;
for (const composing of all) for (const focus of ["note", "box", "away"] as const) for (const edit of all) for (const ghost of all) {
  const want = composing ? "ime" : focus !== "note" ? "box" : edit ? "edit" : ghost ? "ghost" : "native";
  n++; if (keyOwner({ composing, focus, edit, ghost }) !== want) wrong++;
}
eq(`keys: all ${n} cases follow the order IME → own box → small editor → gray text → Obsidian`, wrong, 0);
eq("keys: composing beats everything, gray text too", keyOwner({ ...base, composing: true, ghost: true }), "ime");
eq("keys: focus in a request box / menu: the note's keys do nothing, gray text or not", keyOwner({ ...base, focus: "box", ghost: true }), "box");
eq("keys: focus nowhere (the level 8 bug): TeX Lantern takes nothing", keyOwner({ ...base, focus: "away", ghost: true }), "box");
eq("keys: an Obsidian table cell keeps its Tab even with gray text", keyOwner({ ...base, edit: true, ghost: true }), "edit");
eq("keys: gray text in the note takes Tab; without it Obsidian does", [keyOwner({ ...base, ghost: true }), keyOwner(base)], ["ghost", "native"]);

{
  const st = (doc: string, at: number) => EditorState.create({ doc, selection: { anchor: at } });
  const doc = "# 标题\n\n一行正文\n\n";
  eq("lantern key: on a line with text the menu opens at the cursor (the empty-line lantern does not)", [lanternPlace(st(doc, 9)), lanternKeyPlace(st(doc, 9))], [null, 9]);
  eq("lantern key: not in a formula", lanternKeyPlace(st("$x+y$ 后面", 2)), null);
  eq("lantern key: not in the properties", lanternKeyPlace(st("---\ntags: a\n---\n正文", 6)), null);
  eq("lantern key: not with text selected (that is the toolbar)", lanternKeyPlace(EditorState.create({ doc, selection: { anchor: 6, head: 9 } })), null);
  const apply = (d: string, at: number, id: string) => { const p = lanternPut(EditorState.create({ doc: d }).doc, at, id)!; return [d.slice(0, p.from) + p.insert + d.slice(p.to), p.at]; };
  eq("lantern menu on a line with text: a table goes on a new line under it, the line untouched", apply("一行正文", 2, "table")[0], "一行正文\n|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |");
  eq("lantern menu on a line with text: the cursor in the new table's first cell", apply("一行正文", 2, "table")[1], 7);
  eq("lantern menu on a line with text: a link goes in at the cursor", apply("一行正文", 2, "link"), ["一行[[]]正文", 4]);
  eq("lantern menu on a line with text: a heading under it takes the level of the heading above", apply("## 节\n正文", 6, "heading")[0], "## 节\n正文\n## ");
  eq("lantern menu on an empty line: it goes on that line", apply("a\n\nb", 2, "todo"), ["a\n- [ ] \n- [ ] \n- [ ] \nb", 8]);
}
