// 0.5.2 P2: the side-by-side panel's state (user's design 12-18). One discussion is in one place at a time.
import { eq } from "./harness";
import { EMPTY_PANEL, PANEL_COLS, PanelState, bring, closeOne, closePanel, columns, labelOf, minimize, numOf, openPanel, syncReady, talkOfNum, toggleZoom, whereIs } from "../src/editor/panel-state";

let p: PanelState = syncReady(EMPTY_PANEL, [11, 12, 13]);
eq("ready: three held, in the order they became ready; closed until asked", [p.order, p.open, columns(p)], [[11, 12, 13], false, []]);
eq("labels ① ② ③", [labelOf(p, 11), labelOf(p, 13), labelOf(p, 99)], ["①", "③", ""]);
p = openPanel(p);
eq("open: two side by side, the first is where the keys act; ③ is a chip", [columns(p), p.active, whereIs(p, 13)], [[11, 12], 11, "chip"]);
p = { ...p, active: 12 }; p = bring(p, 13);
eq("③ with both columns full (spec v0.9 T6): it takes the place of the column touched last (②), ① stays put", [columns(p), p.active, whereIs(p, 12), numOf(p, 13), numOf(p, 12)], [[11, 13], 13, "chip", "3", "2"]);
p = bring(p, 12);
eq("② back: it takes ③'s place, ③ is a chip", [columns(p), whereIs(p, 13)], [[11, 12], "chip"]);
p = minimize(p, 11);
eq("—: ① folds to a chip, the keys go to the column left", [whereIs(p, 11), columns(p), p.active], ["chip", [12], 12]);
p = bring(p, 13);
eq("a free column: ③ comes in beside ②", columns(p), [12, 13]);
eq("F: ③ alone, the whole panel wide; again → side by side", [columns(toggleZoom(p, 13)), columns(toggleZoom(toggleZoom(p, 13), 13))], [[13], [12, 13]]);
eq("cursor back at ①'s request: ① is open in place, never also in the panel", [whereIs(p, 11, [11]), columns(bring(p, 11, [11]), [11]).includes(11)], ["inline", false]);
p = bring(p, 11);
eq("① back: in place of ③ (touched last); cursor at ② in place → the panel keeps ①", [columns(p), columns(p, [12]), whereIs(p, 12, [12])], [[12, 11], [11], "inline"]);
eq("cursor leaves ②: it is back in the panel (as a column or a chip)", ["column", "chip"].includes(whereIs(p, 12, [])), true);
p = closeOne(p, 13);
eq("✕: ③ leaves the panel (its answer stays in the note)", [[...p.order].sort(), whereIs(p, 13)], [[11, 12], "none"]);
p = syncReady(p, [12]);
eq("① taken into the note: it leaves; only ② → it fills the panel", [p.order, columns(p)], [[12], [12]]);
p = syncReady(p, []);
eq("nothing ready any more: the panel closes", [p.open, columns(p)], [false, []]);
{ const q = syncReady(openPanel(syncReady(EMPTY_PANEL, [1])), [1, 2]);
  eq("open: a new answer comes in as a chip, the column you read stays alone (spec v0.9 T6)", [columns(q), whereIs(q, 2)], [[1], "chip"]); }
eq("closed: new answers are simply held", syncReady(syncReady(EMPTY_PANEL, [1]), [1, 2]).min, []);
eq("Esc on the panel closes it, the discussions stay", closePanel(openPanel(syncReady(EMPTY_PANEL, [1]))).order, [1]);

// Many random steps: every discussion is always in exactly one place, never two columns of the same, at most two
{
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  let s: PanelState = EMPTY_PANEL, bad = "";
  const all = [1, 2, 3, 4, 5];
  for (let i = 0; i < 4000 && !bad; i++) {
    const inline = rnd(3) ? [] : [all[rnd(5)]];
    const t = all[rnd(5)];
    const step = rnd(9);
    s = step === 0 ? syncReady(s, all.filter(() => rnd(3) > 0)) : step === 1 ? openPanel(s, inline) : step === 2 ? bring(s, t, inline) : step === 3 ? minimize(s, t, inline)
      : step === 4 ? closeOne(s, t, inline) : step === 5 ? toggleZoom(s, t) : step === 6 ? (s.order.length ? { ...s, active: s.order[rnd(s.order.length)] } : s) : step === 7 ? closePanel(s) : syncReady(s, [...s.order, t]);
    const cols = columns(s, inline);
    if (cols.length > PANEL_COLS || new Set(cols).size !== cols.length) bad = `step ${i}: columns ${JSON.stringify(cols)}`;
    for (const x of all) {
      const places = [inline.includes(x), cols.includes(x), s.order.includes(x) && !cols.includes(x) && !inline.includes(x)].filter(Boolean).length;
      if (places > 1) bad = `step ${i}: ${x} in ${places} places`;
    }
    if (cols.some(c => inline.includes(c) || s.min.includes(c) && s.zoom !== c)) bad = `step ${i}: a column that is in place or folded`;
    if (s.open && !s.order.length) bad = `step ${i}: open with nothing`;
    if (s.active !== null && !s.order.includes(s.active)) bad = `step ${i}: active not held`;
  }
  eq("4000 random steps: one place each, at most two columns", bad, "");
}

