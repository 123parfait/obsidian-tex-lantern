// 0.5.1: the regression checks that must stay, whatever is rebuilt later. Each block is one promise of the AI
// discussions, checked through the real task service on a real editor state (tests/task-kit.ts):
//   1 requests at work at the same time never mix      6 cancelling never deletes text of the note
//   2 follow-ups go on in one discussion               7 an open box shows no gray text and no old popup
//   3 a discussion is found again after the note changed   8 pictures, context and privacy
//   4 folding and opening never move the cursor (Esc and Tab in the note work the same at an answer you took)
//   9 with AI off, local suggestions work as ever
//   5 you go on typing while an answer is written      and: nothing enters the note before you put it in
// The keys and the drawing of the box are checked in a real editor (the keyboard flow of the work notes).
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { foldTalk, openTalk, talkBlocks } from "../src/editor/talk-ui";
import { talkBlockHost } from "../src/services/task-hosts";
import { imeKey, typedKey } from "../src/editor/ime";
import { joinPicked, pickItems } from "../src/tasks/pick";

// An input method's keys (pinyin and the like): in a text field they are never ours; outside one a key told as
// "Process" is read from the key that was hit
{
  const k = (key: string, o: Partial<KeyboardEvent> = {}) => ({ key, code: "", isComposing: false, shiftKey: false, ...o }) as KeyboardEvent;
  eq("input method: a key while a word is chosen and a key it took for itself (Process) are not ours",
    [imeKey(k("Enter", { isComposing: true })), imeKey(k("Escape", { isComposing: true })), imeKey(k("Process", { code: "KeyW" }))], [true, true, true]);
  eq("input method: plain keys are ours", [imeKey(k("Enter")), imeKey(k("Escape")), imeKey(k("a"))], [false, false, false]);
  eq("input method on, in the answers: letters, Space, / and ? are read from the key hit",
    [typedKey(k("Process", { code: "KeyJ" })), typedKey(k("Process", { code: "KeyA", shiftKey: true })), typedKey(k("Process", { code: "Space" })), typedKey(k("Process", { code: "Slash" })), typedKey(k("Process", { code: "Slash", shiftKey: true }))],
    ["j", "a", " ", "/", "?"]);
  eq("…other keys are told as they come (capitals in lower case)", [typedKey(k("J")), typedKey(k("ArrowUp")), typedKey(k("Process", { code: "Digit1" })), typedKey(k(" "))], ["j", "ArrowUp", "Process", " "]);
}

