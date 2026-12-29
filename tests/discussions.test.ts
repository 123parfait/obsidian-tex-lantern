// 0.5.1: discussions. Each request opens one where it stands; a request on the line right below it (no empty line
// between) goes on with it and AI gets what was said before in it. Discussions never share memory, run side by side,
// and the requests of one discussion run in order. Neutral made-up content only.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { KEEP_TOTAL, RECALL_ANSWER, RECALL_LAST, RECALL_TOTAL, RECALL_WHOLE, Talks, clip } from "../src/discuss/talks";
import { TaskBoard } from "../src/tasks/board";
import { addAnswer } from "../src/discuss/rounds";
import { withEarlier } from "../src/context/prompts";
import { sentText } from "../src/services/follow-sent";

// The memory of a discussion on its own
{
  const talks = new Talks(), big = (i: number) => "a" + i + " " + "x".repeat(1000);
  for (let i = 1; i <= 8; i++) talks.answered(1, "a.md", 10 + i, "q" + i, big(i));
  const r = talks.recall(1);
  eq("talks: long rounds: the first one and the last few go back", r.map(x => x.request), ["q1", ...[4, 5, 6, 7, 8].map(i => "q" + i)]);
  eq("talks: last few = 5", RECALL_LAST, 5);
  for (let i = 9; i <= 14; i++) talks.answered(1, "a.md", 10 + i, "q" + i, big(i));
  eq("talks: past 10 rounds every one stays, in order", talks.get(1)?.rounds.map(x => x.request), Array.from({ length: 14 }, (_, i) => "q" + (i + 1)));
  eq("talks: what goes back does not grow with them", talks.recall(1).map(x => x.request), ["q1", ...[10, 11, 12, 13, 14].map(i => "q" + i)]);
  eq("talks: another discussion knows nothing of it", talks.recall(2), []);
  talks.taken(1, 24, big(14));
  talks.ended(1, 24); talks.ended(1, 23);
  eq("talks: a task that ends without its answer going in is not remembered; a taken one is", talks.get(1)?.rounds.map(x => x.request).slice(-2), ["q12", "q14"]);
  eq("talks: the answer taken last", talks.lastTaken(1), big(14));
  talks.answered(5, "a.md", 50, "only", "x"); talks.ended(5, 50);
  eq("talks: nothing left → the discussion is gone", talks.get(5), undefined);
}
{
  const long = "长".repeat(10000);
  eq("talks: a long answer keeps its start and its end", [clip(long, 1000).length < 1010, clip(long, 1000).includes("[…]"), clip("short", 10)], [true, true, "short"]);
  const talks = new Talks();
  for (let i = 0; i < 6; i++) talks.answered(1, "a.md", i + 1, "q" + i, long);
  const r = talks.recall(1), size = r.reduce((n, x) => n + x.request.length + x.answer.length, 0);
  eq("talks: what goes back stays under the cap, each answer cut", [size <= RECALL_TOTAL, r.every(x => x.answer.length <= RECALL_ANSWER + 10), r[0].request], [true, true, "q0"]);
}
{
  // Too much kept: the oldest finished discussions go, never one still at work
  let clock = 0;
  const busy = new Set([1]);
  const talks = new Talks({ now: () => ++clock, keep: 100, busy: id => busy.has(id) });
  talks.answered(1, "a.md", 1, "q", "x".repeat(40));
  talks.answered(2, "a.md", 2, "q", "x".repeat(40));
  talks.answered(3, "a.md", 3, "q", "x".repeat(40));
  eq("talks: over the cap → the oldest finished one goes, one at work stays", [!!talks.get(1), !!talks.get(2), !!talks.get(3)], [true, false, true]);
  talks.answered(3, "a.md", 4, "q2", "x".repeat(400));
  eq("talks: the one just used stays, however long it is", talks.get(3)?.rounds.length, 2);
  eq("talks: the cap is generous by default", KEEP_TOTAL >= 100_000, true);
  talks.moved("a.md", "b.md");
  eq("talks: a renamed note takes its discussions along", talks.inNote("b.md").length, 2);
  talks.deleted("b.md");
  eq("talks: a deleted note takes them away", talks.size, 0);
}