// P3: what the panel reads from the note
{
  const { EditorState } = await import("@codemirror/state");
  const { placeWords } = await import("../src/editor/panel-dom");
  const d = "# 一、上周进展\n\n第一段。\n\n完成了实验，结果不错。然后写了报告。\n\n$$a=b$$\n\n| a | b |\n\n# 三、下周计划\n\n";
  const st = EditorState.create({ doc: d }), after = (x: string) => d.indexOf(x) + x.length;
  eq("place: by what stands right before it (user 12-20: not \"paragraph 2\")", [placeWords(st, after("结果不错。")), placeWords(st, after("然后写了报告。")), placeWords(st, after("$$a=b$$")), placeWords(st, after("| a | b |") + 1), placeWords(st, d.length), placeWords(st, 0)],
    ["「完成了实验，结果…」那句", "「然后写了报告」那句", "公式下方", "表格下方", "「三、下周计划」标题下", "笔记开头"]);
  const { heightRange, clampHeight } = await import("../src/editor/panel-dom");
  const r = heightRange(800, 24);
  eq("height: at least about 4 lines, at most all but 3 lines of the note; a quarter to start (user 12-18)", [r.min, r.max, r.start, clampHeight(10, r), clampHeight(5000, r)], [186, 728, 200, 186, 728]);
  // Final design (user 12-18): the title says rounds only from 2, and what it does only while it does something
  const { colStatus, colsCss, clampSplit } = await import("../src/editor/panel-dom"), { panelKeys } = await import("../src/editor/key-table");
  eq("title: nothing for a plain ready one; 2 rounds; writing", [colStatus(1, ""), colStatus(2, ""), colStatus(1, "正在写 · 12s"), colStatus(3, "正在写 · 3s")], ["", "2 轮", "正在写 · 12s", "3 轮 · 正在写 · 3s"]);
  eq("the line between two columns: a quarter at least each; one column fills the panel", [clampSplit(0.1), clampSplit(0.9), clampSplit(NaN), colsCss(1, 0.6), colsCss(2, 0.6)], [0.25, 0.75, 0.5, "minmax(0, 1fr)", "minmax(0, 0.600fr) minmax(0, 0.400fr)"]);
  eq("? lists every key of the panel", [...new Set(panelKeys(true).flatMap(g => g.keys.map(k => k[0])))].filter(k => ["1–9", "Enter", "F", "X", "Esc", "Delete"].includes(k)).length, 6);
}
await (async () => {
  const { setup, tick } = await import("./task-kit");
  const { readyIn } = await import("../src/services/task-hosts");
  const { tasks, sent, editor } = setup();
  const e = editor("A\n;;;deep one\n\nB\n;;quick one", undefined, "n.md");
  e.moveTo(e.doc.indexOf("deep one") + 8);
  tasks.send(e.view, e.doc.indexOf(";;;"), "deep one", true);
  e.moveTo(e.doc.length);
  tasks.send(e.view, e.doc.indexOf(";;quick"), "quick one");
  eq("ready: nothing while AI works", readyIn(tasks, e.v.state).length, 0);
  sent[0].ok("Deep answer."); sent[1].ok("Quick."); await tick();
  eq("ready: a deep discussion waits for the panel; a quick gray answer does not", readyIn(tasks, e.v.state).map(i => i.request), ["deep one"]);
})();

// P4: putting an answer in from the panel: it goes to its own place; your cursor and what you see stay
await (async () => {
  const { setup, tick } = await import("./task-kit");
  const { tasks, sent, editor } = setup();
  const e = editor("# Two\n;;;formula please\n\n# Five\nI am writing here", undefined, "n.md");
  e.moveTo(e.doc.indexOf("please") + 6);
  tasks.send(e.view, e.doc.indexOf(";;;"), "formula please", true);
  sent[0].ok("$E = mc^2$"); await tick();
  e.moveTo(e.doc.length); // writing on in chapter five
  const talk = tasks.board.list()[0].talk, before = e.doc.length - e.v.state.selection.main.head;
  eq("panel insert: it goes to its own place", [tasks.put(e.view, talk), e.doc], [true, "# Two\n$E = mc^2$\n\n# Five\nI am writing here"]);
  eq("panel insert: the cursor stays at the very spot you were writing", e.doc.length - e.v.state.selection.main.head, before);
  e.undo();
  eq("panel insert: one undo takes it out again", e.doc, "# Two\n;;;formula please\n\n# Five\nI am writing here");
})();
await (async () => {
  const { setup, tick } = await import("./task-kit");
  const { tasks, sent, editor } = setup();
  const e = editor("A\n;;;here", undefined, "n.md");
  tasks.send(e.view, e.doc.indexOf(";;;"), "here", true);
  sent[0].ok("Answer."); await tick();
  tasks.put(e.view, tasks.board.list()[0].talk);
  eq("in place (cursor at the request): as before, the cursor ends after the answer", [e.doc, e.v.state.selection.main.head], ["A\nAnswer.", 9]);
})();

// Numbers stay put while the panel is open (user 12-18): ① leaving leaves ② as ②; a new one takes the next number
{
  let q = openPanel(syncReady(EMPTY_PANEL, [11, 12]));
  q = syncReady(q, [12]);
  eq("open: ① taken, ② is still ②", [numOf(q, 12), labelOf(q, 12)], ["2", "②"]);
  q = syncReady(q, [12, 13]);
  eq("open: a new one takes the next number", numOf(q, 13), "3");
  eq("number key 2 still means it, 1 means none", [talkOfNum(q, 2), talkOfNum(q, 1), talkOfNum(q, 3)], [12, undefined, 13]);
  q = closeOne(q, 12);
  eq("✕ keeps the others' numbers too", numOf(q, 13), "3");
  q = closePanel(q);
  eq("closed: 1, 2, 3… again", [numOf(q, 13), talkOfNum(q, 1)], ["1", 13]);
  const shut = syncReady(syncReady(EMPTY_PANEL, [1, 2]), [2, 3]);
  eq("closed panel: counted from 1", [numOf(shut, 2), numOf(shut, 3)], ["1", "2"]);
}