await (async () => {
  // 1. Requests at work at the same time never mix
  {
    const { tasks, sent, editor, s } = setup();
    s.aiBackend = "openai";
    const a = editor("甲段。\n;;;说说苹果\n\n乙段。\n;;;说说石头\n尾", 0, "a.md"), b = editor(";;译成英文：你好", 0, "b.md");
    const at = (e: typeof a, w: string) => e.doc.indexOf(w);
    a.moveTo(at(a, "\n\n乙段")); tasks.send(a.view, at(a, ";;;说说苹果"), "说说苹果", true);
    a.moveTo(at(a, "\n尾")); tasks.send(a.view, at(a, ";;;说说石头"), "说说石头", true);
    b.moveTo(b.doc.length); tasks.send(b.view, 0, "译成英文：你好");
    const [apple, stone, hello] = tasks.board.list();
    eq("1 parallel: three requests work at once, each in a discussion of its own", [sent.length, new Set([apple.talk, stone.talk, hello.talk]).size, sent.map(x => /Request: (.*)\s*$/.exec(x.prompt)?.[1])], [3, 3, ["说说苹果", "说说石头", "译成英文：你好"]]);
    // answered in another order than asked
    sent[2].ok("Hello"); sent[1].ok("石头很硬。"); sent[0].ok("苹果很甜。"); await tick();
    const rounds = (talk: number) => tasks.desk.view(talk).rounds.map(r => r.answer);
    eq("1 parallel: each answer is in its own discussion, whatever the order they came back in", [rounds(apple.talk), rounds(stone.talk), rounds(hello.talk)], [["苹果很甜。"], ["石头很硬。"], ["Hello"]]);
    const box = talkBlockHost(tasks);
    a.moveTo(at(a, "\n\n乙段"));
    eq("1 parallel: a follow-up carries its own discussion only", [box.followUp(a.view, apple.talk, "再短一点"), /苹果很甜/.test(sent[3].prompt), /石头很硬|Hello/.test(sent[3].prompt)], ["sent", true, false]);
    box.followUp(a.view, stone.talk, "为什么硬");
    sent[4].ok("因为致密。"); sent[3].ok("苹果甜。"); await tick();
    eq("1 parallel: and its answer comes back to it", [rounds(apple.talk), rounds(stone.talk)], [["苹果很甜。", "苹果甜。"], ["石头很硬。", "因为致密。"]]);
    a.moveTo(at(a, "\n尾"));
    eq("1 parallel: putting one in leaves the other request and the other note alone", [box.insert(a.view, stone.talk), a.doc, b.doc], [true, "甲段。\n;;;说说苹果\n\n乙段。\n因为致密。\n尾", ";;译成英文：你好"]);
  }

  // 2. Follow-ups go on in one discussion
  {
    const { tasks, sent, editor } = setup();
    const note = "前文。\n;;;给个标题\n后文。", e = editor(note, 0);
    e.moveTo(note.indexOf("\n后文")); tasks.send(e.view, note.indexOf(";;;"), "给个标题", true);
    const talk = tasks.board.list()[0].talk, box = talkBlockHost(tasks), v = () => tasks.desk.view(talk);
    sent[0].ok("标题一"); await tick();
    for (const [q, ans] of [["换个说法", "标题二"], ["为什么这样起", "因为点题。"], ["英文版", "Title Two"]] as const) {
      box.followUp(e.view, talk, q);
      sent[sent.length - 1].ok(ans); await tick();
    }
    eq("2 follow-ups: four rounds in one discussion, in the order asked, the newest chosen", [v().rounds.map(r => [r.request, r.answer]), v().rounds.map(r => r.shown), tasks.board.size],
      [[["给个标题", "标题一"], ["换个说法", "标题二"], ["为什么这样起", "因为点题。"], ["英文版", "Title Two"]], [false, false, false, true], 1]);
    eq("2 follow-ups: each one was sent with the rounds before it, and only once each", [1, 2, 3].map(i => ["标题一", "标题二", "因为点题。"].map(x => sent[i].prompt.split(x).length - 1)), [[1, 0, 0], [1, 1, 0], [1, 1, 1]]);
    eq("2 follow-ups: all this time the note is as it was", e.doc, note);
    eq("2 follow-ups: any round can be put in; here the second", [box.pick(talk, 1), box.insert(e.view, talk), e.doc], [true, true, "前文。\n标题二\n后文。"]);
    eq("2 follow-ups: one undo", [e.undo(), e.doc], [true, note]);
  }

  // 3. A discussion is found again after the note changed around it
  {
    const { tasks, sent, editor } = setup();
    const e = editor("第一段。\n;;;列三点\n第三段。", 0);
    e.moveTo(e.doc.indexOf("\n第三段")); tasks.send(e.view, e.doc.indexOf(";;;"), "列三点", true);
    const talk = tasks.board.list()[0].talk, box = talkBlockHost(tasks);
    // typing above and below while it works
    e.moveTo(0); e.type("新加的开头。\n\n");
    e.moveTo(e.doc.length); e.type("\n末尾又写了一句。");
    sent[0].ok("一、二、三。"); await tick();
    const mark = e.marks[0];
    eq("3 moved: the request is still marked where it now stands", [e.marks.length, e.doc.slice(mark.from, mark.to)], [1, ";;;列三点"]);
    e.moveTo(mark.to); e.v.dispatch({ effects: openTalk.of(talk) });
    eq("3 moved: its answer goes in at that place", [box.insert(e.view, talk), e.doc], [true, "新加的开头。\n\n第一段。\n一、二、三。\n第三段。\n末尾又写了一句。"]);
    // the answer in the note is the way back into the discussion, also after more edits around it
    e.moveTo(0); e.type("再加一行。\n");
    const anchor = e.anchors[0];
    eq("3 moved: the answer you took is still the way into its discussion", [e.anchors.length, e.doc.slice(anchor.from, anchor.to), anchor.talk === talk], [1, "一、二、三。", true]);
    e.moveTo(anchor.to);
    eq("3 moved: a follow-up asked there knows the discussion", [box.followUp(e.view, talk, "第二点展开"), /一、二、三。/.test(sent[1].prompt), e.doc.includes("第二点展开")], ["sent", true, false]);
  }

  // 4. Folding and opening never move the cursor (and never change the note)
  {
    const { tasks, sent, editor } = setup();
    const note = "上文。\n;;;想个办法\n下文在这里。", e = editor(note, 0);
    const end = note.indexOf("\n下文");
    e.moveTo(end); tasks.send(e.view, note.indexOf(";;;"), "想个办法", true);
    const talk = tasks.board.list()[0].talk, host = { talkOf: (id: number) => tasks.board.get(id)?.talk, view: (t: number) => tasks.desk.view(t) };
    const open = () => talkBlocks(e.v.state, host).map(b => b.open);
    const seen: unknown[] = [];
    for (const step of [() => e.v.dispatch({ effects: foldTalk.of(talk) }), () => e.v.dispatch({ effects: openTalk.of(talk) }), () => e.esc(), () => e.v.dispatch({ effects: openTalk.of(talk) })]) { step(); seen.push([open()[0], e.sel[0], e.doc === note]); }
    eq("4 fold/open: fold, open, Esc, open: the cursor stays where it was and the note is not touched", seen, [[false, end, true], [true, end, true], [false, end, true], [true, end, true]]);
    // the cursor is somewhere else when the answer arrives: nothing opens, nothing moves
    const far = note.length;
    e.moveTo(far);
    sent[0].ok("办法是这样。"); await tick();
    eq("4 fold/open: an answer that comes back opens nothing and moves nothing; away from it only its marks say it is ready", [open(), e.sel[0], e.doc === note, tasks.desk.view(talk).live?.state], [[], far, true, "ready"]);
  }

  // 4b. The same keys in the note at an answer you took, with its box opened again
  {
    const { tasks, sent, editor } = setup();
    const note = "上文。\n;;;写一句\n下文。", e = editor(note, 0);
    e.moveTo(note.indexOf("\n下文")); tasks.send(e.view, note.indexOf(";;;"), "写一句", true);
    const talk = tasks.board.list()[0].talk, box = talkBlockHost(tasks), open = () => talkBlocks(e.v.state, box).map(b => b.open);
    sent[0].ok("第一版。"); await tick();
    e.tab();
    const taken = "上文。\n第一版。\n下文。", at = e.sel[0];
    e.v.dispatch({ effects: openTalk.of(talk) });
    eq("4b taken: Tab with nothing new to take is the editor's own key; Esc folds the box to nothing, the cursor stays", [e.doc, open(), e.tab(), e.esc(), open(), e.sel[0] === at, e.doc], [taken, [true], false, true, [], true, taken]);
    e.v.dispatch({ effects: openTalk.of(talk) });
    box.followUp(e.view, talk, "再正式一点");
    eq("4b taken: while the follow-up is at work Tab takes nothing and does not indent the line", [e.tab(), e.doc], [true, taken]);
    sent[1].ok("第二版。"); await tick(); await tick();
    // (0.5.2, user 12-18: the answer taken still stands unchanged, so the new round takes its place)
    eq("4b taken: the new round is back: Tab puts it in place of the first, the box folds", [e.tab(), e.doc, open().includes(true)], [true, "上文。\n第二版。\n下文。", false]);
    eq("4b taken: one undo takes it out again", [e.undo(), e.doc], [true, taken]);
  }

  // 4c. Vim keys on: Esc is hit by habit there, so it only closes what shows and never cancels or drops anything
  {
    const { tasks, sent, editor } = setup();
    const note = "上文。\n;;写一句\n下文。", e = editor(note, 0);
    const vim = (mode: "" | "insert" | "normal") => { (e.v as unknown as { cm?: unknown }).cm = mode ? { state: { vim: { insertMode: mode === "insert" } } } : undefined; };
    e.moveTo(note.indexOf("\n下文")); tasks.send(e.view, note.indexOf(";;"), "写一句");
    vim("insert");
    eq("4c Vim: Esc while a request works cancels nothing, in insert and in normal mode (the key is left to Vim)", [e.esc(), (vim("normal"), e.esc()), sent[0].stopped, tasks.board.size, e.doc], [false, false, 0, 1, note]);
    sent[0].ok("一句话。"); await tick();
    vim("insert");
    eq("4c Vim, insert mode: Esc closes the answer shown and leaves the key to Vim as well", [e.ghost?.insert, e.esc(), e.ghost, tasks.board.size], ["一句话。", false, null, 1]);
    vim("normal");
    eq("4c Vim: Esc again (and again) never throws the answer away", [e.esc(), e.esc(), tasks.board.size, e.doc], [false, false, 1, note]);
    eq("4c Vim: Tab at the request shows it again, Tab once more takes it", [e.tab(), e.ghost?.insert, e.tab(), e.doc], [true, "一句话。", true, "上文。\n一句话。\n下文。"]);
    vim("");
    // without Vim keys the Esc of 0.5.0 is as it was: closed, then done with it
    const b = editor(";;再写一句", 6);
    tasks.send(b.view, 0, "再写一句");
    sent[1].ok("又一句。"); await tick();
    eq("4c no Vim: Esc closes the answer, Esc once more is done with it (as before)", [b.esc(), tasks.board.size, b.esc(), tasks.board.size], [true, 1, true, 0]);
  }
  {
    const { tasks, sent, editor } = setup();
    const note = "上文。\n;;;想一想\n下文。", e = editor(note, 0);
    const vim = (mode: "insert" | "normal") => { (e.v as unknown as { cm?: unknown }).cm = { state: { vim: { insertMode: mode === "insert" } } }; };
    e.moveTo(note.indexOf("\n下文")); tasks.send(e.view, note.indexOf(";;;"), "想一想", true);
    const talk = tasks.board.list()[0].talk;
    vim("insert");
    eq("4c Vim, insert mode, box open: Esc folds the box and Vim gets the key too; the request goes on", [e.open.length, e.esc(), e.open.length, sent[0].stopped], [1, false, 0, 0]);
    e.v.dispatch({ effects: openTalk.of(talk) });
    vim("normal");
    eq("4c Vim, normal mode, box open: Esc folds the box; more Esc cancel nothing (the next one only hides the folded line)", [e.esc(), e.open.length, e.esc(), e.esc(), sent[0].stopped, tasks.board.size], [true, 0, true, false, 0, 1]);
  }

  // 5. You go on typing while an answer is written
  {
    const { tasks, sent, editor } = setup();
    const e = editor("开头。\n;;;写一段说明\n", 0);
    e.moveTo(e.doc.length - 1); tasks.send(e.view, e.doc.indexOf(";;;"), "写一段说明", true);
    e.moveTo(e.doc.length);
    const talk = tasks.board.list()[0].talk;
    sent[0].how.onPartial?.("说明的前");
    e.type("我接着写自己的，"); e.type("不等它。");
    sent[0].how.onPartial?.("说明的前半句，");
    e.type("\n再起一行。");
    eq("5 typing on: every key went in, the request is still marked, the answer so far is kept by the discussion", [e.doc, e.marks.length, "说明的前半句，".startsWith(tasks.desk.view(talk).live?.partial || "?")], ["开头。\n;;;写一段说明\n我接着写自己的，不等它。\n再起一行。", 1, true]);
    sent[0].ok("说明的前半句，后半句。"); await tick();
    eq("5 typing on: the answer is back and waits; what you wrote is untouched, the cursor too", [e.doc, e.sel[0] === e.doc.length, tasks.desk.view(talk).rounds.map(r => r.answer)], ["开头。\n;;;写一段说明\n我接着写自己的，不等它。\n再起一行。", true, ["说明的前半句，后半句。"]]);
    eq("5 typing on: undo takes back your typing only", [e.undo(), e.doc.startsWith("开头。\n;;;写一段说明\n"), tasks.desk.view(talk).rounds.length], [true, true, 1]);
  }

  // 6. Cancelling never deletes text of the note
  {
    const { tasks, sent, editor } = setup();
    const note = "上文不能少。\n;;;帮我想想\n下文也不能少。", e = editor(note, 0);
    e.moveTo(note.indexOf("\n下文")); tasks.send(e.view, note.indexOf(";;;"), "帮我想想", true);
    const talk = tasks.board.list()[0].talk, box = talkBlockHost(tasks);
    sent[0].how.onPartial?.("想到一半");
    e.esc(); // folds the box
    eq("6 cancel: Esc with the box open only folds it", [e.doc, sent[0].stopped, tasks.board.size], [note, 0, 1]);
    e.esc(); e.esc(); await tick(); // at the request, box folded: Esc only hides its short line, nothing is cancelled
    eq("6 cancel: Esc at a folded request cancels nothing (12-18: no old popup, no cancel by Esc)", [e.doc, sent[0].stopped, tasks.board.size], [note, 0, 1]);
    box.stop(talk); await tick();
    eq("6 cancel: Stop in the box cancels it; the request line and everything around it stay", [e.doc, sent[0].stopped, tasks.board.size], [note, 1, 0]);
    // again, then Stop in the box while a follow-up is at work
    tasks.send(e.view, note.indexOf(";;;"), "帮我想想", true);
    sent[1].ok("第一版。"); await tick();
    const talk2 = tasks.board.list()[0].talk;
    box.followUp(e.view, talk2, "再想想");
    box.stop(talk2); await tick();
    eq("6 cancel: Stop ends the round at work; the answer before it, your question and the note all stay", [e.doc, sent[2].stopped, tasks.desk.view(talk2).rounds.map(r => r.answer), tasks.desk.view(talk2).held.map(h => h.text)], [note, 1, ["第一版。"], ["再想想"]]);
    eq("6 cancel: the answer from before can still be put in, and one undo gives the request back", [box.insert(e.view, talk2), e.doc, e.undo(), e.doc], [true, "上文不能少。\n第一版。\n下文也不能少。", true, note]);
    void talk;
  }

  // 7. An open box shows no gray text and no old popup
  {
    const { tasks, sent, editor } = setup();
    const note = "上文。\n;;;分三步讲\n下文。", e = editor(note, 0);
    e.moveTo(note.indexOf("\n下文")); tasks.send(e.view, note.indexOf(";;;"), "分三步讲", true);
    const quiet = () => [e.ghost?.id, e.ghost?.insert ?? "", e.ghost?.hint ?? "", e.decos()];
    eq("7 quiet box: at work, the box says it all: no gray text, no hint, no mark at the line end", quiet(), ["task-box", "", "", []]);
    sent[0].ok("第一步。\n\n第二步。\n\n第三步。"); await tick();
    eq("7 quiet box: answer ready, the same: nothing gray, no popup to take pieces from, no second ✓ at the line end", quiet(), ["task-box", "", "", []]);
    e.esc();
    eq("7 quiet box: folded, nothing pops up either; the line of the discussion says it is ready", [e.ghost, e.decos()], [null, []]);
  }

  // 8. Pictures, context and privacy
  {
    const { tasks, sent, editor, s, pic, paths } = setup();
    pic.sees = true; s.aiImages = "always";
    const note = "---\ntitle: 内部稿\nsecret: 不能外传\n---\n# 实验\n\n![[fig-a.png]]\n\n这里是正文。\n;;;图里是什么\n", e = editor(note, 0, "Work/exp.md");
    e.moveTo(note.length - 1); tasks.send(e.view, note.indexOf(";;;"), "图里是什么", true); await tick();
    eq("8 privacy: the properties block never goes along, the text of the note does; the nearby picture goes with a deep request", [sent.length, /不能外传|secret/.test(sent[0].prompt), /这里是正文/.test(sent[0].prompt), sent[0].how.images?.map(i => i.name)], [1, false, true, ["fig-a.png"]]);
    sent[0].ok("<seen>Read: a bar chart</seen>一张柱状图。"); await tick();
    const talk = tasks.board.list()[0].talk, box = talkBlockHost(tasks);
    eq("8 privacy: what AI read in the picture is kept apart from the answer", [tasks.desk.view(talk).seen.includes("a bar chart"), tasks.desk.view(talk).rounds[0].answer], [true, "一张柱状图。"]);
    box.followUp(e.view, talk, "换成一句话"); await tick();
    eq("8 privacy: a follow-up sends what was read, not the picture again", [sent.length, sent[1].how.images?.length ?? 0, /a bar chart/.test(sent[1].prompt)], [2, 0, true]);
    // AI switched off for this folder while a follow-up waits: it is not sent
    eq("8 privacy: a second follow-up waits for the first", box.followUp(e.view, talk, "再短一点"), "queued");
    s.aiOffPaths = ["Work/"];
    sent[1].ok("柱状图一张。"); await tick();
    eq("8 privacy: the folder was closed to AI meanwhile: what waited is not sent, and is kept as a message", [sent.length, tasks.desk.view(talk).queued, tasks.desk.view(talk).held.map(h => h.text)], [2, undefined, ["再短一点"]]);
    eq("8 privacy: try again and a new follow-up are refused there too", [box.retry(e.view, talk, tasks.desk.view(talk).held[0].id), box.followUp(e.view, talk, "还在吗"), sent.length], ["off", "off", 2]);
    s.aiOffPaths = [];
    eq("8 privacy: open again → it can be sent", [box.retry(e.view, talk, tasks.desk.view(talk).held[0].id), sent.length], ["sent", 3]);
    void paths;
  }

  // 9. With AI off, local suggestions work as ever
  {
    const { tasks, sent, editor, s, plugin, may } = setup();
    s.aiBackend = "off"; s.aiConsent = false; s.aiReady = null; may.ask = false;
    const e = editor("", 0);
    e.type("结果等于3平方");
    const local = plugin.compute(e.v.state);
    eq("9 AI off: local suggestions are there as ever", [local[0]?.insert, local.every(x => !x.aiKind && x.task === undefined)], [" $3^{2}$§", true]);
    const e2 = editor(";;写一句话", 6);
    tasks.send(e2.view, 0, "写一句话");
    eq("9 AI off: a request sends nothing and the note stays as typed", [sent.length, e2.doc], [0, ";;写一句话"]);
  }

  // Nothing of a discussion enters the note before you put it in: 300 random walks through everything a box can do
  {
    let seed = 20261218;
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    let moved = 0, puts = 0, undone = 0, steps = 0;
    for (let walk = 0; walk < 300; walk++) {
      const { tasks, sent, editor } = setup();
      const note = "上文一行。\n;;;问题 " + walk + "\n下文一行。", e = editor(note, 0);
      e.moveTo(note.indexOf("\n下文")); tasks.send(e.view, note.indexOf(";;;"), "问题 " + walk, true);
      const talk = tasks.board.list()[0].talk, box = talkBlockHost(tasks), v = () => tasks.desk.view(talk);
      let answered = 0;
      for (let i = 0; i < 14; i++, steps++) {
        const open = sent.filter(x => !x.stopped).length > answered;
        switch (rnd(10)) {
          case 0: case 1: if (open) { sent[sent.length - 1].ok(`答 ${walk}.${i} 第一句。第二句。\n\n- 一条\n- 两条`); answered = sent.length; await tick(); } break;
          case 2: if (open) { sent[sent.length - 1].no(new Error("NO_NETWORK")); answered = sent.length; await tick(); } break;
          case 3: case 4: box.followUp(e.view, talk, "追问 " + i); break;
          case 5: { const h = v().held; if (h.length) { const what = rnd(4); if (what < 2) box.retry(e.view, talk, h[0].id); else if (what === 2) box.drop(talk, h[0].id); else box.edit(talk, h[0].id); } break; }
          case 6: box.pick(talk, rnd(2) ? "prev" : "next"); break;
          case 7: if (rnd(2)) box.stop(talk); else box.unqueue(talk); await tick(); answered = sent.length; break;
          case 8: e.v.dispatch({ effects: rnd(2) ? foldTalk.of(talk) : openTalk.of(talk) }); break;
          default: tasks.follow.drafts.set(talk, "草稿 " + i);
        }
        if (e.doc !== note) moved++;
      }
      // then put a part of the chosen round in (when there is one): it goes in whole, and one undo takes it out
      for (let k = 0; k < 4 && sent.filter(x => !x.stopped).length > answered; k++) { sent[sent.length - 1].ok(`末 ${walk}.${k} 一句。再一句。\n\n1. 甲\n2. 乙`); answered = sent.length; await tick(); }
      if (e.doc !== note) moved++;
      const shown = v().rounds.find(r => r.shown && !r.asked);
      if (!shown || v().live?.state === "running" || v().live?.state === "queued") continue;
      const items = pickItems(shown.answer), part = joinPicked(items, items.map((_, k) => k).filter(k => k % 2 === 0));
      if (!box.insert(e.view, talk, v().rounds.findIndex(r => r.shown), part)) continue;
      puts++;
      if (e.doc.includes(part) && e.undo() && e.doc === note) undone++;
    }
    eq(`walks: ${steps} random steps (ask, answer, fail, retry, drop, edit, choose, stop, fold, open): the note never changed by itself`, moved, 0);
    eq("walks: every part put in afterwards went in whole and came out with one undo", [puts > 150, undone === puts], [true, true]);
  }

  // 12-18 (user, high priority): the old popup never comes back at a ";;;" discussion, whatever happened to it.
  // Folded = one short line "讨论好了 · Tab 打开"; open = nothing at the request; never the whole answer as gray text
  {
    const { tasks, sent, editor, paths } = setup();
    const note = "上文。\n;;;讲讲步骤\n下文。", e = editor(note, 0, "r.md");
    e.moveTo(note.indexOf("\n下文")); tasks.send(e.view, note.indexOf(";;;"), "讲讲步骤", true);
    const talk = tasks.board.list()[0].talk, box = talkBlockHost(tasks);
    const never = () => e.ghost === null || (e.ghost.id !== "task" && !e.ghost.insert && !e.ghost.preview);
    const line = () => e.ghost?.id === "task-fold" ? e.ghost.hint : e.ghost?.id;
    eq("old popup: open, at work → nothing at the request", [never(), line()], [true, "task-box"]);
    e.esc();
    eq("old popup: folded, at work → one short line", [never(), line()], [true, "AI 在想 · Tab 打开"]);
    sent[0].ok("第一步。\n\n第二步。"); await tick();
    eq("old popup: folded, ready → one short line", [never(), line()], [true, "讨论好了 · Tab 打开"]);
    // another note in the same tab, then back
    paths.set(e.v.key, "other.md"); e.v.dispatch({ changes: { from: 0, to: e.doc.length, insert: "别的" } }); await tick();
    paths.set(e.v.key, "r.md"); e.v.dispatch({ changes: { from: 0, to: e.doc.length, insert: note } }); tasks.restore(e.view);
    e.moveTo(note.indexOf("\n下文"));
    eq("old popup: switched to another note and back → still the short line", [never(), line(), tasks.board.size], [true, "讨论好了 · Tab 打开", 1]);
    // a follow-up from the box, then folded again
    e.v.dispatch({ effects: openTalk.of(talk) });
    box.followUp(e.view, talk, "再短一点"); sent[1].ok("一步。"); await tick();
    e.v.dispatch({ effects: foldTalk.of(talk) }); e.moveTo(note.indexOf("\n下文"));
    eq("old popup: after a follow-up, folded → the short line (or nothing until the cursor moves)", [never(), [null, "讨论好了 · Tab 打开"].includes(line() as string | null)], [true, true]);
    // a follow-up that fails
    e.v.dispatch({ effects: openTalk.of(talk) });
    box.followUp(e.view, talk, "换个说法"); await tick(); sent[sent.length - 1].no(new Error("SERVER_BUSY")); await tick();
    e.v.dispatch({ effects: foldTalk.of(talk) }); e.moveTo(note.indexOf("\n下文"));
    eq("old popup: after a failure, folded → still no gray answer", never(), true);
    eq("old popup: Tab opens the box, the note is untouched", [e.tab(), e.ghost?.id, e.doc], [true, "task-box", note]);
  }
})();
