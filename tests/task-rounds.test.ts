// 0.5.0, part two, end to end on the stand-in editor (tests/task-kit.ts): ";;" alone and going on writing, changes
// asked for on an answer with its versions, long answers taken piece by piece, and selected text changed by a
// request without ever losing it.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { piecesOf } from "../src/tasks/pieces";
import { effectiveKeys } from "../src/settings/keys";
import { backKey } from "../src/editor/task-keys";
import { MAX_REWRITE } from "../src/editor/sel-guard";

await (async () => {
  // ";;" alone says what it can do here; after text you wrote, Tab lets AI go on writing
  {
    const { tasks, sent, editor, taken } = setup();
    const e = editor("电机的转矩方程为");
    e.type(";"); e.type(";");
    eq("bare: after text → Tab goes on writing", [e.ghost?.id, /续写/.test(e.ghost?.hint ?? ""), e.ghost?.insert], ["ask-go", true, ""]);
    eq("bare: nothing is sent by typing ;;", sent.length, 0);
    eq("bare: Tab sends it", [e.tab(), sent.length, sent[0]?.how.kind, sent[0]?.how.effort], [true, 1, "quick", "low"]);
    eq("bare: the text before goes along with the place marked, the ;; itself does not", [sent[0].prompt.includes("电机的转矩方程为⟨HERE⟩"), sent[0].prompt.includes(";;")], [true, false]);
    eq("bare: the ;; is the request that is marked; the note is unchanged", [e.doc, e.doc.slice(e.marks[0].from, e.marks[0].to), e.ghost?.id], ["电机的转矩方程为;;", ";;", "task-run"]);
    sent[0].ok(" $T_e = \\frac{3}{2} p \\psi_f i_q$。"); await tick();
    eq("bare: the answer waits", [e.ghost?.id, e.doc], ["task", "电机的转矩方程为;;"]);
    e.tab();
    eq("bare: taken in place of the ;;", e.doc, "电机的转矩方程为$T_e = \\frac{3}{2} p \\psi_f i_q$。");
    eq("bare: what was written from the text around is not kept for later", [taken[0]?.aiKind, taken[0]?.learnAs], ["quick", undefined]);
    eq("bare: one undo", [e.undo(), e.doc], [true, "电机的转矩方程为;;"]);
    const b = editor("");
    b.type(";"); b.type(";");
    eq("bare: on an empty spot it asks what you want; Tab sends nothing and changes nothing", [b.ghost?.id, /描述/.test(b.ghost?.hint ?? ""), b.tab(), sent.length, b.doc], ["ask-here", true, true, 1, ";;"]);
    b.type(";");
    eq("bare: ;;; says deep analysis; Tab sends nothing yet", [b.ghost?.id, /深度分析/.test(b.ghost?.hint ?? ""), b.tab(), sent.length], ["ask-here", true, true, 1]);
    eq("bare: sending by hand with nothing asked is refused on an empty spot and for ;;;", [tasks.send(editor(";;").view, 0, ""), tasks.send(editor("正文;;;").view, 2, "", true)], [null, null]);
    const m = editor("$a+");
    m.type(";"); m.type(";");
    eq("bare: in a formula it asks for the formula", [m.ghost?.id, /公式/.test(m.ghost?.hint ?? "")], ["ask-here", true]);
    const p = editor("第一段。\n");
    p.type(";"); p.type(";");
    eq("bare: on the line under a paragraph Tab goes on too", p.ghost?.id, "ask-go");
    const w = editor("今天开了组会。\n\n;;把上面这段翻译成英文");
    w.type("。");
    eq("words: translating is a request like any other now", [w.ghost?.id, w.tab(), sent[1]?.prompt.includes("今天开了组会。")], ["ask", true, true]);
  }

  // A change asked for on an answer: the next version. Alt+[ / Alt+] step through them, Tab takes the one shown
  {
    const { tasks, sent, editor, s } = setup();
    const k = effectiveKeys(s.keys);
    const first = ";;均方误差公式", e = editor("# 损失函数\n\n" + first + "\n后文");
    const from = e.doc.indexOf(";;"), to = from + first.length;
    e.moveTo(to);
    tasks.send(e.view, from, "均方误差公式");
    sent[0].ok("$$\nL = \\frac{1}{n}\\sum (y - \\hat y)^2\n$$"); await tick();
    eq("round: the first answer", [e.ghost?.id, e.ghost?.taskUi?.versions], ["task", undefined]);
    e.type(";");
    eq("round: one ; after the request keeps the task, and says one more", [tasks.board.size, e.ghost?.id, e.marks[0].base, e.marks[0].to], [1, "task-change", to, to + 1]);
    e.type(";");
    eq("round: ;; on an answer → change the version you have", [e.ghost?.id, /继续修改上一版/.test(e.ghost?.hint ?? ""), !!e.ghost?.preview, e.tab(), sent.length], ["task-change", true, true, true, 1]);
    e.type("换成标幺值");
    eq("round: with words Tab will send; the answer stays in view", [e.ghost?.id, /Tab/.test(e.ghost?.hint ?? ""), e.ghost?.preview?.md?.includes("\\hat y")], ["task-change-go", true, true]);
    await new Promise(r => setTimeout(r, 30));
    eq("round: nothing is sent by typing", sent.length, 1);
    eq("round: Tab asks for the next version", [e.tab(), sent.length, sent[1].how.kind], [true, 2, "quick"]);
    eq("round: only the version on screen and the change go along", [sent[1].prompt.includes("\\hat y"), sent[1].prompt.includes("换成标幺值"), sent[1].prompt.includes("# 损失函数"), sent[1].prompt.includes("均方误差公式")], [true, true, false, false]);
    eq("round: what you typed is part of the request now", [e.doc.slice(e.marks[0].from, e.marks[0].to), e.marks[0].base, e.ghost?.id, /在改/.test(e.ghost?.hint ?? "")], [first + ";;换成标幺值", undefined, "task-run", true]);
    eq("round: Esc while it changes stops that change only, the answer is back", [e.esc(), sent[1].stopped, tasks.board.list()[0].state, e.ghost?.id, e.ghost?.insert.includes("\\hat y")], [true, 1, "ready", "task", true]);
    // a deep change on the same answer
    e.type(";;;详细解释每一步");
    eq("round: ;;; on an answer → a deep change", [e.ghost?.id, /仔细想/.test(e.ghost?.hint ?? "")], ["task-change-go", true]);
    e.tab();
    eq("round: deep → thinks harder, the note goes along", [sent[2].how.kind, sent[2].how.effort, sent[2].prompt.includes("# 损失函数"), sent[2].prompt.includes("⟨HERE⟩\n后文")], ["deep", "high", true, true]);
    e.moveTo(0);
    eq("round: its mark counts like a deep one", /^分析中 \d+s$/.test(e.decos()[0]), true);
    sent[2].ok("**均方误差**\n\n每一步：先求差，再平方，最后取平均。"); await tick();
    e.moveTo(e.marks[0].to);
    eq("round: two versions, the new one shows", [e.ghost?.id, e.ghost?.taskUi?.versions, /第 2\/2 版/.test(e.ghost?.hint ?? ""), e.ghost?.insert.startsWith("**均方误差**")], ["task", [2, 2], true, true]);
    eq("round: the version keys are said with the keys you have", e.ghost?.hint.includes("Alt"), true);
    eq("round: Alt+[ → the version before", [e.keydown(k.prev), e.ghost?.taskUi?.versions, e.ghost?.insert.includes("\\hat y")], [true, [1, 2], true]);
    eq("round: at the first version Alt+[ stays there (and is still taken over)", [e.keydown(k.prev), e.ghost?.taskUi?.versions], [true, [1, 2]]);
    eq("round: Alt+] → the version after", [e.keydown(k.next), e.ghost?.taskUi?.versions], [true, [2, 2]]);
    e.keydown(k.prev);
    const before = e.doc;
    eq("round: Tab takes the version shown, in place of everything you typed for it", [e.tab(), e.doc], [true, "# 损失函数\n\n$$\nL = \\frac{1}{n}\\sum (y - \\hat y)^2\n$$\n后文"]);
    eq("round: the task and its versions are let go", [tasks.board.size, e.marks.length], [0, 0]);
    eq("round: one undo", [e.undo(), e.doc], [true, before]);
    // a change that fails: the answer you had stays
    const f = editor(";;三阶矩阵");
    tasks.send(f.view, 0, "三阶矩阵");
    sent[3].ok("$$M$$"); await tick();
    f.type(";;写成行列式"); f.tab();
    sent[4].no(new Error("timeout")); await tick();
    eq("round: a change that fails leaves the answer you had, and says so", [tasks.board.list()[0].state, f.ghost?.id, f.ghost?.insert, /没改成/.test(f.ghost?.hint ?? "")], ["ready", "task", "$$M$$", true]);
    // typing something that is not a request after an answer still means: this is another request
    const g = editor(";;三阶矩阵");
    tasks.send(g.view, 0, "三阶矩阵");
    sent[5].ok("$$M$$"); await tick();
    g.type(";"); g.type("a"); await tick();
    eq("round: ;a after an answer is not a change: the task ends", [tasks.board.list().length, g.marks.length], [1, 0]);
    // an answer you closed: typing a change there opens it again (it is not taken for a new request)
    const c = editor("正文。\n;;三阶矩阵");
    tasks.send(c.view, 4, "三阶矩阵");
    sent[sent.length - 1].ok("$$M$$"); await tick();
    c.esc();
    c.type(";"); c.type(";");
    eq("round: ;; on an answer you closed is still a change to it", [c.ghost?.id, tasks.board.list().filter(t => t.request === "三阶矩阵" && t.state === "ready").length >= 1, c.marks.length], ["task-change", true, 1]);
    // leaving a change: Esc takes the typed change away, the answer shows again
    const h = editor(";;三阶矩阵");
    tasks.send(h.view, 0, "三阶矩阵");
    sent[sent.length - 1].ok("$$M$$"); await tick();
    h.type(";;写成");
    eq("round: Esc on a change being typed leaves the change", [h.esc(), h.doc, h.ghost?.id, h.marks[0].base], [true, ";;三阶矩阵", "task", undefined]);
  }

  // The keys are only taken over on an answer: elsewhere they do what they always did
  {
    const { editor, s, sent, tasks } = setup();
    const k = effectiveKeys(s.keys), back = backKey(k.word) ?? "";
    const e = editor("普通的一行");
    eq("keys: no task → the version keys, the piece key and the piece-back key are not taken", [e.keydown(k.next), e.keydown(k.prev), e.keydown(k.word), e.keydown(back), e.key("piece"), e.key("back"), e.key("prev")], [false, false, false, false, false, false, false]);
    e.type("\n;;三阶矩阵");
    tasks.send(e.view, 6, "三阶矩阵");
    eq("keys: while it still writes they are not taken either", [e.ghost?.id, e.keydown(k.next), e.keydown(k.word), e.keydown(back)], ["task-run", false, false, false]);
    sent[0].ok("$$M$$"); await tick();
    eq("keys: one version only → Alt+] is taken and does nothing; no piece taken → piece-back is the editor's", [e.keydown(k.next), e.ghost?.insert, e.keydown(back)], [true, "$$M$$", false]);
    eq("keys: the piece-back key is the word key turned round", [backKey("Ctrl-ArrowRight"), backKey("Alt-ArrowRight"), backKey("Shift-Enter")], ["Ctrl-ArrowLeft", "Alt-ArrowLeft", null]);
  }

  // A long answer, piece by piece
  {
    const answer = "## 梯度下降\n\n每一步沿负梯度方向走一小步。\n\n$$\nw \\leftarrow w - \\eta \\nabla L\n$$\n\n步长太大就会发散。";
    eq("pieces: paragraphs and formulas; a heading goes with the piece under it", piecesOf(answer), ["## 梯度下降\n\n每一步沿负梯度方向走一小步。\n\n", "$$\nw \\leftarrow w - \\eta \\nabla L\n$$\n\n", "步长太大就会发散。"]);
    eq("pieces: put together they are the answer", [piecesOf(answer).join("") === answer, piecesOf("一句话"), piecesOf("")], [true, ["一句话"], []]);
    eq("pieces: a code block or a formula with empty lines inside stays whole", [piecesOf("前\n\n```py\na = 1\n\nb = 2\n```\n\n后").length, piecesOf("$$\na\n\nb\n$$\n\n后").length, piecesOf("| a |\n| - |\n| 1 |\n\n- x\n- y").length], [3, 2, 2]);
    const { tasks, sent, editor, s, taken } = setup();
    const k = effectiveKeys(s.keys), back = backKey(k.word) ?? "";
    const start = "# 笔记\n\n;;;讲讲梯度下降\n\n后文";
    const open = async () => {
      const e = editor(start);
      const from = start.indexOf(";;;"), to = from + ";;;讲讲梯度下降".length;
      e.moveTo(to);
      tasks.send(e.view, from, "讲讲梯度下降", true);
      sent[sent.length - 1].ok(answer); await tick();
      return e;
    };
    const whole = "# 笔记\n\n" + answer + "\n\n后文";
    const e = await open();
    eq("pieces: three pieces, said in the hint; the first one is lit in the preview", [e.ghost?.taskUi?.pieces, /分 3 段/.test(e.ghost?.hint ?? ""), e.ghost?.preview?.md?.includes("每一步"), e.ghost?.preview?.rest?.startsWith("$$")], [3, true, true, true]);
    eq("pieces: Ctrl+→ takes the first piece only", [e.keydown(k.word), e.doc], [true, "# 笔记\n\n## 梯度下降\n\n每一步沿负梯度方向走一小步。\n\n;;;讲讲梯度下降\n\n后文"]);
    eq("pieces: the rest is the answer now, the request is still there with its mark", [e.ghost?.id, e.ghost?.insert.startsWith("$$"), e.ghost?.taskUi, e.marks[0].took?.length, e.doc.slice(e.marks[0].from, e.marks[0].to)], ["task", true, { versions: undefined, pieces: 2, took: 1 }, 1, ";;;讲讲梯度下降"]);
    eq("pieces: the hint says how to take the last one back", /撤回上一段/.test(e.ghost?.hint ?? ""), true);
    e.keydown(k.word);
    eq("pieces: the second piece", [e.marks[0].took?.length, e.ghost?.taskUi?.pieces, e.ghost?.insert], [2, 1, "步长太大就会发散。"]);
    eq("pieces: the last piece goes like Tab: the note is exactly the answer taken at once", [e.keydown(k.word), e.doc, tasks.board.size, taken.length], [true, whole, 0, 1]);
    // Tab after one piece takes all the rest
    const t = await open();
    t.key("piece");
    eq("pieces: Tab takes all that is left", [t.tab(), t.doc], [true, whole]);
    eq("pieces: one undo takes back what Tab put in, the piece taken before stays", [t.undo(), t.doc.includes("每一步沿负梯度方向走一小步。"), t.doc.includes("步长太大"), t.doc.includes(";;;讲讲梯度下降")], [true, true, false, true]);
    // Ctrl+← takes the last piece back
    const b = await open();
    b.key("piece"); b.key("piece");
    eq("back: Ctrl+← takes the last piece out of the note again", [b.keydown(back), b.doc.includes("\\leftarrow"), b.doc.includes("每一步")], [true, false, true]);
    await tick();
    eq("back: it is the start of the answer again", [b.ghost?.insert.startsWith("$$\nw \\leftarrow"), b.marks[0].took?.length, b.ghost?.taskUi?.pieces], [true, 1, 2]);
    b.keydown(back); await tick();
    eq("back: and the one before; the note is as it was, the whole answer waits", [b.doc, b.ghost?.insert, b.marks[0].took], [start, answer, undefined]);
    eq("back: nothing left to take back → the key is the editor's again", b.keydown(back), false);
    // a piece you changed is yours
    const c = await open();
    c.key("piece");
    const at = c.doc.indexOf("每一步"), cursor = c.v.state.selection.main.head;
    c.v.dispatch({ changes: { from: at, to: at + 3, insert: "每一次" }, userEvent: "input.type" });
    c.moveTo(cursor);
    const edited = c.doc;
    eq("back: a piece you changed is not taken back", [c.keydown(back), c.doc, /改过/.test(c.ghost?.hint ?? ""), c.ghost?.id, c.marks[0].took?.length], [true, edited, true, "task", 1]);
    eq("back: Tab still takes the rest after that", [c.tab(), c.doc.includes("每一次沿负梯度"), c.doc.includes("步长太大就会发散。"), c.doc.includes(";;;")], [true, true, true, false]);
    // the editor's own undo and redo keep the answer whole: never lost, never twice
    const u = await open();
    u.key("piece");
    eq("undo: the editor's undo takes the piece out", [u.undo(), u.doc], [true, start]);
    await tick();
    eq("undo: and it belongs to the answer again", [u.ghost?.insert, u.marks[0].took], [answer, undefined]);
    eq("redo: puts it back", [u.redo(), u.doc.includes("每一步")], [true, true]);
    await tick();
    eq("redo: and it counts as taken again", [u.ghost?.insert.startsWith("$$"), u.marks[0].took?.length], [true, 1]);
    eq("redo: Tab gives the answer once, not twice", [u.tab(), u.doc], [true, whole]);
    // Esc twice after taking what you wanted: the request has done its job
    const d = await open();
    d.key("piece");
    eq("done: Esc closes the rest", [d.esc(), d.ghost, tasks.board.list().some(x => x.state === "ready")], [true, null, true]);
    eq("done: Esc once more: the request goes, what you took stays", [d.keydown("Escape"), d.doc, d.marks.length], [true, "# 笔记\n\n## 梯度下降\n\n每一步沿负梯度方向走一小步。\n\n\n\n后文", 0]);
    // versions and pieces: taking from a version chooses it
    const v = await open();
    v.type(";;短一点"); v.tab();
    sent[sent.length - 1].ok("一句话版本。\n\n第二句。"); await tick();
    eq("pieces: a new version in two pieces", [v.ghost?.taskUi?.versions, v.ghost?.taskUi?.pieces], [[2, 2], 2]);
    v.key("piece");
    eq("pieces: taking a piece chooses that version (the others go)", [v.ghost?.taskUi?.versions, v.ghost?.insert, v.keydown(k.prev), v.ghost?.insert], [undefined, "第二句。", true, "第二句。"]);
  }

  // Selected text + ";;": the text is never lost
  {
    const { tasks, sent, editor, guardOn, taken } = setup();
    const text = "今天天气很好，适合出门。", start = text + "\n下一段";
    const e = editor(start);
    e.select(0, text.length);
    eq("guard: the first ; is held back: text and selection as they were", [e.press(";"), e.doc, e.sel, e.hold?.typed], [true, start, [0, text.length], ";"]);
    eq("guard: a hint says what one more ; does, with the count", [e.ghost?.id, /再打一个 ;/.test(e.ghost?.hint ?? ""), e.ghost?.hint.includes("12 个字")], ["sel-hold", true, true]);
    eq("guard: any other key → what the editor would have done with both", [e.press("a"), e.doc, e.hold, e.ghost], [true, ";a\n下一段", null, null]);
    eq("guard: one undo gives the text back", [e.undo(), e.doc], [true, start]);
    e.select(0, text.length); e.press(";");
    eq("guard: Esc gives the ; up", [e.keydown("Escape"), e.doc, e.sel, e.hold, e.ghost], [true, start, [0, text.length], null, null]);
    e.press(";");
    eq("guard: Backspace gives it up too (the text is not deleted)", [e.keydown("Backspace"), e.doc, e.sel, e.hold], [true, start, [0, text.length], null]);
    e.press(";");
    e.moveTo(3);
    eq("guard: moving the cursor gives it up", [e.hold, e.doc], [null, start]);
    // the second ; opens the request right after the text
    e.select(0, text.length); e.press(";");
    eq("guard: the second ; opens a request after the text", [e.press(";"), e.doc, e.sel, e.target], [true, text + ";;\n下一段", [text.length + 2, text.length + 2], { from: 0, to: text.length, end: text.length + 2 }]);
    eq("guard: the hint says what will be changed", [e.ghost?.id, e.ghost?.hint.includes("12 个字"), e.tab(), sent.length], ["ask-here", true, true, 0]);
    e.type("翻译成英文");
    eq("guard: with words Tab sends", [e.ghost?.id, e.ghost?.hint.includes("12 个字"), e.target?.end], ["ask", true, text.length + 7]);
    eq("guard: Esc while writing: the request goes, the text is selected again", [e.keydown("Escape"), e.doc, e.sel, e.target, e.ghost], [true, start, [0, text.length], null, null]);
    eq("guard: and undo does not bring the request back", (e.undo(), e.doc.includes(";;")), false);
    // send, take, undo
    const f = editor(start);
    f.select(0, text.length); f.press("；");
    eq("guard: ；； from a Chinese input method works the same", [f.press("；"), f.doc.startsWith(text + "；；"), !!f.target], [true, true, true]);
    f.type("翻译成英文");
    eq("guard: Tab sends it as a quick task about the selected text", [f.tab(), sent.length, sent[0].how.kind, f.target, f.marks[0].sel, f.doc.slice(f.marks[0].from, f.marks[0].to)], [true, 1, "quick", null, 0, "；；翻译成英文"]);
    eq("guard: only the selected text goes along", [sent[0].prompt.includes(`"""${text}"""`), sent[0].prompt.includes("翻译成英文"), sent[0].prompt.includes("下一段")], [true, true, false]);
    eq("guard: a longer answer is allowed for text that comes back whole", sent[0].how.maxTokens, 4000);
    eq("guard: the note is unchanged while AI works", [f.doc, f.ghost?.id], [text + "；；翻译成英文\n下一段", "task-run"]);
    sent[0].ok("The weather is nice today, good for going out."); await tick();
    eq("guard: the answer waits; your text is still there", [f.ghost?.id, f.doc.startsWith(text), /原文还没动/.test(f.ghost?.hint ?? ""), f.ghost?.preview?.md, f.ghost?.taskUi?.pieces], ["task", true, true, "The weather is nice today, good for going out.", 1]);
    eq("guard: Tab puts it in place of the text, the request is gone", [f.tab(), f.doc, tasks.board.size, taken[0]?.learnAs], [true, "The weather is nice today, good for going out.\n下一段", 0, undefined]);
    eq("guard: one undo gives back the text as it was, without the request", [f.undo(), f.doc], [true, start]);
    // Esc while it works: as if nothing had been asked
    const g = editor(start);
    g.select(0, text.length); g.press(";"); g.press(";"); g.type("润色"); g.tab();
    eq("guard: Esc while AI works: cancelled, the request goes, the text is selected again", [g.esc(), sent[1].stopped, g.doc, g.sel, g.marks.length], [true, 1, start, [0, text.length], 0]);
    // a finished answer: Esc closes, Esc again leaves
    const h = editor(start);
    h.select(0, text.length); h.press(";"); h.press(";"); h.type("润色"); h.tab();
    sent[2].ok("今日天朗气清，宜出行。"); await tick();
    eq("guard: Esc closes the answer", [h.esc(), h.ghost, h.doc.includes(";;润色")], [true, null, true]);
    eq("guard: Esc once more leaves: text and selection as before", [h.keydown("Escape"), h.doc, h.sel, tasks.board.list().filter(x => x.state === "ready").length], [true, start, [0, text.length], 0]);
    // the third ; → deep, with the note around
    const d = editor("前文。\n" + start);
    d.select(4, 4 + text.length); d.press(";"); d.press(";");
    d.type(";");
    eq("guard: a third ; → deep analysis of the selected text", [d.ghost?.id, /深度分析选中/.test(d.ghost?.hint ?? "")], ["ask-here", true]);
    d.type("这句话有什么问题");
    eq("guard: deep is only sent by Tab", [d.ghost?.id, d.tab(), sent[3].how.kind, sent[3].how.effort, sent[3].prompt.includes("前文。\n⟨SELECTED TEXT⟩"), sent[3].prompt.includes("下一段")], ["ask-deep", true, "deep", "high", true, true]);
    // changing the selected text while AI works: the answer must not land on it
    const c = editor(start);
    c.select(0, text.length); c.press(";"); c.press(";"); c.type("润色"); c.tab();
    c.v.dispatch({ changes: { from: 2, to: 4, insert: "下雨" } }); await tick();
    eq("guard: you changed the selected text → the task ends", [c.marks.length, sent[4].stopped, c.doc.startsWith("今天下雨")], [0, 1, true]);
    // a change asked for on the new text: the same task, the text still safe
    const r = editor(start);
    r.select(0, text.length); r.press(";"); r.press(";"); r.type("翻译成英文"); r.tab();
    sent[5].ok("Nice weather."); await tick();
    r.type(";;更正式一点");
    eq("guard: ;; on the new text asks for a change to it", [r.ghost?.id, r.tab(), sent[6].prompt.includes('"""Nice weather."""'), r.marks[0].sel], ["task-change-go", true, true, 0]);
    sent[6].ok("The weather is pleasant today."); await tick();
    eq("guard: Tab takes the version shown; undo gives the text alone", [r.tab(), r.doc, r.undo(), r.doc], [true, "The weather is pleasant today.\n下一段", true, start]);
    // edges
    const n = editor("abc  \n下一段");
    n.select(0, 6); n.press(";"); n.press(";");
    eq("guard: spaces and the line break at the end of the selection stay outside", [n.doc, n.target], ["abc;;  \n下一段", { from: 0, to: 3, end: 5 }]);
    const long = editor("字".repeat(MAX_REWRITE + 1));
    long.select(0, MAX_REWRITE + 1); long.press(";"); long.press(";");
    eq("guard: too much selected → said, nothing changes", [long.doc.length, /选得太多/.test(long.ghost?.hint ?? ""), long.sel], [MAX_REWRITE + 1, true, [0, MAX_REWRITE + 1]]);
    guardOn.value = false;
    const off = editor(start);
    off.select(0, text.length);
    eq("guard: AI off → ; is an ordinary key", [off.press(";"), off.doc, off.hold], [false, ";\n下一段", null]);
    guardOn.value = true;
    const code = editor("```js\nfor (a; b; c) {}\n```");
    code.select(11, 12);
    eq("guard: in code ; is an ordinary key", [code.press(";"), code.hold], [false, null]);
    const two = editor(start);
    two.select(0, 2); two.press(";"); two.press(";"); two.type("加粗"); two.tab();
    sent[7].ok("**今天**"); await tick();
    eq("guard: text in the middle of a line: only it is replaced", [two.tab(), two.doc, two.undo(), two.doc], [true, "**今天**天气很好，适合出门。\n下一段", true, start]);
  }

  // A note opened again: a request about selected text is found only with that text still before it
  {
    const { tasks, sent, editor } = setup();
    const text = "原文一句。", a = editor(text + "\n别的", 0, "s.md");
    a.select(0, text.length); a.press(";"); a.press(";"); a.type("润色"); a.tab();
    a.watch.destroy();
    sent[0].ok("润色后的一句。"); await tick();
    const a2 = editor("新的一行\n" + text + ";;润色\n别的", 0, "s.md"); await tick();
    eq("reopen: found again with its text", [a2.marks.length, a2.marks[0]?.sel, a2.doc.slice(a2.marks[0]?.sel ?? 0, a2.marks[0]?.from)], [1, 5, text]);
    a2.moveTo(a2.marks[0].to);
    eq("reopen: and taken there", [a2.tab(), a2.doc], [true, "新的一行\n润色后的一句。\n别的"]);
    const b = editor(text + "\n别的", 0, "t.md");
    b.select(0, text.length); b.press(";"); b.press(";"); b.type("润色"); b.tab();
    b.watch.destroy();
    const b2 = editor("改过的一句。;;润色\n别的", 0, "t.md"); await tick();
    eq("reopen: the text before the request is not the same any more → the task ends", [b2.marks.length, tasks.board.list().filter(t => t.note === "t.md").length], [0, 0]);
    // In the middle of a line (from a user review: it was lost, the request had to end its line)
    const mid = "前言【原文】，这段保留。", c = editor(mid, 0, "m.md");
    c.select(3, 5); c.press(";"); c.press(";"); c.type("润色"); c.tab();
    c.watch.destroy();
    sent[sent.length - 1].ok("润色后"); await tick();
    const c2 = editor("前言【原文;;润色】，这段保留。", 0, "m.md"); await tick();
    eq("reopen mid-line: found again", [c2.marks.length, c2.marks[0]?.sel], [1, 3]);
    c2.moveTo(c2.marks[0].to);
    eq("reopen mid-line: taken there, the rest of the line stays", [c2.tab(), c2.doc], [true, "前言【润色后】，这段保留。"]);
    // A request that writes something new is not found inside a longer trigger
    const d = editor("x\n", 2, "q.md");
    d.type(";;介绍背景"); d.tab();
    d.watch.destroy();
    sent[sent.length - 1].ok("甲"); await tick();
    const d2 = editor("x\n;;;介绍背景", 0, "q.md"); await tick();
    eq("reopen: ;; is not found inside ;;; → the task ends, nothing is put there", [d2.marks.length, tasks.board.list().filter(t => t.note === "q.md").length, d2.doc], [0, 0, "x\n;;;介绍背景"]);
  }

  // Changed while the note was closed (another editor, a sync tool): the text around the request is checked (user review)
  {
    const { tasks, sent, editor } = setup();
    const start = "前言原文，保留。", ask = (note: string) => {
      const e = editor(start, 0, note);
      e.select(2, 4); e.press(";"); e.press(";"); e.type("润色"); e.tab();
      e.watch.destroy();
      sent[sent.length - 1].ok("修改结果");
    };
    const left = (note: string) => tasks.board.list().filter(t => t.note === note).length;
    ask("a.md"); await tick();
    const a = editor("前言原文;;润色并翻译，保留。", 0, "a.md"); await tick();
    eq("closed note: the request was made longer → not found, nothing changes", [a.marks.length, left("a.md"), a.doc], [0, 0, "前言原文;;润色并翻译，保留。"]);
    ask("b.md"); await tick();
    const b = editor("前言已删除，保留。\n第二段原文;;润色，保留。", 0, "b.md"); await tick();
    eq("closed note: the same request in another paragraph → not taken there", [b.marks.length, left("b.md"), b.doc], [0, 0, "前言已删除，保留。\n第二段原文;;润色，保留。"]);
    ask("c.md"); await tick();
    const c = editor("新加的一行\n前言原文;;润色，保留。\n后面也加了字", 0, "c.md"); await tick();
    eq("closed note: changed only further away → still found", c.marks.length, 1);
    c.moveTo(c.marks[0].to);
    eq("closed note: and taken at its place", [c.tab(), c.doc], [true, "新加的一行\n前言修改结果，保留。\n后面也加了字"]);
    // while the note is open, what you write next to it is followed: still found after a switch
    const d = editor(start, 0, "d.md");
    d.select(2, 4); d.press(";"); d.press(";"); d.type("润色"); d.tab();
    d.moveTo(0); d.type("开头");
    const now = d.doc;
    d.watch.destroy();
    sent[sent.length - 1].ok("修改结果"); await tick();
    const d2 = editor(now, 0, "d.md"); await tick();
    eq("open note edited next to it, then switched back → found", d2.marks.length, 1);
  }

  // Its place is lost: the answer is never put anywhere by guessing, but it is kept and can be brought back (user review)
  {
    const { tasks, sent, editor } = setup();
    const start = "前言原文，保留。";
    const ask = (note: string) => { const e = editor(start, 0, note); e.select(2, 4); e.press(";"); e.press(";"); e.type("润色"); e.tab(); e.watch.destroy(); };
    ask("a.md"); sent[sent.length - 1].ok("修改结果"); await tick();
    const a = editor("前言原文;;润色并翻译，保留。", 0, "a.md"); await tick();
    eq("lost place: said once at the cursor", [a.ghost?.id, /答案已保留/.test(a.ghost?.hint ?? ""), a.doc], ["task-kept-note", true, "前言原文;;润色并翻译，保留。"]);
    eq("lost place: the answer is kept", tasks.kept.all().map(k => [k.answer, k.request]), [["修改结果", "润色"]]);
    const b = editor("别的笔记\n", 5, "b.md");
    tasks.bringBack(b.view);
    eq("bring back: at the cursor as gray text", [b.ghost?.id, b.ghost?.insert, /按 Tab/.test(b.ghost?.hint ?? "")], ["task-kept", "修改结果", true]);
    eq("bring back: Tab puts it in, and it is not kept any longer", [b.tab(), b.doc, tasks.kept.all().length], [true, "别的笔记\n修改结果", 0]);
    tasks.bringBack(b.view);
    eq("bring back: nothing left → said so", [b.ghost?.id, b.ghost?.insert], ["task-kept-none", ""]);
    // still working when its place is lost: it goes on, and its answer is kept once ready
    ask("c.md");
    const c = editor("前言原话;;润色，保留。", 0, "c.md"); await tick();
    eq("lost place while working: said, the request goes on", [/还在写/.test(c.ghost?.hint ?? ""), sent[sent.length - 1].stopped], [true, 0]);
    sent[sent.length - 1].ok("后来的结果"); await tick(); await tick();
    eq("lost place while working: kept once ready, the task is gone", [tasks.kept.all()[0]?.answer, tasks.board.list().filter(t => !t.note).length], ["后来的结果", 0]);
    // cancelled by you: never kept
    const before = tasks.kept.all().length;
    const d = editor(start, 0, "d.md"); d.select(2, 4); d.press(";"); d.press(";"); d.type("润色"); d.tab();
    sent[sent.length - 1].ok("不要的"); await tick();
    d.moveTo(d.marks[0].to); d.esc(); d.esc();
    eq("cancelled by you: not kept", tasks.kept.all().length, before);
  }

  // A deep request on a long note says that only the part around it was read (user review)
  {
    const { sent, editor } = setup();
    const long = "长".repeat(9500) + "\n";
    const e = editor(long, long.length, "long.md");
    e.type(";;;检查整篇笔记"); e.tab();
    eq("long note: said while it thinks", /只读了这里前后的一部分/.test(e.ghost?.hint ?? ""), true);
    sent[sent.length - 1].ok("都对。"); await tick();
    eq("long note: said with the answer too", /只读了这里前后的一部分/.test(e.ghost?.hint ?? ""), true);
    const short = editor("短笔记\n", 4, "short.md");
    short.type(";;;检查整篇笔记"); short.tab();
    eq("short note: not said", /只读了/.test(short.ghost?.hint ?? ""), false);
    const quick = editor(long, long.length, "long2.md");
    quick.type(";;总结"); quick.tab();
    eq("quick request: not said", /只读了/.test(quick.ghost?.hint ?? ""), false);
  }
})();
