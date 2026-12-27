// 0.5.1: going on with a discussion. One way whether the answer before was put into the note or not (AI tells a
// question from a change); nothing typed in a discussion box ever goes through the note, sent or failed; only one
// follow-up may wait for the round at work; and one that was not sent or got no answer stays in the discussion as a
// message of its own (try again, edit, drop): the line you are typing is never overwritten. All notes are made up.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { talkStatus } from "../src/editor/talk-status";
import { talkBlocks } from "../src/editor/talk-ui";
import { lampsIn, talkBlockHost } from "../src/services/task-hosts";
import { joinQuotes, QUOTES_MAX } from "../src/context/quotes";

const QUESTION = /answer only that/, CHANGE = /new version of that answer in full/;

await (async () => {
  // Before the answer is taken and after: the same prompt, the discussion so far along, the note untouched
  {
    const { tasks, sent, editor } = setup();
    const e = editor("# Plan\n\nSome text before.\n;;write one line about apples\n\nText after.");
    const at = e.doc.indexOf(";;write");
    e.moveTo(at + ";;write one line about apples".length);
    tasks.send(e.view, at, "write one line about apples");
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].ok("Apples are red."); await tick();
    const note = e.doc;
    eq("not taken: a follow-up from the box is the next round at once", [box.followUp(e.view, talk, "why red?"), sent.length, e.doc === note], ["sent", 2, true]);
    eq("not taken: a question is only answered, a change rewrites: AI tells which", [QUESTION.test(sent[1].prompt), CHANGE.test(sent[1].prompt), sent[1].prompt.includes("Reply with the new version in full: it takes the place")], [true, true, false]);
    eq("not taken: the round before goes along once, as the discussion so far", [sent[1].prompt.split("Apples are red.").length - 1, sent[1].prompt.includes("Asked: write one line about apples"), sent[1].prompt.endsWith("Request: why red?")], [1, true, true]);
    eq("asked: what you asked shows at once, before any answer", [tasks.desk.view(talk).live?.asking, tasks.desk.view(talk).live?.state], ["why red?", "running"]);
    sent[1].ok("Because of a pigment."); await tick();
    eq("not taken: both rounds are there, each one its own answer", tasks.desk.view(talk).rounds.map(r => [r.request, r.answer]), [["write one line about apples", "Apples are red."], ["why red?", "Because of a pigment."]]);
    // take the first answer (the round before), then go on asking from the box
    e.key("prev");
    eq("taken: Tab puts the round shown into the note", [e.tab(), e.doc.includes("Some text before.\nApples are red.\n"), tasks.board.size], [true, true, 0]);
    const taken = e.doc;
    eq("taken: a follow-up from the box is the next round, and the note is not touched", [box.followUp(e.view, talk, "make it shorter"), sent.length, e.doc === taken, e.marks.length], ["sent", 3, true, 0]);
    eq("taken: the very same prompt as before taking", [QUESTION.test(sent[2].prompt), CHANGE.test(sent[2].prompt), sent[2].prompt.includes("Earlier in this discussion"), sent[2].prompt.endsWith("Request: make it shorter")], [true, true, true, true]);
    eq("taken: AI is told which answer is in the note", sent[2].prompt.includes('Answer (the user put it into the note):\n"""Apples are red."""'), true);
    eq("taken: while it works its 灯痕 says so, no folded line (user 12-20)", [tasks.desk.view(talk).live?.asking, tasks.desk.view(talk).live?.loose, talkBlocks(e.v.state, box).map(b => b.talk), lampsIn(tasks, e.v.state).map(l => l.kind)], ["make it shorter", true, [], ["think"]]);
    sent[2].ok("Red apples."); await tick(); await tick();
    eq("taken: the answer is kept by the discussion, not put anywhere by itself", [e.doc === taken, tasks.board.size, tasks.desk.view(talk).rounds.length, tasks.desk.view(talk).rounds[2]?.answer], [true, 0, 3, "Red apples."]);
    // away from the answer its line still shows, because there is something new
    e.moveTo(e.doc.length);
    eq("taken: away from it, its 灯痕 says an answer waits (no folded line)", [talkBlocks(e.v.state, box).length, lampsIn(tasks, e.v.state).map(l => l.kind), talkStatus(tasks.desk.view(talk))], [0, ["fresh"], "✓ 好了"]);
    box.read(talk);
    eq("taken: looked at → the line shows only at the answer again", talkBlocks(e.v.state, box).length, 0);
    // the round takes the place of the answer you took, as it still stands unchanged (0.5.2, user 12-18), as one step
    eq("put over: the newest round takes the place of the unchanged answer", [box.insert(e.view, talk), e.doc === taken.replace("Apples are red.", "Red apples.")], [true, true]);
    eq("put over: the discussion is reached from the new answer, only that round says it is in the note", [e.anchors.length, e.doc.slice(e.anchors[0].from, e.anchors[0].to), tasks.desk.view(talk).rounds.map(r => r.taken)], [1, "Red apples.", [false, false, true]]);
    e.undo();
    eq("put over: one undo gives the old answer back, and the discussion is still there", [e.doc === taken, e.anchors.map(a => e.doc.slice(a.from, a.to))], [true, ["Apples are red."]]);
    await tick();
    const inNote = () => tasks.desk.view(talk).rounds.map(r => r.taken);
    eq("put over, undone: the old round is the one in the note again; done again: the new one", [inNote(), e.redo(), await tick(), inNote()], [[true, false, false], true, undefined, [false, false, true]]);
  }

  // Put in, asked again, the new round put in too (12-26: that second time was not written down, so after a restart
  // the discussion came back as an answer still waiting)
  for (const how of ["over", "below"] as const) {
    const k = setup(), e = k.editor("Fruit.\n\nafter", 6);
    await k.tasks.loadHistory();
    k.tasks.sendAt(e.view, 6, "one line", true);
    const box = talkBlockHost(k.tasks), talk = k.tasks.board.list()[0].talk;
    k.sent[0].ok("Apples are red."); await tick();
    box.insert(e.view, talk); await tick();
    if (how === "below") e.v.dispatch({ changes: { from: e.doc.indexOf("Apples are"), to: e.doc.indexOf("Apples are") + 10, insert: "Apples seem" }, userEvent: "input.type" });
    box.followUp(e.view, talk, "shorter"); await tick();
    k.sent[1].ok("Red apples."); await tick(); await tick();
    eq(`second time (${how}): it goes in`, [box.insert(e.view, talk), e.doc.includes("Red apples."), e.doc.includes("Apples ")], [true, true, how === "below"]);
    await tick(); await k.tasks.history.flush();
    const note = e.doc, two = setup();
    two.hist.text = k.hist.text;
    k.tasks.stop();
    await two.tasks.loadHistory();
    const back = two.editor(note, 0); await tick();
    const t = two.tasks.talks.list()[0];
    eq(`second time (${how}): after a restart both rounds are as they were, nothing waits`, [t?.rounds.map(r => r.taken), back.anchors.length, two.tasks.board.list().map(x => x.state)], [how === "over" ? [false, true] : [true, true], 1, []]);
    two.tasks.stop();
  }

  // A follow-up that fails stays in the discussion as a message of its own; the line you are typing is never touched
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;one line\n\nafter", 10);
    tasks.send(e.view, 0, "one line");
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].ok("A line."); await tick();
    e.tab();
    const note = e.doc, held = () => tasks.desk.view(talk).held;
    box.followUp(e.view, talk, "and in French?");
    tasks.follow.drafts.set(talk, "typing the next one");
    sent[1].no(new Error("NO_NETWORK")); await tick();
    eq("failed: nothing went into the note; the question is its own message with the reason; nothing is left at work", [e.doc === note, held().map(h => [h.text, h.why]), tasks.desk.view(talk).live, tasks.board.size], [true, [["and in French?", "NO_NETWORK"]], undefined, 0]);
    eq("failed: what you were typing meanwhile is untouched", tasks.follow.drafts.get(talk), "typing the next one");
    eq("failed: away from it, its 灯痕 says one was not sent", (e.moveTo(e.doc.length), [talkBlocks(e.v.state, box).length, lampsIn(tasks, e.v.state).map(l => l.kind)]), [0, ["fail"]]);
    eq("failed: Try again sends the same question, and it is no longer waiting as a message", [box.retry(e.view, talk, held()[0].id), sent.length, sent[2].prompt === sent[1].prompt, held().length, e.doc === note], ["sent", 3, true, 0, true]);
    sent[2].no(new Error("NO_NETWORK")); await tick();
    eq("failed again: back as a message", held().map(h => h.text), ["and in French?"]);
    eq("edit: refused while your line is not empty (never overwritten)", [box.edit(talk, held()[0].id), tasks.follow.drafts.get(talk), held().length], [false, "typing the next one", 1]);
    tasks.follow.drafts.delete(talk);
    eq("edit: into an empty line it goes, to be changed and sent again", [box.edit(talk, held()[0].id), tasks.follow.drafts.get(talk), held().length], [true, "and in French?", 0]);
    box.followUp(e.view, talk, "and in Spanish?");
    sent[3].no(new Error("timeout")); await tick();
    const before = tasks.desk.view(talk);
    box.drop(talk, held()[0].id);
    eq("drop: the state drawn before is not changed behind the box's back (so the box sees the difference and draws again)", before.held.length, 1);
    eq("drop: × takes it away for good; the discussion is as it was before that question", [held().length, tasks.desk.view(talk).rounds.length, tasks.board.size, e.doc === note], [0, 1, 0, true]);
  }

  // The same for a follow-up on an answer not taken yet: the answer before stays ready
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;one line", 10);
    tasks.send(e.view, 0, "one line");
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].ok("A line."); await tick();
    box.followUp(e.view, talk, "longer");
    sent[1].no(new Error("SERVER_BUSY")); await tick();
    const live = () => tasks.desk.view(talk).live, held = () => tasks.desk.view(talk).held;
    eq("failed (not taken): the answer before stays ready with no error on it; the question is a message of its own", [live()?.state, live()?.error, held().map(h => [h.text, h.why]), tasks.board.list()[0].versions], ["ready", "", [["longer", "SERVER_BUSY"]], ["A line."]]);
    eq("failed (not taken): the gray text at the request is the answer as before, Tab still takes it", [e.ghost?.id, e.ghost?.insert], ["task", "A line."]);
    eq("failed (not taken): Try again", [box.retry(e.view, talk, held()[0].id), sent.length, sent[2].prompt === sent[1].prompt, held().length], ["sent", 3, true, 0]);
    sent[2].ok("A longer line."); await tick();
    eq("failed (not taken): the second try is its next round", tasks.desk.view(talk).rounds.map(r => r.answer), ["A line.", "A longer line."]);
  }

  // Only one follow-up waits for the round at work; a second is refused and nothing is dropped
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;;think about it\n\nafter", 17);
    tasks.send(e.view, 0, "think about it", true);
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    const queued = () => tasks.desk.view(talk).queued, held = () => tasks.desk.view(talk).held.map(h => [h.text, h.why]);
    eq("queue: the first one waits", [box.followUp(e.view, talk, "first"), queued(), sent.length], ["queued", "first", 1]);
    eq("queue: a second one is refused, the first still waits", [box.followUp(e.view, talk, "second"), queued(), sent.length], ["full", "first", 1]);
    sent[0].ok("Thought."); await tick(); await tick();
    eq("queue: the answer is back → the one that waited goes, and only that one", [sent.length, sent[1]?.prompt.endsWith("Request: first"), queued()], [2, true, undefined]);
    eq("queue: now the next one may wait", [box.followUp(e.view, talk, "second"), queued()], ["queued", "second"]);
    // the round at work is stopped: neither is sent by itself, both stay as messages, in the order you asked them
    tasks.follow.drafts.set(talk, "typed meanwhile");
    box.stop(talk);
    eq("queue: Stop → what was asked and the one that waited stay as messages; nothing is sent; your line is untouched", [sent.length, sent[1].stopped, queued(), held(), tasks.follow.drafts.get(talk)],
      [2, 1, undefined, [["first", "stopped"], ["second", "waited"]], "typed meanwhile"]);
    eq("queue: the answer before the stopped round is still the one to take", [tasks.desk.view(talk).live?.state, tasks.desk.view(talk).rounds.map(r => r.answer)], ["ready", ["Thought."]]);
    // × on the waiting one: your choice, it is gone
    box.followUp(e.view, talk, "fifth"); box.followUp(e.view, talk, "sixth"); box.unqueue(talk);
    eq("queue: × takes the waiting one away", queued(), undefined);
    sent[sent.length - 1].ok("Done."); await tick(); await tick();
    eq("queue: nothing more is sent then", sent[sent.length - 1].prompt.endsWith("Request: fifth"), true);
  }

  // The same in the box of an answer you took: one waits, the next round follows the first
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;;outline\n\nafter", 10);
    tasks.send(e.view, 0, "outline", true);
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].ok("1. start\n2. end"); await tick();
    e.tab();
    const note = e.doc;
    eq("queue (taken): one goes, one waits, a third is refused", [box.followUp(e.view, talk, "a"), box.followUp(e.view, talk, "b"), box.followUp(e.view, talk, "c"), sent.length], ["sent", "queued", "full", 2]);
    eq("queue (taken): deep like its discussion, the note around the answer along", [sent[1].how.kind, sent[1].prompt.includes("1. start\n2. end⟨HERE⟩"), sent[1].prompt.includes("after")], ["deep", true, true]);
    sent[1].ok("answer a"); await tick(); await tick(); await tick();
    eq("queue (taken): the one that waited goes after the answer, with that answer along", [sent.length, sent[2]?.prompt.endsWith("Request: b"), sent[2]?.prompt.includes('"""answer a"""'), e.doc === note], [3, true, true, true]);
    sent[2].ok("<ask>Which part?</ask>"); await tick(); await tick();
    const v = tasks.desk.view(talk);
    eq("asked back (taken): AI's question is kept and waits for your reply; with no round chosen there is nothing to put into the note", [v.asks, v.rounds[v.rounds.length - 1].asked, tasks.board.size, box.insert(e.view, talk), e.doc === note], [true, true, 0, false, true]);
    eq("asked back (taken): a question of AI's can never be chosen or put in", [box.pick(talk, v.rounds.length - 1), box.insert(e.view, talk, v.rounds.length - 1), e.doc === note], [false, false, true]);
    box.followUp(e.view, talk, "the second part");
    eq("asked back (taken): your reply goes with its question", [sent[3].prompt.includes("You asked back: Which part?"), sent[3].prompt.endsWith("Request: the second part")], [true, true]);
    sent[3].ok("fine");
  }

  // The request is deleted while a follow-up waits; a discussion that is gone keeps nothing
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;one\n;;two", 5);
    tasks.send(e.view, 0, "one");
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    box.followUp(e.view, talk, "waits");
    e.v.dispatch({ changes: { from: 0, to: 5 } });
    await tick();
    eq("deleted: the request is gone → its task, the one that waited and the discussion are gone, nothing is sent", [tasks.board.size, tasks.desk.view(talk).queued, tasks.talks.size, tasks.follow.heldIn(talk).length, sent[0].stopped], [0, undefined, 0, 0, 1]);
  }

  // An earlier answer chosen, or a part quoted: what is said now is about that
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;a word", 8);
    tasks.send(e.view, 0, "a word");
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].ok("alpha"); await tick();
    box.followUp(e.view, talk, "another");
    sent[1].ok("beta gamma delta"); await tick();
    e.key("prev");
    box.followUp(e.view, talk, "in capitals");
    eq("pointing: the earlier answer on screen is named as what is meant", sent[2].prompt.includes('points at (what they say now is about it):\n"""alpha"""'), true);
    sent[2].ok("ALPHA"); await tick();
    box.followUp(e.view, talk, "what does this word mean", undefined, "gamma");
    eq("quote: the part you quoted is what the question is about, not the whole answer", [sent[3].prompt.includes('points at (what they say now is about it):\n"""gamma"""'), sent[3].prompt.endsWith("Request: what does this word mean")], [true, true]);
    eq("quote: it shows with the question while it is at work", tasks.desk.view(talk).live?.quote, "gamma");
    sent[3].ok("A Greek letter."); await tick();
    eq("quote: and stays with that round", tasks.desk.view(talk).rounds.map(r => r.quote), ["", "", "", "gamma"]);
  }

  // AI is off for the folder: said, nothing waits, nothing is sent, the note untouched
  {
    const { tasks, sent, editor, s } = setup();
    const e = editor(";;x\n\nafter", 3, "Diary/day.md");
    tasks.send(e.view, 0, "x");
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].ok("y"); await tick();
    e.tab();
    s.aiOffPaths = ["Diary"];
    const note = e.doc;
    eq("off: a follow-up in the box of a taken answer is refused and says why", [box.followUp(e.view, talk, "more"), sent.length, tasks.board.size, e.doc === note], ["off", 1, 0, true]);
  }

  // A request written on the line right below a taken answer: the same prompt as one typed in the box
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;a line", 8);
    tasks.send(e.view, 0, "a line");
    sent[0].ok("One line."); await tick();
    e.tab();
    e.type("\n;;why this one");
    eq("written below: Tab sends it as the next round of that discussion", [e.tab(), sent.length, QUESTION.test(sent[1].prompt), CHANGE.test(sent[1].prompt), sent[1].prompt.includes('"""One line."""'), sent[1].prompt.endsWith("Request: why this one")], [true, 2, true, true, true, true]);
    sent[1].ok("Because.");
  }

  // Stop on a question asked in the box of a taken answer: off the board, kept as a message, the note untouched
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;a line\n\nafter", 8);
    tasks.send(e.view, 0, "a line");
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].ok("One line."); await tick();
    e.tab();
    const note = e.doc;
    box.followUp(e.view, talk, "longer please");
    box.stop(talk);
    eq("stop (taken): stopped, off the board, kept as a message (your line stays empty), the note as it was", [sent[1].stopped, tasks.board.size, tasks.desk.view(talk).held.map(h => [h.text, h.why]), tasks.follow.drafts.get(talk), tasks.desk.view(talk).rounds.length, e.doc === note],
      [1, 0, [["longer please", "stopped"]], undefined, 1, true]);
  }

  // Privacy holds for questions asked in a box: the properties never go along, and AI off is checked when it is really sent
  {
    const { tasks, sent, editor, s } = setup();
    const e = editor("---\nprivateField: FAKE_PRIVATE_123\n---\n\n;;;outline\n\nafter", 0, "Work/plan.md");
    const at = e.doc.indexOf(";;;");
    e.moveTo(at + ";;;outline".length);
    tasks.send(e.view, at, "outline", true);
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].ok("1. a\n2. b"); await tick();
    e.tab();
    box.followUp(e.view, talk, "more detail on this note");
    eq("privacy: a deep question in the box takes the note along, never its properties", [sent[1].prompt.includes("1. a\n2. b⟨HERE⟩"), sent[1].prompt.includes("FAKE_PRIVATE_123"), sent[1].prompt.includes("privateField")], [true, false, false]);
    box.followUp(e.view, talk, "waits for the answer");
    s.aiOffPaths = ["Work"];
    sent[1].ok("detail"); await tick(); await tick(); await tick();
    eq("privacy: the folder was turned off before the waiting one's turn → not sent, kept as a message that says AI is off", [sent.length, tasks.board.size, tasks.desk.view(talk).held.map(h => [h.text, h.why])], [2, 0, [["waits for the answer", "AI_OFF"]]]);
  }
})();

// quote cards (user, 12-18): one part goes as it is, several are numbered in the order they were quoted
{
  eq("quotes: none, one, several", [joinQuotes([]), joinQuotes(["甲"]), joinQuotes(["甲", "乙"])], ["", "甲", "[1] 甲\n\n[2] 乙"]);
  eq("quotes: at most five", QUOTES_MAX, 5);
}
