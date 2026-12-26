// AI tasks end to end (0.5.0): the real task service, gray-text field, key handlers and editor watch, with the AI
// answered by hand. The three promises: writing is never blocked, nothing goes into the note by itself, and every
// answer you take is undone in one step.
import { eq } from "./harness";
import { taskDecorations, markLabel } from "../src/editor/task-view";
import { Decoration } from "@codemirror/view";
import { talkStatus } from "../src/editor/talk-block";
import { setup, tick } from "./task-kit";

await (async () => {
  // The whole way: send, walk away and keep writing, come back, take it, undo it
  {
    const { tasks, sent, editor, taken } = setup();
    const start = "# 机器学习\n\n\n\n这里接着写", req = ";;常见损失函数对照表";
    const from = 8, to = from + req.length;
    const e = editor(start, from);
    e.type(req);
    const doc = e.doc;
    eq("flow: the request says Tab lets AI write it", e.ghost?.id, "ask");
    eq("flow: Tab sends it", e.tab(), true);
    eq("flow: one request, as a quick task that may run next to another", [sent.length, sent[0].how.kind, sent[0].how.parallel, sent[0].how.effort], [1, "quick", true, "low"]);
    eq("flow: the note itself is unchanged, the request is marked", [e.doc, e.marks.length, e.marks[0].from, e.marks[0].to], [doc, 1, from, to]);
    eq("flow: at the cursor it says AI is writing", [e.ghost?.id, e.ghost?.task !== undefined], ["task-run", true]);
    eq("flow: Tab while it writes does nothing to the note", [e.tab(), e.doc], [true, doc]);
    // walk away and write: nothing in the way
    e.moveTo(e.doc.length);
    eq("flow: cursor elsewhere → no gray text of the task, a mark at its line instead", [e.ghost, e.decos()], [null, ["生成中"]]);
    e.type("，不用等它。");
    eq("flow: typing elsewhere goes in as typed", e.doc.endsWith("这里接着写，不用等它。"), true);
    e.moveTo(0); e.type("x");
    eq("flow: text added above: the mark follows its request", e.doc.slice(e.marks[0].from, e.marks[0].to), req);
    const before = e.doc;
    sent[0].how.onPartial?.("| 损失函数 |");
    const n = e.v.dispatches;
    sent[0].ok("| 损失函数 | 公式 |\n| --- | --- |\n| 均方误差 | $\\frac{1}{n}\\sum (y-\\hat y)^2$ |");
    await tick();
    eq("flow: the answer came: the note is still untouched", [e.doc, tasks.board.list()[0].state], [before, "ready"]);
    eq("flow: the mark says ready", e.decos(), ["✓ 已就绪"]);
    eq("flow: one redraw for the state change", e.v.dispatches - n, 1);
    // come back
    e.moveTo(e.marks[0].to);
    eq("flow: cursor back on the request → the answer as gray text, with a preview", [e.ghost?.id, e.ghost?.insert.includes("均方误差"), !!e.ghost?.preview, e.decos()], ["task", true, true, []]);
    eq("flow: the preview shows the answer in place of the whole request", e.ghost?.preview?.md?.includes(";;"), false);
    eq("flow: Tab takes it", e.tab(), true);
    eq("flow: the request is replaced by the answer", [e.doc.includes(";;"), e.doc.includes("| 均方误差 |"), e.doc.startsWith("x# 机器学习"), e.doc.endsWith("不用等它。")], [false, true, true, true]);
    eq("flow: the task is done", [tasks.board.size, e.marks.length, taken[0]?.aiKind, taken[0]?.learnAs?.intent], [0, 0, "quick", "常见损失函数对照表"]);
    await tick();
    eq("flow: one undo gives the request back", [e.undo(), e.doc], [true, before]);
  }
  // Esc: closes a finished answer (it stays ready), cancels one that is not finished
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;三阶矩阵");
    tasks.send(e.view, 0, "三阶矩阵");
    sent[0].ok("$$M$$"); await tick();
    eq("esc: ready and open", e.ghost?.id, "task");
    eq("esc: closes the preview, the task stays ready", [e.esc(), e.ghost, tasks.board.list()[0]?.state, e.decos()], [true, null, "ready", ["✓ 已就绪"]]);
    eq("esc: Tab opens it again (it does not take it unseen)", [e.tab(), e.ghost?.id, e.doc], [true, "task", ";;三阶矩阵"]);
    e.esc(); e.moveTo(0);
    e.moveTo(3);
    eq("esc: coming back to it opens it too", e.ghost?.id, "task");
    const f = editor(";;矩阵求逆");
    tasks.send(f.view, 0, "矩阵求逆");
    eq("esc: while it writes → cancelled, the request itself stops", [f.esc(), sent[1].stopped, tasks.board.size, f.marks.length, f.ghost, f.doc], [true, 1, 1, 0, null, ";;矩阵求逆"]);
    sent[1].ok("late"); await tick();
    eq("esc: a late answer changes nothing", [f.doc, f.ghost, tasks.board.size], [";;矩阵求逆", null, 1]);
  }
  // Deleting or changing the request cancels its task; text you changed is never overwritten
  {
    const { tasks, sent, editor } = setup();
    const e = editor("前面\n;;三阶矩阵\n后面", 10);
    tasks.send(e.view, 3, "三阶矩阵");
    e.moveTo(0);
    e.v.dispatch({ changes: { from: 3, to: 10 } }); // the request line deleted
    await tick();
    eq("delete: the task is cancelled and its request stopped", [tasks.board.size, sent[0].stopped, e.marks.length], [0, 1, 0]);
    const f = editor(";;三阶矩阵");
    tasks.send(f.view, 0, "三阶矩阵");
    sent[1].ok("$$M$$"); await tick();
    f.type("的逆"); // you wrote on: it is another request now
    await tick();
    eq("change: writing on at the request ends the old task, even a finished one", [tasks.board.size, f.doc, f.ghost?.task], [0, ";;三阶矩阵的逆", undefined]);
    eq("change: the request shows as a new one to send", f.ghost?.id, "ask");
  }
  // Failed: said at the request, Tab tries this one again
  {
    const { tasks, sent, editor, failures } = setup();
    const e = editor(";;三阶矩阵");
    tasks.send(e.view, 0, "三阶矩阵");
    sent[0].no(new Error("timeout")); await tick();
    eq("failed: said at the cursor, with what Tab does", [e.ghost?.id, /40/.test(e.ghost?.hint ?? ""), /Tab/.test(e.ghost?.hint ?? ""), e.doc], ["task-error", true, true, ";;三阶矩阵"]);
    e.moveTo(0);
    eq("failed: the mark says so", e.decos(), ["⚠ 没写成"]);
    e.moveTo(3);
    eq("failed: Tab asks again", [e.tab(), sent.length, e.ghost?.id], [true, 2, "task-run"]);
    sent[1].ok("$$M$$"); await tick();
    eq("failed: the second try answers", e.ghost?.id, "task");
    const f = editor(";;矩阵求逆");
    tasks.send(f.view, 0, "矩阵求逆");
    sent[2].no(new Error("NOT_SIGNED_IN")); await tick();
    eq("failed: a problem the settings can fix is reported for the ⚠", failures(), ["timeout", "NOT_SIGNED_IN"]);
    eq("failed: Esc drops the failed task", [f.esc(), tasks.board.list().length], [true, 1]);
  }
  // Three at once (three discussions: an empty line between them): two run, the third waits in line and starts
  // when a place is free
  {
    const { tasks, sent, editor } = setup();
    const doc = ";;泰勒展开\n\n;;三角函数表\n\n;;三阶矩阵";
    const e = editor(doc, 6);
    tasks.send(e.view, 0, "泰勒展开");
    e.moveTo(15); tasks.send(e.view, 8, "三角函数表");
    e.moveTo(23); tasks.send(e.view, 17, "三阶矩阵");
    eq("queue: two sent, the third waits", [sent.length, e.ghost?.id, /排队/.test(e.ghost?.hint ?? "")], [2, "task-queue", true]);
    e.moveTo(0);
    eq("queue: every request has its own mark", e.decos(), ["生成中", "生成中", "排队中"]);
    sent[1].ok("| a | b |\n| - | - |"); await tick();
    eq("queue: a place is free → the third is sent", [sent.length, e.decos()], [3, ["生成中", "✓ 已就绪", "生成中"]]);
    sent[0].ok("$e^x$"); sent[2].ok("$$M$$"); await tick();
    // take them in any order: each answer goes to its own request
    e.moveTo(e.marks[2].to); e.tab();
    e.moveTo(e.marks[0].to); e.tab();
    eq("queue: each answer lands at its own request", e.doc, "$e^x$\n\n;;三角函数表\n\n$$M$$");
    e.moveTo(e.marks[0].to); e.tab();
    eq("queue: all taken", [e.doc, tasks.board.size], ["$e^x$\n\n| a | b |\n| - | - |\n\n$$M$$", 0]);
  }
  // ";;;": deep. Sent only by Tab, with the note around it, more time, harder thinking, its own model if you chose one
  {
    const { tasks, sent, editor, s } = setup();
    s.aiModelDeep = "opus";
    const doc = "# 机器学习\n\n梯度下降的更新是 $w \\leftarrow w - \\eta \\nabla L$。\n\n;;;分析梯度下降算法的收敛条件\n\n后面的笔记";
    const from = doc.indexOf(";;;"), to = from + ";;;分析梯度下降算法的收敛条件".length;
    const e = editor(doc, to);
    e.v.dispatch({ changes: { from: to - 1, to, insert: "件" }, selection: { anchor: to }, userEvent: "input.type" });
    eq("deep: the request says what Tab does", [e.ghost?.id, /按 Tab 问 AI/.test(e.ghost?.hint ?? "")], ["ask-deep", true]);
    eq("deep: Tab sends it", [e.tab(), sent.length], [true, 1]);
    const how = sent[0].how;
    eq("deep: thinks harder, may run long while it writes (stopped when quiet), its own model", [how.kind, how.effort, how.timeoutMs, how.model, how.parallel], ["deep", "high", 600000, "opus", true]);
    eq("deep: the note around it goes along, the place is marked, the request is not repeated in it", [sent[0].prompt.includes("梯度下降的更新是"), sent[0].prompt.includes("⟨HERE⟩\n\n后面的笔记"), sent[0].prompt.split("分析梯度下降算法的收敛条件").length], [true, true, 2]);
    eq("deep: the whole request with its three signs is marked", e.doc.slice(e.marks[0].from, e.marks[0].to), ";;;分析梯度下降算法的收敛条件");
    e.fold(); e.moveTo(e.v.state.selection.main.head);
    eq("deep: box folded, at the request: one short line, never the old gray text", [e.ghost?.id, e.ghost?.hint, e.ghost?.insert], ["task-fold", "AI 在想 · Tab 打开", ""]);
    e.moveTo(0);
    eq("deep: away from it, the mark at the end of its line counts the seconds (its folded line shows only at it)", [/^正在想 · \d+s$/.test(talkStatus(tasks.desk.view(tasks.board.list()[0].talk))), e.decos().map(x => x.replace(/\d+s$/, "Ns"))], [true, ["分析中 Ns"]]);
    sent[0].ok("**收敛条件**\n\n$$\n0 < \\eta < \\frac{2}{L}\n$$"); await tick();
    e.moveTo(e.marks[0].to);
    eq("deep: ready, folded: the line says so, nothing gray to take", [e.ghost?.id, e.ghost?.hint, e.ghost?.preview], ["task-fold", "讨论好了 · Tab 打开", undefined]);
    eq("deep: Tab opens the box first, nothing goes in unseen", [e.tab(), e.ghost?.id, e.doc.includes(";;;")], [true, "task-box", true]);
    e.tab();
    eq("deep: taken in place of the request, the rest of the note as it was", [e.doc.includes(";;;"), e.doc.includes("\\frac{2}{L}"), e.doc.endsWith("后面的笔记"), tasks.board.size], [false, true, true, 0]);
    // one deep at a time, a quick one still goes (three discussions: an empty line between them)
    const f = editor(";;;证明一\n\n;;;证明二\n\n;;三阶矩阵", 6);
    tasks.send(f.view, 0, "证明一", true);
    f.moveTo(14); tasks.send(f.view, 8, "证明二", true);
    f.moveTo(22); tasks.send(f.view, 16, "三阶矩阵");
    f.moveTo(0);
    eq("deep: the second deep waits, the quick one runs", [tasks.board.list().filter(t => t.mode === "deep").map(t => talkStatus(tasks.desk.view(t.talk)).replace(/ · \d+s$/, "")), f.decos(), sent.slice(1).map(x => x.how.kind)], [["正在想", "排队中"], ["排队中", "生成中"], ["deep", "quick"]]);
    eq("deep: a deep request has no model of its own unless you chose one", (s.aiModelDeep = null, tasks.send(editor(";;;x y", 6).view, 0, "x y", true), sent.length), 3);
  }
  // Another note: the task goes on; when its note is opened again the request is found by its text
  {
    const { tasks, sent, editor, paths } = setup();
    const doc = "# 高等数学\n;;泰勒展开公式\n正文";
    const from = doc.indexOf(";;"), to = from + ";;泰勒展开公式".length;
    const a = editor(doc, to, "math.md");
    tasks.send(a.view, from, "泰勒展开公式");
    a.watch.destroy(); // you opened another note in this tab
    const b = editor("别的笔记", 4, "other.md");
    await tick();
    b.type("，接着写");
    sent[0].ok("$$e^x=\\sum_{n=0}^{\\infty}\\frac{x^n}{n!}$$"); await tick();
    eq("cross-note: the task finished while its note was closed", [tasks.board.list()[0].state, b.doc, b.marks.length], ["ready", "别的笔记，接着写", 0]);
    const a2 = editor("新加的一行\n" + doc, 0, "math.md"); // the note again (it changed a little meanwhile)
    await tick();
    eq("cross-note: its request is found again", [a2.marks.length, a2.doc.slice(a2.marks[0]?.from, a2.marks[0]?.to), a2.decos()], [1, ";;泰勒展开公式", ["✓ 已就绪"]]);
    a2.moveTo(a2.marks[0].to); a2.tab();
    eq("cross-note: and its answer is taken there", a2.doc.includes("\\frac{x^n}{n!}") && !a2.doc.includes(";;"), true);
    // the request is gone from the note: the task ends, nothing is put anywhere
    const c = editor(";;三阶矩阵", 6, "c.md");
    tasks.send(c.view, 0, "三阶矩阵");
    c.watch.destroy();
    const c2 = editor("这一行被改掉了", 0, "c.md");
    await tick();
    // (0.5.0 user review) changed while closed: never put anywhere, but the request goes on and its answer is kept
    eq("cross-note: request not in the note any more → no place, nothing put there, the request goes on", [c2.marks.length, sent[1].stopped, c2.doc, /还在写/.test(c2.ghost?.hint ?? "")], [0, 0, "这一行被改掉了", true]);
    sent[1].ok("$$M$$"); await tick(); await tick();
    eq("cross-note: once ready its answer is kept, the task is gone", [tasks.board.size, tasks.kept.all()[0]?.answer], [0, "$$M$$"]);
    // the same tab shows another note (the whole text is swapped): not a cancel
    const d = editor(";;三阶矩阵", 6, "d.md");
    tasks.send(d.view, 0, "三阶矩阵");
    paths.set(d.v.key, "e.md"); // Obsidian already says which note this tab shows now
    d.v.dispatch({ changes: { from: 0, to: d.doc.length, insert: "另一篇笔记的内容" } });
    await tick();
    eq("cross-note: swapping the text for another note keeps the task", [tasks.board.size, d.marks.length], [1, 0]);
  }
  // Renamed and deleted notes
  {
    const { tasks, sent, editor } = setup();
    const a = editor(";;三阶矩阵", 6, "old.md");
    tasks.send(a.view, 0, "三阶矩阵");
    tasks.renamed("old.md", "new.md");
    eq("rename: the task goes with its note", tasks.board.list()[0].note, "new.md");
    tasks.deleted("new.md");
    eq("delete note: its tasks end", [tasks.board.size, sent[0].stopped], [0, 1]);
  }
  // No tasks: nothing is drawn, nothing is worked out; while one writes elsewhere, the editor is not asked to redraw
  {
    const { tasks, sent, editor } = setup();
    const e = editor("普通的笔记\n;;三阶矩阵", 0);
    eq("idle: no tasks → no decorations at all, no gray text", [taskDecorations(e.marks, undefined, id => tasks.board.get(id)) === Decoration.none, tasks.ghost(e.v.state)], [true, null]);
    e.moveTo(e.doc.length);
    tasks.send(e.view, 6, "三阶矩阵");
    e.moveTo(0);
    const n = e.v.dispatches;
    for (let i = 0; i < 5; i++) { sent[0].how.onPartial?.("$$" + "x".repeat(i)); await new Promise(r => setTimeout(r, 130)); }
    eq("idle: the answer so far growing redraws nothing while the cursor is elsewhere", e.v.dispatches, n);
    e.moveTo(e.doc.length);
    sent[0].how.onPartial?.("$$\\begin{pmatrix} a");
    eq("idle: under the cursor it shows as it is written", [e.ghost?.id, e.ghost?.insert], ["task-run", "$$\\begin{pmatrix} a"]);
    tasks.stop();
    eq("plugin off: every request stopped, nothing left", [sent[0].stopped, tasks.board.size], [1, 0]);
  }
  // Marks in words
  {
    eq("mark: words", [markLabel({ state: "queued", mode: "quick", startedAt: 0 }), markLabel({ state: "running", mode: "quick", startedAt: 0 }), markLabel({ state: "running", mode: "deep", startedAt: 1000 }, 33000), markLabel({ state: "ready", mode: "deep", startedAt: 0 }), markLabel({ state: "failed", mode: "quick", startedAt: 0 })],
      ["排队中", "生成中", "分析中 32s", "✓ 已就绪", "⚠ 没写成"]);
  }
})();
