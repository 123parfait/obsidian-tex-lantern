// 0.5.1: picking parts of an answer with the keyboard (src/tasks/pick.ts). The answer cut into items (sentences,
// whole blocks), the light's steps, keeping, Shift stretches, search, and what goes into the note. Rules are
// checked on made-up answers put together from parts, not on a list of phrases: whatever the parts, the items
// together are the answer again, and nothing that must stay whole is ever cut.
import { eq } from "./harness";
import { clearKept, keptCount, pickingOf, plainStart, setPicking } from "../src/editor/talk-pick";
import { Picking, joinPicked, pickAll, pickExtend, pickFind, pickItems, pickStep, pickTo, pickToggle, pickedText, sentencesOf } from "../src/tasks/pick";
import { litOf, paraOf, pickMove, pickToggle as toggle2, pickedText as text2 } from "../src/tasks/pick";

{
  // Sentences
  eq("sentences: Chinese marks end a sentence; a quotation is never cut and ends its sentence when it ends with a stop", sentencesOf("先说结论。为什么？因为快！他说：“可以。我同意。”然后走了。"), ["先说结论。", "为什么？", "因为快！", "他说：“可以。我同意。”", "然后走了。"]);
  eq("sentences: English ones keep the space after them", sentencesOf("It works. Is it fast? Yes! Done"), ["It works. ", "Is it fast? ", "Yes! ", "Done"]);
  eq("sentences: numbers, names with dots and short forms are not ends", sentencesOf("Pi is 3.14 and v1.2 runs on Node.js, e.g. in tests. See Fig. 2 and Smith et al. for more. Dr. A. Lee agrees."), ["Pi is 3.14 and v1.2 runs on Node.js, e.g. in tests. ", "See Fig. 2 and Smith et al. for more. ", "Dr. A. Lee agrees."]);
  eq("sentences: a formula, code, bold words, a link and brackets are never cut", sentencesOf("设 $f(x)=a.b + c。$ 成立。用 `a.b(). c` 调用。**注意。很重要。**看 [说明。](http://x.y/z. ) 和 [[笔记。名]]（见上。下同）。完。"),
    ["设 $f(x)=a.b + c。$ 成立。", "用 `a.b(). c` 调用。", "**注意。很重要。**", "看 [说明。](http://x.y/z. ) 和 [[笔记。名]]（见上。下同）。", "完。"]);
  eq("sentences: an ellipsis goes on; a semicolon in Chinese ends", sentencesOf("他想了想……然后说好；就这样... and so on. End."), ["他想了想……然后说好；", "就这样... and so on. ", "End."]);
  eq("sentences: a footnote mark stays with its sentence; a line break inside a paragraph too", sentencesOf("第一句。[^1]第二句\n接着写。\n"), ["第一句。[^1]", "第二句\n接着写。\n"]);
  eq("sentences: money and an apostrophe do not open anything", sentencesOf("It costs $5. That's fine. He said \"no. never.\" Then left."), ["It costs $5. ", "That's fine. ", "He said \"no. never.\" ", "Then left."]);
  eq("sentences: bold or bracketed words with a stop of their own are a sentence; without one they belong to theirs", sentencesOf("**Note.** this goes on. **Done.** Next one. (See above.) Last (as said) one."), ["**Note.** this goes on. ", "**Done.** ", "Next one. ", "(See above.) ", "Last (as said) one."]);
  eq("sentences: nothing to cut → the paragraph as it is", [sentencesOf("没有句号的一行"), sentencesOf("")], [["没有句号的一行"], []]);

  // Items
  const A = "## 结论\n\n先说结论。再说原因。\n\n$$\nE = mc^2. \n$$\n\n| a | b |\n| - | - |\n| 1. | 2。 |\n\n- 第一条。还有半句\n  - 子项。\n- 第二条\n\n```js\nconst a = 1. ;\n\n// 。\n```\n\n> 引用。两句。\n\n最后一句。";
  const it = pickItems(A);
  eq("items: a heading, two sentences, a formula, a table, two list items, a code block, a quote, the last sentence", it.map(x => [x.src.trim().split("\n")[0], x.para, x.whole]),
    [["## 结论", 0, true], ["先说结论。", 1, false], ["再说原因。", 1, false], ["$$", 2, true], ["| a | b |", 3, true], ["- 第一条。还有半句", 4, true], ["- 第二条", 4, true], ["```js", 5, true], ["> 引用。两句。", 6, true], ["最后一句。", 7, false]]);
  eq("items: together they are the answer again", it.map(x => x.src).join(""), A);
  eq("items: a code block keeps its empty line; a nested item stays under its item", [it[7].src.includes("\n\n// 。"), it[5].src], [true, "- 第一条。还有半句\n  - 子项。\n"]);
  eq("items: text right above a list or a table (no empty line) is its own paragraph", pickItems("有三点：\n- 甲\n- 乙\n\n说明如下。\n| a |\n| - |").map(x => [x.src.trim().split("\n")[0], x.para]), [["有三点：", 0], ["- 甲", 1], ["- 乙", 1], ["说明如下。", 2], ["| a |", 3]]);
  eq("items: a numbered list with empty lines between its items is still one list", pickItems("1. 甲\n\n2. 乙\n\n   续\n\n尾。").map(x => [x.src.trim(), x.para]), [["1. 甲", 0], ["2. 乙\n\n   续", 0], ["尾。", 1]]);
  eq("items: empty or only empty lines → nothing; empty lines at the start go with the first item", [pickItems(""), pickItems("\n\n").length, pickItems("\n\n好。").map(x => x.src)], [[], 0, ["\n\n好。"]]);

  // Made-up answers: any mix of parts cuts back into the same answer, blocks whole, sentences counted
  const sents = ["结论是可以。", "It is faster. ", "设 $a.b=1$ 成立。", "见 `x.y()`。", "约 3.14 倍！", "Why? ", "**先看这点。**", "e.g. this one stays. ", "（见上。）对吗？"];
  const blocks = ["$$\nx = 1.\n$$", "| k | v |\n| - | - |\n| a. | b。 |", "```\nprint('a. b')\n```", "> 一句引用。", "### 小标题", "- 一。\n- 二。\n  - 二点一。", "---"];
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  let same = 0, counted = 0, whole = 0;
  const N = 300;
  for (let c = 0; c < N; c++) {
    const parts: string[] = [];
    let want = 0, wholes = 0;
    for (let p = 0, np = 1 + rnd(5); p < np; p++) {
      if (rnd(3) === 0) { const b = blocks[rnd(blocks.length)]; parts.push(b); wholes += b.startsWith("- ") ? 2 : 1; want += b.startsWith("- ") ? 2 : 1; }
      else { let para = ""; for (let s = 0, ns = 1 + rnd(4); s < ns; s++) { const one = sents[rnd(sents.length)]; para += one; want += one.startsWith("（") ? 2 : 1; } parts.push(para.trimEnd()); }
    }
    const answer = parts.join("\n\n"), items = pickItems(answer);
    if (items.map(x => x.src).join("") === answer) same++;
    if (items.length === want) counted++;
    if (items.filter(x => x.whole).length === wholes && items.every(x => !x.whole || blocks.some(b => b.includes(x.src.trim())))) whole++;
    if (joinPicked(items, items.map((_, k) => k)) !== answer.trim()) same--;
  }
  eq(`made-up answers (${N}): the items are the answer again, and keeping all of them gives it back`, same, N);
  eq(`made-up answers (${N}): one item per sentence and per block`, counted, N);
  eq(`made-up answers (${N}): a formula, table, code block, quote, heading or list item is never cut`, whole, N);

  // The light
  const B = pickItems("一。二。三。\n\n$$\nx\n$$\n\n四。五。");
  eq("light: ↑ ↓ go one item; past the ends they say so", [pickStep(B, 1, "up"), pickStep(B, 1, "down"), pickStep(B, 0, "up"), pickStep(B, 5, "down")], [0, 2, -1, 6]);
  eq("light: ← to the start of this paragraph, then of the one before; never out", [pickStep(B, 2, "left"), pickStep(B, 4, "left"), pickStep(B, 3, "left"), pickStep(B, 0, "left")], [0, 3, 0, 0]);
  eq("light: → to the start of the next paragraph; in the last one, to the last item", [pickStep(B, 0, "right"), pickStep(B, 3, "right"), pickStep(B, 4, "right"), pickStep(B, 5, "right")], [3, 4, 5, 5]);

  // Keeping
  let s: Picking = { at: 1, picked: new Set() };
  s = pickToggle(s);
  eq("keep: Space keeps the lit one and stays there", [s.at, [...s.picked]], [1, [1]]);
  s = pickTo(s, 4);
  eq("keep: moving the light loses nothing", [s.at, [...s.picked]], [4, [1]]);
  s = pickExtend(pickExtend(s, 5), 3);
  eq("keep: Shift stretches from where it began, on top of what was kept; back the other way it follows", [s.at, [...s.picked].sort()], [3, [1, 3, 4]]);
  s = pickToggle(pickTo(s, 1));
  eq("keep: Space on a kept one lets it go", [...s.picked].sort(), [3, 4]);
  eq("keep: all, then none", [[...pickAll(B, s).picked].length, [...pickAll(B, pickAll(B, s)).picked].length], [6, 0]);

  // What goes into the note
  eq("put in: in the order of the answer, whatever the order of keeping", joinPicked(B, [4, 0]), "一。\n\n四。");
  eq("put in: neighbours stay together as they were; a block gets its own paragraph", [joinPicked(B, [0, 1]), joinPicked(B, [2, 3]), joinPicked(B, [0, 2])], ["一。二。", "三。\n\n$$\nx\n$$", "一。三。"]);
  const E = pickItems("One. Two. Three.\n\n- a\n- b\n- c");
  eq("put in: Latin sentences that were apart get a space; list items apart get a line each", [joinPicked(E, [0, 2]), joinPicked(E, [3, 5]), joinPicked(E, [1, 4])], ["One. Three.", "- a\n- c", "Two.\n\n- b"]);
  eq("put in: nothing kept → the lit item alone", [pickedText(B, { at: 3, picked: new Set() }), pickedText(B, { at: 3, picked: new Set([0]) })], ["$$\nx\n$$", "一。"]);

  // What the box remembers: per discussion and per answer, also after you left the answers
  const ans = "一。二。三。";
  eq("remembered: at first the light is on the last sentence and nothing is kept", [pickingOf(901, ans).at, keptCount(901, ans)], [2, 0]);
  setPicking(901, ans, { at: 1, picked: new Set([0, 1]) });
  eq("remembered: the place and what is kept, for this answer of this discussion only", [pickingOf(901, ans).at, keptCount(901, ans), keptCount(902, ans), keptCount(901, "别的回答。")], [1, 2, 0, 0]);
  clearKept(901, ans);
  eq("remembered: once it went into the note nothing is kept any more; the light stays", [pickingOf(901, ans).at, keptCount(901, ans)], [1, 0]);
  for (let t = 0; t < 60; t++) setPicking(2000 + t, ans, { at: 0, picked: new Set([0]) });
  eq("remembered: not for ever (the oldest discussions are let go)", [keptCount(901, ans), keptCount(2059, ans)], [0, 1]);

  eq("drawn alone: a sentence that begins like a list, a heading or a quote stays a sentence", ["3. 所以成立。", "2) then", "- 5 度以下。", "# 号开头", "> 大于号", "1.5 倍。", "普通句子。"].map(plainStart), ["3\\. 所以成立。", "2\\) then", "\\- 5 度以下。", "\\# 号开头", "\\> 大于号", "1.5 倍。", "普通句子。"]);

  // Search
  eq("find: the next item with the words, around the end; back with Shift; none → -1", [pickFind(E, "b", 0), pickFind(E, "ONE", 1), pickFind(E, "t", 1, true), pickFind(E, "t", 0, true), pickFind(E, "zzz", 0), pickFind(E, " ", 0)], [4, 0, 1, 2, -1, -1]);
}

