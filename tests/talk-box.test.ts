// 0.5.1: the discussion box. Which boxes show (a ";;;" opens as it is sent, ";;" stays gray text, an answer you
// took has a line while the cursor is in it), folding with the cursor (never open at a place you are not at, never
// opening by itself again), Tab / Esc / the AI key at a discussion, choosing a round and putting a round or a part
// of one into the note. The drawing itself needs a real editor; here is everything it is drawn from.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { talkStatus } from "../src/editor/talk-block";
import { foldTalk, openTalk, talkAt, talkBlocks } from "../src/editor/talk-ui";
import { effectiveKeys } from "../src/settings/keys";
import { bubbleHost, talkBlockHost } from "../src/services/task-hosts";

await (async () => {
  // ";;;" opens its box as it is sent; the box says it all (no gray text); Esc folds; leaving folds; it never opens by itself
  {
    const { tasks, sent, editor } = setup();
    const e = editor("前文\n\n;;;分析这个问题\n\n后文");
    const end = e.doc.indexOf("\n\n后文");
    e.moveTo(end);
    tasks.send(e.view, e.doc.indexOf(";;;"), "分析这个问题", true);
    const host = { talkOf: (id: number) => tasks.board.get(id)?.talk, view: (talk: number) => tasks.desk.view(talk) };
    const blocks = () => talkBlocks(e.v.state, host);
    const talk = tasks.board.list()[0].talk;
    eq("box: ;;; opens as it is sent, under its request line", [blocks().length, blocks()[0]?.open, blocks()[0]?.at], [1, true, end]);
    eq("box: says it is working", talkStatus(tasks.desk.view(talk)).startsWith("正在想"), true);
    eq("box open: no gray text at the request while the box says it", [e.ghost?.id, e.ghost?.hint, e.ghost?.insert], ["task-box", "", ""]);
    eq("box open, AI at work: Tab waits (and never indents), Esc only folds the box: the request goes on", [e.tab(), e.doc.includes(";;;分析这个问题"), e.esc(), blocks()[0]?.open, sent[0].stopped, tasks.board.size], [true, true, true, false, 0, 1]);
    eq("box folded, AI at work: one short line at the request, never the old gray hint", [e.ghost?.id, e.ghost?.hint, e.ghost?.insert], ["task-fold", "AI 在想 · Tab 打开", ""]);
    eq("box folded, AI at work: Esc on that line cancels nothing, even twice", [e.esc(), e.esc(), sent[0].stopped, tasks.board.size], [true, false, 0, 1]);
    e.v.dispatch({ effects: openTalk.of(talk) });
    sent[0].ok("第一步。第二步。"); await tick();
    eq("box: the answer waits, the box stays open and says so", [blocks()[0]?.open, talkStatus(tasks.desk.view(talk)), tasks.desk.view(talk).rounds.map(r => [r.request, r.shown, r.own]), e.ghost?.id], [true, "✓ 好了", [["分析这个问题", true, true]], "task-box"]);
    eq("box: Esc folds it; the answer stays ready and no gray text pops up in its place", [e.esc(), blocks()[0]?.open, tasks.board.size, e.ghost], [true, false, 1, null]);
    eq("box folded: Tab at the request brings back its short line, never the old gray answer", [e.tab(), e.ghost?.id, e.ghost?.insert, e.ghost?.hint, blocks()[0]?.open, e.doc.includes("第一步")], [true, "task-fold", "", "讨论好了 · Tab 打开", false, false]);
    eq("box folded: Tab again opens the box; nothing went into the note", [e.tab(), blocks()[0]?.open, e.ghost?.id, e.doc.includes("第一步")], [true, true, "task-box", false]);
    eq("box: a click on its line opens it again", [blocks()[0]?.open, e.ghost?.id], [true, "task-box"]);
    // the cursor leaves: folded with that very step, and coming back does not open it
    e.moveTo(1);
    eq("leave: writing somewhere else folds it to its line (the request stays where it is)", [blocks().map(b => b.open), e.open, tasks.board.size], [[false], [], 1]);
    e.moveTo(end);
    eq("leave: coming back does not open it by itself", [blocks().map(b => b.open), e.ghost?.id], [[false], "task-fold"]);
    e.v.dispatch({ effects: openTalk.of(talk) });
    e.type("\n");
    eq("leave: Enter at the end of the request (going on writing) folds it as well", [blocks().map(b => b.open), e.open], [[false], []]);
  }

  // Tab with the box open puts the chosen answer into the note: one step to undo
  {
    const { tasks, sent, editor } = setup();
    const start = "前文\n;;;想一想\n后文";
    const e = editor(start, 9);
    tasks.send(e.view, 3, "想一想", true);
    sent[0].ok("想好了。"); await tick();
    eq("put: Tab at the request, box open → the answer takes the place of the request and the box folds", [e.ghost?.id, e.tab(), e.doc, tasks.board.size, e.open, e.anchors.map(a => e.doc.slice(a.from, a.to))], ["task-box", true, "前文\n想好了。\n后文", 0, [], ["想好了。"]]);
    eq("put: one undo gives the request back", [e.undo(), e.doc], [true, start]);
  }

  // ";;" stays small: gray text and its mark at the line end for one round, a line once there are more
  {
    const { tasks, sent, editor, s } = setup();
    const e = editor(";;一句话\n\n后文", 5);
    tasks.send(e.view, 0, "一句话");
    const host = { talkOf: (id: number) => tasks.board.get(id)?.talk, view: (talk: number) => tasks.desk.view(talk) };
    sent[0].ok("原句"); await tick();
    eq("small: ;; with one round shows no box and no line: gray text at the request", [talkBlocks(e.v.state, host).length, e.ghost?.id, e.ghost?.insert], [0, "task", "原句"]);
    e.moveTo(e.doc.length);
    eq("small: away from it, the mark at the end of its line says it is ready", e.decos(), ["✓ 已就绪"]);
    e.moveTo(5);
    e.type(";;更短"); e.tab();
    sent[1].ok("短"); await tick();
    eq("small: two rounds → a folded line", talkBlocks(e.v.state, host).map(b => b.open), [false]);
    e.moveTo(e.doc.length);
    eq("small: its line says how far it is, so no second mark at the line end", [e.decos(), talkBlocks(e.v.state, host).length], [[], 1]);
    e.moveTo(e.doc.indexOf("\n"));
    const v = tasks.desk.view(tasks.board.list()[0].talk);
    eq("small: its rounds, the newest chosen", v.rounds.map(r => [r.request, r.shown]), [["一句话", false], ["更短", true]]);
    e.keydown("Alt-[");
    eq("small: Alt+[ chooses the round before (the gray text follows)", [tasks.desk.view(v.talk).rounds.map(r => r.shown), e.ghost?.insert], [[true, false], "原句"]);
    // the AI key with the cursor at a discussion: into its box
    const k = effectiveKeys(s.keys);
    eq("AI key: at a discussion it opens the box (to ask more there)", [talkAt(e.v.state, host.talkOf, host.view), e.keydown(k.ai ?? ""), e.open, e.ghost?.id], [v.talk, true, [v.talk], "task-box"]);
    eq("box open: Alt+] chooses among the rounds of the discussion", [e.keydown("Alt-]"), tasks.desk.view(v.talk).rounds.map(r => r.shown)], [true, [false, true]]);
    e.moveTo(e.doc.length);
    eq("AI key: on a plain line there is no discussion to go into", talkAt(e.v.state, host.talkOf, host.view), undefined);
  }

  // Choosing a round, and putting a round or only a part of one into the note
  {
    const { tasks, sent, editor } = setup();
    const start = ";;;写个提纲\n\n后文";
    const e = editor(start, 7);
    tasks.send(e.view, 0, "写个提纲", true);
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].ok("一、开头\n\n二、结尾"); await tick();
    box.followUp(e.view, talk, "再加一点细节");
    sent[1].ok("一、开头（细）\n\n二、结尾（细）"); await tick();
    const shown = () => tasks.desk.view(talk).rounds.map(r => r.shown);
    eq("pick: the newest round is the chosen one; a click or ↑ chooses another", [shown(), box.pick(talk, 0), shown(), box.pick(talk, "next"), shown(), box.pick(talk, "next"), box.pick(talk, 5)], [[false, true], true, [true, false], true, [false, true], false, false]);
    eq("part: only the words you selected go into the note, in place of the request; the box folds", [box.insert(e.view, talk, 0, "二、结尾"), e.doc, tasks.board.size, e.open], [true, "二、结尾\n\n后文", 0, []]);
    eq("part: one undo", [e.undo(), e.doc], [true, start]);
  }
  // Two requests of one discussion, both still in the note: each answer goes to the place of its own request
  {
    const { tasks, sent, editor } = setup();
    const start = ";;写一句\n;;换个说法\n后文";
    const e = editor(start, 5);
    tasks.send(e.view, 0, "写一句");
    sent[0].ok("甲。"); await tick();
    e.moveTo(start.indexOf("\n后文"));
    const second = tasks.send(e.view, 6, "换个说法")!;
    sent[1].ok("乙。"); await tick();
    const box = talkBlockHost(tasks), talk = second.talk;
    eq("two requests: one discussion, two rounds", [tasks.talks.size, tasks.desk.view(talk).rounds.map(r => r.answer)], [1, ["甲。", "乙。"]]);
    eq("two requests: the first round goes to the place of the first request; the second request stays", [box.insert(e.view, talk, 0), e.doc, tasks.board.size], [true, "甲。\n;;换个说法\n后文", 1]);
    eq("two requests: one undo", [e.undo(), e.doc], [true, start]);
  }

  // Going on asking from the box
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;;写个提纲\n\n后文", 7);
    tasks.send(e.view, 0, "写个提纲", true);
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk, queued = () => tasks.desk.view(talk).queued;
    eq("ask: typed while AI still works → waits, nothing more sent", [box.followUp(e.view, talk, "再加一点细节"), sent.length], ["queued", 1]);
    eq("ask: the box says what waits", queued(), "再加一点细节");
    box.unqueue(talk);
    eq("ask: × on the waiting question → it is not asked", queued(), undefined);
    box.followUp(e.view, talk, "再加一点细节");
    sent[0].ok("一、开头\n二、结尾"); await tick(); await tick();
    eq("ask: the answer is back → the follow-up goes, deep like its discussion", [sent.length, sent[1]?.how.kind, sent[1]?.prompt.includes("再加一点细节"), sent[1]?.prompt.includes("一、开头")], [2, "deep", true, true]);
    sent[1].ok("一、开头（细）\n二、结尾（细）"); await tick();
    eq("ask: an empty line sends nothing", box.followUp(e.view, talk, "  "), "no");
    eq("ask: Tab in the empty line puts the chosen answer into the note", [box.insert(e.view, talk), e.doc.startsWith("一、开头（细）"), tasks.board.size], [true, true, 0]);
    // The answer is taken: its line shows while the cursor is in that answer, and the box goes on from there
    const host = { talkOf: (id: number) => tasks.board.get(id)?.talk, view: (t: number) => tasks.desk.view(t) };
    e.moveTo(3);
    eq("ask: in the taken answer its folded line shows", talkBlocks(e.v.state, host).map(b => [b.talk, b.open]), [[talk, false]]);
    e.moveTo(e.doc.length);
    eq("ask: away from it, nothing shows", talkBlocks(e.v.state, host).length, 0);
    tasks.follow.drafts.set(talk, "写了一半");
    eq("ask: something typed there and not sent keeps its line in view (and says so)", [talkBlocks(e.v.state, host).map(b => b.open), tasks.desk.view(talk).draft], [[false], true]);
    tasks.follow.drafts.delete(talk);
    e.moveTo(3);
    e.v.dispatch({ effects: openTalk.of(talk) });
    const note = e.doc;
    eq("ask: from the box of a taken answer → the next round, and the note is not touched", [box.followUp(e.view, talk, "翻成英文"), e.doc === note, sent.length], ["sent", true, 3]);
    eq("ask: it goes on with the discussion, deep like it", [sent[2].prompt.includes("Earlier in this discussion"), sent[2].prompt.includes("写个提纲"), tasks.board.list()[0].talk, sent[2].how.kind], [true, true, talk, "deep"]);
    sent[2].ok("1. Start"); await tick(); await tick();
    eq("ask: its answer came while the box is open → it is the chosen round, and the first one says it is in the note", tasks.desk.view(talk).rounds.map(r => [r.taken, r.shown]), [[false, false], [true, false], [false, true]]);
    // Out of sight it is the bubble at the editor's edge that says so, until the box was looked at
    const bubble = bubbleHost(tasks);
    eq("bubble: an answer that came into the box of a taken answer counts as new, by its question", bubble.unread(talk), { request: "翻成英文", asks: false });
    box.read(talk);
    eq("bubble: once the box showed it, no more", bubble.unread(talk), undefined);
    e.v.dispatch({ effects: foldTalk.of(talk) });
  }
  // The bubble's click: a deep request (or one with several rounds) opens its box there, a quick one shows its gray text
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;;分析这个问题\n\n;;短的");
    e.moveTo(e.doc.indexOf("\n"));
    const deep = tasks.send(e.view, 0, "分析这个问题", true)!;
    e.moveTo(e.doc.length);
    const quick = tasks.send(e.view, e.doc.indexOf(";;短的"), "短的")!, bubble = bubbleHost(tasks);
    sent[0].ok("甲"); sent[1].ok("乙"); await tick();
    eq("bubble: which answers open a box when you jump to them", [bubble.boxOf(deep.id), bubble.boxOf(quick.id), bubble.boxOf(999)], [deep.talk, undefined, undefined]);
  }

  // Something typed in a box and not sent keeps its discussion from being let go
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;问");
    tasks.send(e.view, 0, "问");
    sent[0].ok("答"); await tick();
    const talk = tasks.board.list()[0].talk;
    e.tab();
    tasks.follow.drafts.set(talk, "还没发的话");
    for (let i = 0; i < 40; i++) tasks.talks.answered(1000 + i, "b.md", 1000 + i, "q", "x".repeat(10_000));
    eq("draft: kept while the oldest finished ones go", [!!tasks.talks.get(talk), tasks.talks.size < 41], [true, true]);
  }
  // Pictures pasted into the box go with that one question only; Stop ends the round at work
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;;看看这个\n\n后文", 6);
    tasks.send(e.view, 0, "看看这个", true);
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].ok("第一版"); await tick();
    const pic = { name: "粘贴的图片 1", mime: "image/png" as const, data: "AAAA" };
    eq("pasted: a picture alone is a question too", box.followUp(e.view, talk, "", [pic]), "sent");
    eq("pasted: it goes with this round, and AI is told where it is from", [sent[1]?.how.images?.length, sent[1]?.prompt.includes("pasted by the user with this question"), sent[1]?.prompt.includes("<seen>")], [1, true, true]);
    sent[1].ok("看到了"); await tick();
    box.followUp(e.view, talk, "再短一点");
    eq("pasted: the round after it has no picture", sent[2]?.how.images, undefined);
    box.stop(talk);
    eq("stop: the round at work stops, the answer before stays", [sent[2].stopped, tasks.desk.view(talk).live?.state, tasks.board.size], [1, "ready", 1]);
  }
  // The first request of a deep discussion failed: said in the box, Tab at the request (or the word in the box) asks again
  {
    const { tasks, sent, editor } = setup();
    const e = editor("前文\n;;;想一想", 9);
    tasks.send(e.view, 3, "想一想", true);
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].no(new Error("NO_NETWORK")); await tick();
    eq("first failed: the box stays open and says so", [e.ghost?.id, talkStatus(tasks.desk.view(talk)), tasks.desk.view(talk).live?.error], ["task-box", "没写成", "NO_NETWORK"]);
    eq("first failed: Tab asks again", [e.tab(), sent.length, tasks.desk.view(talk).live?.state], [true, 2, "running"]);
    sent[1].no(new Error("NO_NETWORK")); await tick();
    box.again(talk);
    eq("first failed: so does the word in the box", sent.length, 3);
    sent[2].ok("好");
  }
})();

// The bubble at the editor's edge when an answer is ready out of sight
{
  const { bubbleText } = await import("../src/editor/ready-bubble");
  eq("bubble: one answer, by its request, pointing the way", [bubbleText([{ request: "写个提纲", side: "up" }]), bubbleText([{ request: "x", side: "down" }])], ["↑ ✓ 写个提纲 好了", "↓ ✓ x 好了"]);
  eq("bubble: several, by how many", bubbleText([{ request: "a", side: "down" }, { request: "b", side: "up" }]), "↑ ✓ 2 个好了");
  eq("bubble: a long request is cut", bubbleText([{ request: "很".repeat(40), side: "up" }]).includes("…"), true);
}