// Something of the discussion stays behind (user, 12-26): AI is told where, and not to take it for never said
{
  const talks = new Talks(), sent = (id: number) => withEarlier("P\nRequest: x", talks.recall(id));
  const said = "This is not the whole discussion";
  for (let i = 1; i <= 6; i++) talks.answered(1, "a.md", i, "q" + i, "a" + i);
  for (let i = 7; i <= 40; i++) talks.answered(4, "a.md", i, "q" + i, "a" + i);
  eq("left out: a short discussion goes whole however many rounds it has, nothing is said", [talks.recall(1).some(r => r.gap || r.cut), sent(1).includes(said), sent(1).includes("left out"), talks.recall(4).length], [false, false, false, 34]);
  // each about a sixth of what goes whole: the 7th does not fit any more
  talks.remove(1);
  for (let i = 1; i <= 7; i++) talks.answered(1, "a.md", i, "q" + i, "x".repeat(RECALL_WHOLE / 6));
  eq("left out: one round", [sent(1).includes("(1 round between [1] and [3] left out here)\n\n[3] Asked: q3"), sent(1).split(said).length], [true, 2]);
  for (let i = 8; i <= 40; i++) talks.answered(1, "a.md", i, "q" + i, "x".repeat(RECALL_WHOLE / 6));
  eq("left out: how many, right where they are missing", sent(1).includes("(34 rounds between [1] and [36] left out here)\n\n[36] Asked: q36"), true);
  eq("left out: never taken for not said, never filled in, a question back when nothing can be said without it", ["never say that it was not discussed", "never fill it in", "were not sent to you this time", "Never use <need> for it", "<ask>"].every(x => sent(1).includes(x)), true);
  eq("left out: a round that is in the prompt already does not count", talks.recall(1, { skip: r => r.request === "q40" }).map(r => r.gap ?? 0), [0, 33, 0, 0, 0, 0]);
  // Older rounds come along from the newest back, without a hole: a correction is never missing next to the old value
  for (let i = 1; i <= 12; i++) talks.answered(6, "a.md", i, "q" + i, i === 5 ? "x".repeat(2900) : i > 7 ? "x".repeat(700) : "short");
  eq("left out: as many of the newest as fit, none skipped", [talks.recall(6).map(x => x.request), talks.recall(6)[1].gap], [["q1", ...[6, 7, 8, 9, 10, 11, 12].map(i => "q" + i)], 4]);
  // Few rounds, but too long all together: the older ones stay behind as well
  for (let i = 1; i <= 6; i++) talks.answered(2, "a.md", 50 + i, "q" + i, "长".repeat(2900));
  const r = talks.recall(2);
  eq("left out: for their length too", [r.length, r[1].gap, r.some(x => x.cut)], [4, 2, false]);
  talks.answered(3, "a.md", 60, "q", "长".repeat(4000));
  eq("left out: only the middle of a long answer", [talks.recall(3)[0].cut, sent(3).includes("[…] stands where"), sent(3).includes("rounds in the middle")], [true, true, false]);
}

// What goes along: the rounds before, right before the request
{
  const p = withEarlier("Intro\nRequest: 英文版", [{ request: "写一句开场白", answer: "大家好", taken: true }]);
  eq("earlier: stands before the request, says what was asked and what came back", [p.indexOf("Earlier in this discussion") < p.indexOf("Request: 英文版"), p.includes("Asked: 写一句开场白"), p.includes('"""大家好"""'), p.includes("put it into the note"), p.endsWith("Request: 英文版")], [true, true, true, true, true]);
  eq("earlier: nothing before → the prompt as it was", withEarlier("P\nRequest: x", []), "P\nRequest: x");
  eq("earlier: a prompt with no request line gets it at the end", withEarlier("note", [{ request: "", answer: "a", taken: false }]).startsWith("note\n\nEarlier"), true);
}

