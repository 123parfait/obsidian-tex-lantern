// A long note: the rules see only the last part of the text before the cursor (services/suggestion-service.ts
// BEFORE_WINDOW), so a keystroke does not copy the whole note. What they offer must be exactly the same as with the
// whole note, wherever the cursor is.
import { eq } from "./harness";
import { EditorState } from "@codemirror/state";
import { fakeApp } from "./fake-app";
import { BEFORE_WINDOW, textAt } from "../src/services/text-at";

const app = fakeApp();
const filler = "这是一段很长的正文，里面有公式 $a^2+b^2=c^2$ 和一些 words。\n\n".repeat(Math.ceil((BEFORE_WINDOW * 2) / 40));
const ends: [string, string][] = [
  ["inline formula", "由勾股定理可得 $x^"],
  ["display formula", "$$\n\\frac{a}{b} + \\al"],
  ["long display formula opened far back", "$$\n" + "x + ".repeat(6000) + "\\al"],
  ["just opened $", "由勾股定理可得 $"],
  ["list goes on", "- 第一点\n- "],
  ["table under text", "一行字\n表格三行四列"],
  ["to-do words", "3个待办"],
  ["plain words to math", "x平方"],
  ["messy plain math", "a/b + c^2 - sqrt x"],
  ["heading", "## 小"],
  ["code block", "```js\nconst a = "],
];
const same = (s: EditorState) => {
  const w = textAt(s), full = { ...w, textBefore: s.doc.sliceString(0, w.pos), offset: 0 };
  const show = (x: ReturnType<typeof app.service.candidates>) => x.map(i => [i.id, i.from, i.pos, i.insert]);
  return [w.offset! > 0 && w.textBefore.length < s.doc.length, JSON.stringify(show(app.service.candidates(w))) === JSON.stringify(show(app.service.candidates(full))), app.service.candidates(full).length];
};
for (const [name, end] of ends) {
  const doc = filler + end, s = EditorState.create({ doc, selection: { anchor: doc.length } });
  const [cut, ok, n] = same(s);
  eq(`long note, ${name}: only the last part is read, the same ${n} suggestions`, [cut, ok], [true, true]);
}
{
  const doc = "---\ntags: [a]\n---\n" + filler.slice(0, 5000) + "x平方", s = EditorState.create({ doc, selection: { anchor: doc.length } });
  eq("a short note is read from the top (properties still seen)", textAt(s).offset, 0);
  const far = "# 题\n" + filler + "开头", f = EditorState.create({ doc: far, selection: { anchor: far.length } });
  const w = textAt(f);
  eq("the part read starts at a line break (so it is never taken for the note's first line)", [w.textBefore[0], w.textBefore.length <= 20000 + 200], ["\n", true]);
  const inF = "$$\n" + "y + ".repeat(8000), g = EditorState.create({ doc: filler + inF, selection: { anchor: filler.length + inF.length } });
  eq("a formula longer than the window is read whole", textAt(g).textBefore.includes("$$\ny + "), true);
}
