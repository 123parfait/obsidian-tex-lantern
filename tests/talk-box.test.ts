// 0.5.1: the discussion box. Which boxes show (";;;" open, ";;" small, a taken answer's folded line only near it),
// folding that sticks, going on asking from the box (at once, typed ahead while AI works, or below a taken answer),
// and the box's round list. The drawing itself needs a real editor; here is everything it is drawn from.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { foldTalk, openTalk, talkBlocks, talkStatus } from "../src/editor/talk-block";
import { talkBlockHost } from "../src/services/task-hosts";

await (async () => {
  // ";;;" opens its box while it thinks and while the answer waits; Esc folds it and it stays folded
  {
    const { tasks, sent, editor } = setup();
    const e = editor("前文\n\n;;;分析这个问题\n\n后文");
    e.moveTo(e.doc.indexOf("\n\n后文"));
    tasks.send(e.view, e.doc.indexOf(";;;"), "分析这个问题", true);
    const host = { talkOf: (id: number) => tasks.board.get(id)?.talk, view: (talk: number) => tasks.desk.view(talk) };
    const blocks = () => talkBlocks(e.v.state, host);
    const talk = tasks.board.list()[0].talk;
    eq("box: ;;; is open while AI thinks, under its request line", [blocks().length, blocks()[0]?.open, blocks()[0]?.at], [1, true, e.doc.indexOf("\n\n后文")]);
    eq("box: says it is working", talkStatus(tasks.desk.view(talk)).startsWith("⟳"), true);
    sent[0].ok("第一步。第二步。"); await tick();
    eq("box: the answer waits, the box stays open and says so", [blocks()[0]?.open, talkStatus(tasks.desk.view(talk)), tasks.desk.view(talk).rounds.map(r => [r.request, r.shown])], [true, "✓ 好了", [["分析这个问题", true]]]);
    e.esc();
    eq("box: Esc on the answer folds it", [blocks()[0]?.open, tasks.board.size], [false, 1]);
    e.v.dispatch({ effects: openTalk.of(talk) });
    eq("box: a click opens it again", blocks()[0]?.open, true);
    e.v.dispatch({ effects: foldTalk.of(talk) });
    eq("box: folded by you, it stays a folded line", [blocks().length, blocks()[0]?.open], [1, false]);
  }

  // ";;" stays small: no box for one round, a folded line once there are more
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;一句话");
    tasks.send(e.view, 0, "一句话");
    const host = { talkOf: (id: number) => tasks.board.get(id)?.talk, view: (talk: number) => tasks.desk.view(talk) };
    sent[0].ok("原句"); await tick();
    eq("box: ;; with one round shows no box", talkBlocks(e.v.state, host).length, 0);
    e.type(";;更短"); e.tab();
    sent[1].ok("短"); await tick();
    eq("box: two rounds → a folded line", talkBlocks(e.v.state, host).map(b => b.open), [false]);
    const v = tasks.desk.view(tasks.board.list()[0].talk);
    eq("box: its rounds, the newest shown", v.rounds.map(r => [r.request, r.shown]), [["一句话", false], ["更短", true]]);
    e.keydown("Alt-[");
    eq("box: Alt+[ shows the round before (the progress stays)", tasks.desk.view(v.talk).rounds.map(r => r.shown), [true, false]);
  }

  // Going on asking from the box
  {
    const { tasks, sent, editor, plugin } = setup();
    const e = editor(";;;写个提纲\n\n后文", 7);
    tasks.send(e.view, 0, "写个提纲", true);
    const box = talkBlockHost(tasks, v => plugin.acceptNow(v)), talk = tasks.board.list()[0].talk;
    eq("ask: typed while AI still works → waits, nothing more sent", [box.followUp(e.view, talk, "再加一点细节"), sent.length], [true, 1]);
    eq("ask: the box can say what is queued", box.queued(talk), "再加一点细节");
    box.unqueue(talk);
    eq("ask: × on the queued question → it is not asked", box.queued(talk), undefined);
    box.followUp(e.view, talk, "再加一点细节");
    sent[0].ok("一、开头\n二、结尾"); await tick(); await tick();
    eq("ask: the answer is back → the follow-up goes, deep like its discussion", [sent.length, sent[1]?.how.kind, sent[1]?.prompt.includes("再加一点细节"), sent[1]?.prompt.includes("一、开头")], [2, "deep", true, true]);
    sent[1].ok("一、开头（细）\n二、结尾（细）"); await tick();
    eq("ask: an empty box sends nothing", box.followUp(e.view, talk, "  "), false);
    eq("ask: Tab in the empty box puts the answer shown into the note", [box.insert(e.view, talk), e.doc.startsWith("一、开头（细）"), tasks.board.size], [true, true, 0]);
    // The answer is taken: the folded line stays near it, and the box goes on with a request right below it
    const host = { talkOf: (id: number) => tasks.board.get(id)?.talk, view: (t: number) => tasks.desk.view(t) };
    e.moveTo(3);
    eq("ask: near the taken answer its folded line shows", talkBlocks(e.v.state, host).map(b => [b.talk, b.open]), [[talk, false]]);
    e.moveTo(e.doc.length);
    eq("ask: away from it, nothing shows", talkBlocks(e.v.state, host).length, 0);
    eq("ask: from the box of a taken answer → a request right below it", [box.followUp(e.view, talk, "翻成英文"), e.doc.includes("二、结尾（细）\n;;翻成英文"), sent.length], [true, true, 3]);
    eq("ask: it goes on with the discussion", [sent[2].prompt.includes("Earlier in this discussion"), sent[2].prompt.includes("写个提纲"), tasks.board.list()[0].talk], [true, true, talk]);
  }

  // Something typed in a box and not sent keeps its discussion from being let go
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;问");
    tasks.send(e.view, 0, "问");
    sent[0].ok("答"); await tick();
    const talk = tasks.board.list()[0].talk;
    e.tab();
    tasks.drafts.set(talk, "还没发的话");
    for (let i = 0; i < 40; i++) tasks.talks.answered(1000 + i, "b.md", 1000 + i, "q", "x".repeat(10_000));
    eq("draft: kept while the oldest finished ones go", [!!tasks.talks.get(talk), tasks.talks.size < 41], [true, true]);
  }
  // Pictures pasted into the box go with that one question only; Stop ends the round at work
  {
    const { tasks, sent, editor, plugin } = setup();
    const e = editor(";;;看看这个\n\n后文", 6);
    tasks.send(e.view, 0, "看看这个", true);
    const box = talkBlockHost(tasks, v => plugin.acceptNow(v)), talk = tasks.board.list()[0].talk;
    sent[0].ok("第一版"); await tick();
    const pic = { name: "粘贴的图片 1", mime: "image/png" as const, data: "AAAA" };
    eq("pasted: a picture alone is a question too", box.followUp(e.view, talk, "", [pic]), true);
    eq("pasted: it goes with this round, and AI is told where it is from", [sent[1]?.how.images?.length, sent[1]?.prompt.includes("pasted by the user with this question"), sent[1]?.prompt.includes("<seen>")], [1, true, true]);
    sent[1].ok("看到了"); await tick();
    box.followUp(e.view, talk, "再短一点");
    eq("pasted: the round after it has no picture", sent[2]?.how.images, undefined);
    box.stop(talk);
    eq("stop: the round at work stops, the answer before stays", [sent[2].stopped, tasks.desk.view(talk).live?.state, tasks.board.size], [1, "ready", 1]);
  }
})();

// The bubble at the editor's edge when an answer is ready out of sight
{
  const { bubbleText } = await import("../src/editor/ready-bubble");
  eq("bubble: one answer, by its request, pointing the way", [bubbleText([{ request: "写个提纲", side: "up" }]), bubbleText([{ request: "x", side: "down" }])], ["↑ ✓ 写个提纲 好了", "↓ ✓ x 好了"]);
  eq("bubble: several, by how many", bubbleText([{ request: "a", side: "down" }, { request: "b", side: "up" }]), "↑ ✓ 2 个好了");
  eq("bubble: a long request is cut", bubbleText([{ request: "很".repeat(40), side: "up" }]).includes("…"), true);
}