// The queue: requests of one discussion run in order, discussions side by side
{
  const open = new Map<number, (s: string) => void>();
  const board = new TaskBoard({ run: t => new Promise<string>(ok => { open.set(t.id, ok); }), settle: addAnswer });
  const spec = (talk?: number) => ({ mode: "quick" as const, note: "a.md", source: ";;x", request: "x", prompt: "p", math: false, auto: false, ...(talk === undefined ? {} : { talk }) });
  const a = board.add(spec()), b = board.add(spec(a.id)), c = board.add(spec());
  eq("queue: a new discussion is its own", [a.talk, c.talk], [a.id, c.id]);
  eq("queue: a follow-up waits for the request before it; another discussion runs at once", [a.state, b.state, c.state], ["running", "queued", "running"]);
  open.get(a.id)?.("A"); await tick();
  eq("queue: the request before is back → the follow-up runs", b.state, "running");
  eq("queue: busy while it has a task", [board.busy(a.id), board.busy(999)], [true, false]);
}

await (async () => {
  // Typed right below a taken answer: the discussion goes on, AI gets what was said before
  {
    const { tasks, sent, editor } = setup();
    const e = editor("会议记录\n\n;;写一句开场白");
    tasks.send(e.view, e.doc.indexOf(";;"), "写一句开场白");
    eq("talk: the first request has no earlier rounds", sent[0].prompt.includes("Earlier in this discussion"), false);
    sent[0].ok("大家好，我们开始吧。"); await tick();
    e.tab();
    eq("talk: the answer taken has its place", [e.doc, e.anchors.length, e.doc.slice(e.anchors[0].from, e.anchors[0].to)], ["会议记录\n\n大家好，我们开始吧。", 1, "大家好，我们开始吧。"]);
    e.type("\n;;英文版");
    tasks.send(e.view, e.doc.lastIndexOf(";;"), "英文版");
    eq("talk: right below the answer → it goes on, with the round before", [sent.length, sent[1].prompt.includes("Earlier in this discussion"), sent[1].prompt.includes("写一句开场白"), sent[1].prompt.includes("大家好，我们开始吧。")], [2, true, true, true]);
    const t1 = tasks.board.list()[0];
    eq("talk: the same discussion", t1.talk, tasks.talks.list()[0].id);
    sent[1].ok("Hello everyone, let's begin."); await tick();
    e.tab();
    e.type("\n;;再口语化一点");
    tasks.send(e.view, e.doc.lastIndexOf(";;"), "再口语化一点");
    const p = sent[2].prompt;
    eq("talk: the third round knows both before it, oldest first", [p.indexOf("写一句开场白") < p.indexOf("英文版"), p.includes("Hello everyone"), p.indexOf("Earlier") < p.lastIndexOf("Request: 再口语化一点")], [true, true, true]);
    sent[2].ok("Hi all, let's get going."); await tick();
    e.tab();
    // An empty line between: a new discussion
    e.type("\n\n;;列三个待办");
    tasks.send(e.view, e.doc.lastIndexOf(";;"), "列三个待办");
    eq("talk: after an empty line → a new discussion, nothing said in the other one", [sent[3].prompt.includes("Earlier in this discussion"), sent[3].prompt.includes("Asked: ")], [false, false]);
    // Text on the same line before ;; is not a follow-up either
    sent[3].ok("- [ ] 一\n- [ ] 二\n- [ ] 三"); await tick();
    e.tab();
    e.type("\n另外;;总结");
    tasks.send(e.view, e.doc.lastIndexOf(";;"), "总结");
    eq("talk: words before the request on its line → not a follow-up", sent[4].prompt.includes("Earlier in this discussion"), false);
  }

  // Typed right below a request that is still being answered: it waits for that answer, then goes with it
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;第一问");
    tasks.send(e.view, 0, "第一问");
    e.type("\n;;接着问");
    tasks.send(e.view, e.doc.lastIndexOf(";;"), "接着问");
    eq("talk: the follow-up waits (nothing sent yet)", [sent.length, tasks.board.list().map(t => t.state)], [1, ["running", "queued"]]);
    const other = editor("别的笔记里;;另一个", undefined, "b.md");
    tasks.send(other.view, other.doc.indexOf(";;"), "另一个");
    eq("talk: another discussion does not wait", sent.length, 2);
    sent[0].ok("答一"); await tick();
    eq("talk: the answer is back → the follow-up is sent, with it", [sent.length, sent[2]?.prompt.includes('"""答一"""'), sent[2]?.prompt.includes("第一问")], [3, true, true]);
    // The first request deleted (not taken): what it was told is forgotten; the follow-up keeps only its own
    sent[2].ok("答二"); await tick();
    e.v.dispatch({ changes: { from: 0, to: e.doc.indexOf("\n") + 1 } }); await tick();
    const talk = tasks.talks.list()[0];
    eq("talk: a request deleted → its round is gone from the discussion", talk?.rounds.map(r => r.request), ["接着问"]);
  }

  // Something typed on an answer: the answer goes along once, as the round before
  {
    const { tasks, sent, editor } = setup();
    const e = editor(";;一句话");
    tasks.send(e.view, 0, "一句话");
    sent[0].ok("原来的句子"); await tick();
    e.type(";;更短");
    e.tab();
    eq("talk: typed on an answer → that answer is sent once, as the round before", [sent.length, sent[1].prompt.split("原来的句子").length - 1, sent[1].prompt.includes("Earlier in this discussion")], [2, 1, true]);
    sent[1].ok("短句"); await tick();
    eq("talk: both rounds are remembered", tasks.talks.list()[0].rounds.map(r => r.request), ["一句话", "更短"]);
  }

  // A note opened again: the answer you took is found by its text, and the discussion goes on from it
  {
    const { tasks, sent, editor } = setup();
    const e = editor("标题\n\n;;问");
    tasks.send(e.view, e.doc.indexOf(";;"), "问");
    sent[0].ok("答案在这里"); await tick();
    e.tab();
    const again = editor("标题\n\n答案在这里\n;;追问"); await tick();
    eq("talk: found again by its text", again.anchors.map(a => again.doc.slice(a.from, a.to)), ["答案在这里"]);
    tasks.send(again.view, again.doc.indexOf(";;"), "追问");
    eq("talk: and goes on from there", sent[1].prompt.includes('"""答案在这里"""'), true);
    const twice = editor("答案在这里\n答案在这里", undefined, "a.md"); await tick();
    eq("talk: standing twice → not guessed", twice.anchors.length, 0);
    tasks.stop();
    eq("talk: plugin off → every discussion forgotten", tasks.talks.size, 0);
  }
})();

// 「发送预览」 of a long discussion is word for word what goes out, with what is said about the rounds left out
await (async () => {
  const { tasks, sent, editor } = setup();
  const e = editor("Notes.\n;;;why");
  tasks.send(e.view, e.doc.indexOf(";;;"), "why", true);
  const talk = tasks.board.list()[0].talk;
  sent[0].ok("Because."); await tick(); await tick();
  for (let i = 2; i <= 9; i++) { tasks.followUp(e.view, talk, "step " + i); await tick(); sent[i - 1].ok("Done " + i + "." + " More.".repeat(190)); await tick(); await tick(); }
  const preview = sentText(tasks.follow, e.view, talk, "and then?");
  tasks.followUp(e.view, talk, "and then?"); await tick();
  eq("long discussion: the preview is what is sent", [preview === sent[9]?.prompt, preview.includes("(3 rounds between [1] and [5] left out here)")], [true, true]);
})();