// ←→ light a whole paragraph; ↑↓ go back to sentences (user, 12-18)
{
  const items = pickItems("一。二。三。\n\n四。五。\n\n六。");
  let s: import("../src/tasks/pick").Picking = { at: 1, picked: new Set() };
  const m = (d: "up" | "down" | "left" | "right") => { const to = pickMove(items, s, d); if (typeof to !== "number") s = to; return to; };
  eq("para: the paragraphs", [paraOf(items, 0), paraOf(items, 3), paraOf(items, 5)], [[0, 1, 2], [3, 4], [5]]);
  m("right");
  eq("para: the first → lights the paragraph the light is in, all of it", [s.whole, litOf(items, s)], [true, [0, 1, 2]]);
  m("right");
  eq("para: the next → the paragraph after", litOf(items, s), [3, 4]);
  eq("para: Enter with nothing kept puts the whole paragraph in", text2(items, s), "四。五。");
  s = toggle2(s, items);
  eq("para: Space keeps all of it; again lets all of it go", [[...s.picked], [...toggle2(s, items).picked]], [[3, 4], []]);
  m("up");
  eq("para: ↑ from a lit paragraph → its last sentence, sentences again", [s.whole ?? false, s.at], [false, 4]);
  m("left"); m("down");
  eq("para: ↓ from a lit paragraph → its first sentence", [s.whole ?? false, s.at], [false, 3]);
  m("left"); m("left"); m("left"); m("left");
  eq("para: ← never leaves the answer", litOf(items, s), [0, 1, 2]);
  s = { at: 5, picked: new Set() };
  eq("para: ↓ past the last item leaves the answer; → stays in it", [pickMove(items, s, "down"), (m("right"), m("right"), litOf(items, s))], [6, [5]]);
}
{
  const { pickTake } = await import("../src/tasks/pick");
  const items = pickItems("One. Two. Three.\n\nFour. Five.");
  let s: Picking = { at: 0, picked: new Set() };
  s = pickTake(items, s, true);
  eq("Enter: the lit one is kept, the light goes on", [[...s.picked], s.at], [[0], 1]);
  s = pickTake(items, s, false);
  eq("Shift+Enter: skipped, nothing kept, the light goes on", [[...s.picked], s.at], [[0], 2]);
  s = pickTake(items, { at: 3, picked: s.picked, whole: true }, true);
  eq("Enter on a lit paragraph: all of it kept; at the end the light stays", [[...s.picked].sort(), s.at], [[0, 3, 4], 3]);
  s = pickTake(items, { at: 0, picked: s.picked }, false);
  eq("Shift+Enter on a kept one lets it go", [...s.picked].sort(), [3, 4]);
}
