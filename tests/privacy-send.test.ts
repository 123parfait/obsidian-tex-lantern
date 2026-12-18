// 0.5.1 P0: what may leave. (1) The properties block at the top of a note never goes along as "text near the
// request": only what settings › AI context allows, and that is decided when a request is really sent. (2) The one
// check right before sending: a request that waited in the queue, a retry and a follow-up are all held back when AI
// was turned off for their note (or altogether) meanwhile. All notes here are made up.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { bodyStart } from "../src/context/identity";
import { picturesNear } from "../src/context/images";
import { buildNew, textAfter, textBefore } from "../src/context/request";
import { aiErrorText, aiHintText } from "../src/services/ai-errors";
import { talkBlockHost } from "../src/services/task-hosts";
import { knownAndOn, runTask } from "../src/services/task-runner";

const SECRET = "FAKE_PRIVATE_123";
const NOTE = `---\nprivateField: ${SECRET}\ncover: "![[secret-cover.png]]"\ntags: [privateTag]\n---\n\n# Results\n\n`;

await (async () => {
  // where the note's own text begins
  {
    const doc = (t: string) => ({ length: t.length, sliceString: (a: number, b?: number) => t.slice(a, b) });
    eq("body: after the properties block", [bodyStart(doc(NOTE)), NOTE.slice(bodyStart(doc(NOTE)), bodyStart(doc(NOTE)) + 10)], [NOTE.indexOf("\n\n# Results") + 1, "\n# Results"]);
    eq("body: no block, a rule line, a block that never closes", [bodyStart(doc("text")), bodyStart(doc("---\n\ntext after a line")), bodyStart(doc("--- \na: 1\n---\n"))], [0, 0, 0]);
    eq("body: Windows line ends", bodyStart(doc("---\r\na: 1\r\n---\r\nbody")), "---\r\na: 1\r\n---\r\n".length);
    const long = "---\n" + "k: v\n".repeat(3000) + `p: ${SECRET}\n---\nbody`;
    eq("body: a very long block is still found whole", long.slice(bodyStart(doc(long))), "body");
    const d = doc(NOTE + "above ;;;q below");
    const at = d.length - " below".length - 4, to = at + 4;
    eq("slices: text before and after never reach into the properties", [textBefore(d, at, 9000).includes(SECRET), textBefore(d, at, 9000).includes("# Results"), textAfter(d, to, 3000)], [false, true, " below"]);
    eq("slices: a place inside the properties has nothing before it, and after it only the note's text", [textBefore(d, 10, 9000), textAfter(d, 10, 9000).includes(SECRET), textAfter(d, 10, 9000).includes("# Results")], ["", false, true]);
    for (const deep of [false, true]) for (const selected of [undefined, "above"]) for (const request of ["summary", ""]) {
      const b = buildNew(d, { request, deep, math: false, at, to, ...(selected === undefined ? {} : { selected }), where: "text", rules: [], style: "" });
      eq(`prompt (deep ${deep}, selected ${selected !== undefined}, request "${request}"): no property value in it`, b.prompt.includes(SECRET) || b.prompt.includes("privateField") || b.prompt.includes("secret-cover"), false);
    }
    eq("pictures: one named in a property is not a picture near the request", picturesNear(doc(NOTE + "![[plot.png]]\n;;;q"), NOTE.length + 14, NOTE.length + 18).send.map(e => e.link), ["plot.png"]);
  }

  // the real path: every kind of request from a note with private properties
  {
    const { tasks, sent, editor, s } = setup();
    const all = () => sent.map(x => x.prompt).join("\n@@\n");
    const e = editor(NOTE + "Some text.\n;;;summary");
    tasks.send(e.view, e.doc.indexOf(";;;"), "summary", true);
    eq("deep request with the defaults: the title, heading and tags go, the other properties do not", [sent[0].prompt.includes(SECRET), sent[0].prompt.includes("privateField"), sent[0].prompt.includes("privateTag"), sent[0].prompt.includes("Results")], [false, false, true, true]);
    sent[0].ok("An answer."); await tick();
    tasks.followUp(e.view, tasks.board.list()[0].talk, "why?"); await tick();
    eq("a follow-up: still no property", [sent.length, sent[1].prompt.includes(SECRET)], [2, false]);
    sent[1].ok("Because."); await tick();
    const q = editor(NOTE + ";;one line", undefined, "b.md");
    tasks.send(q.view, q.doc.indexOf(";;"), "one line");
    const c = editor(NOTE + "Text to go on from;;", undefined, "c.md");
    tasks.send(c.view, c.doc.indexOf(";;"), "");
    eq("quick request and go-on-writing right under the properties: nothing of them", [sent.length, all().includes(SECRET), all().includes("privateField")], [4, false, false]);
    sent[2].ok("x"); sent[3].ok("y"); await tick();
    s.aiContext.props = true;
    const p = editor(NOTE + ";;;with props", undefined, "d.md");
    tasks.send(p.view, p.doc.indexOf(";;;"), "with props", true); await tick();
    const last = sent[sent.length - 1].prompt;
    eq("other properties turned on: they go as the one line about the note, and only there", [last.includes(`privateField: ${SECRET}`), last.split(SECRET).length - 1], [true, 1]);
    s.aiContext.props = false;
  }

  // what is said about the note is chosen when it is really sent
  {
    const { tasks, sent, editor, s } = setup();
    s.aiParallelCli = 1; s.aiContext.props = true;
    const a = editor(";;;first"), b = editor(NOTE + ";;;second", undefined, "Private title.md");
    tasks.send(a.view, 0, "first", true);
    tasks.send(b.view, b.doc.indexOf(";;;"), "second", true);
    eq("queue: the second request waits", [sent.length, tasks.board.list().map(t => t.state)], [1, ["running", "queued"]]);
    s.aiContext.props = false; s.aiContext.title = false; s.aiContext.tags = false;
    sent[0].ok("done"); await tick();
    eq("queue: turned off while it waited, so the title, tags and properties do not go", [sent.length, sent[1].prompt.includes(SECRET), sent[1].prompt.includes("Private title"), sent[1].prompt.includes("privateTag"), sent[1].prompt.includes("Results")], [2, false, false, false, true]);
  }

  // a folder turned off while a request waits in the queue
  {
    const { tasks, sent, editor, s, failures } = setup();
    s.aiParallelCli = 1;
    const a = editor(";;;first", undefined, "Open/a.md"), b = editor("private words\n;;;second", undefined, "Diary/b.md");
    tasks.send(a.view, 0, "first", true);
    tasks.send(b.view, b.doc.indexOf(";;;"), "second", true);
    s.aiOffPaths = ["Diary/"];
    sent[0].ok("done"); await tick(); await tick();
    const t = tasks.board.list().find(x => x.note === "Diary/b.md");
    eq("queue: its turn comes, AI is off for its folder now, so it is not sent", [sent.length, t?.state, t?.error, failures()], [1, "failed", "AI_OFF", []]);
    eq("queue: the note is untouched and the request says why", [b.doc, aiHintText("AI_OFF").includes("没有发出去"), aiErrorText("AI_OFF").includes("AI")], ["private words\n;;;second", true, true]);
    // a retry is held back the same way, as long as the rule stands
    tasks.board.again(t!.id); await tick(); await tick();
    eq("retry: still not sent", [sent.length, tasks.board.get(t!.id)?.state, tasks.board.get(t!.id)?.error], [1, "failed", "AI_OFF"]);
    s.aiOffPaths = [];
    tasks.board.again(t!.id); await tick();
    eq("retry: the rule is gone, it is sent", [sent.length, sent[1]?.prompt.includes("second")], [2, true]);
  }

  // P0 (user, 12-18): a waiting request whose place is lost must still be checked against the note it came from.
  // 1 a request is at work; 2 one in another note waits; 3 that folder is turned off; 4 its note changed outside, so
  // its request is not found again; 5 its place is cleared; 6 the first one finishes → the second must NOT be sent
  {
    const { tasks, sent, editor, s, paths } = setup();
    s.aiParallelCli = 1;
    const a = editor(";;;first", undefined, "Open/a.md"), b = editor("private words\n;;;second", undefined, "Diary/b.md");
    tasks.send(a.view, 0, "first", true);
    tasks.send(b.view, b.doc.indexOf(";;;"), "second", true);
    const t = tasks.board.list().find(x => x.request === "second")!;
    s.aiOffPaths = ["Diary/"];
    // the tab shows another note for a moment, then the note comes back changed outside: its request is gone
    paths.set(b.v.key, "Open/other.md");
    b.v.dispatch({ changes: { from: 0, to: b.doc.length, insert: "other note" } });
    paths.set(b.v.key, "Diary/b.md");
    b.v.dispatch({ changes: { from: 0, to: b.doc.length, insert: "private words, changed elsewhere\nno request here" } });
    tasks.restore(b.view);
    eq("P0 lost place: its place is cleared, but the path it came from is kept", [t.note, t.paths], ["", ["Diary/b.md"]]);
    sent[0].ok("done"); await tick(); await tick();
    eq("P0 lost place: the first finishes, the second is NOT sent", [sent.length, sent.some(x => x.prompt.includes("private words"))], [1, false]);
    // with the rule gone it is still not sent: which note it is cannot be told for sure any more
    s.aiOffPaths = [];
    if (tasks.board.get(t.id)) { tasks.board.again(t.id); await tick(); await tick(); }
    eq("P0 lost place: no rule, but no note known either → still not sent", sent.length, 1);
  }

  // the one check right before sending, alone: the place may be lost (note ""), the path it came from still decides
  {
    const asked: string[] = [];
    const host = { settings: () => ({ aiOffPaths: ["Diary/"] }), mayAsk: () => true, ask: (p: string) => { asked.push(p); return Promise.resolve("x"); } } as unknown as Parameters<typeof runTask>[0];
    const task = (note: string, paths: string[]) => ({ id: 1, talk: 1, mode: "quick", note, paths, prompt: "secret", asking: "q", round: 0, auto: false, math: false }) as unknown as Parameters<typeof runTask>[1];
    const h = {} as Parameters<typeof runTask>[2];
    const why = (p: Promise<string>) => p.then(() => "sent", (e: Error) => e.message);
    eq("P0 check: place lost, path in an AI-off folder → not sent", await why(runTask(host, task("", ["Diary/b.md"]), h)), "AI_OFF");
    eq("P0 check: no path known → not sent", [await why(runTask(host, task("", []), h)), await why(runTask(host, task("", [""]), h))], ["NO_NOTE", "NO_NOTE"]);
    eq("P0 check: nothing reached the AI", asked.length, 0);
    eq("P0 check: known and allowed", [knownAndOn(["Open/a.md"], ["Diary/"]), knownAndOn(["Open/a.md", "Diary/a.md"], ["Diary/"]), knownAndOn([], [])], [true, false, false]);
  }

  // a path not known at all is never taken as allowed
  {
    const { tasks, sent, editor, s } = setup();
    const e = editor("words\n;;;question", undefined, "");
    tasks.send(e.view, e.doc.indexOf(";;;"), "question", true); await tick(); await tick();
    const t = tasks.board.list()[0];
    eq("no path: not sent", [sent.length, t ? t.error : "none"], [0, t ? "NO_NOTE" : "none"]);
    eq("no path: said plainly", [aiHintText("NO_NOTE"), aiErrorText("NO_NOTE").includes("哪篇笔记")], ["⚠ 没发出去：找不到它属于哪篇笔记", true]);
    void s;
  }

  // renamed into a folder where AI is off while it waits: the old and the new path both count
  {
    const { tasks, sent, editor, s } = setup();
    s.aiParallelCli = 1;
    const a = editor(";;;first", undefined, "Open/a.md"), b = editor(";;;second", undefined, "Open/b.md");
    tasks.send(a.view, 0, "first", true);
    tasks.send(b.view, 0, "second", true);
    s.aiOffPaths = ["Diary/"];
    tasks.renamed("Open/b.md", "Diary/b.md");
    const t = tasks.board.list().find(x => x.request === "second")!;
    sent[0].ok("done"); await tick(); await tick();
    eq("renamed into an AI-off folder while waiting: not sent; both paths are kept", [sent.length, t.paths, t.error], [1, ["Open/b.md", "Diary/b.md"], "AI_OFF"]);
    // and back out again: it was in an AI-off folder once while it waited, so it stays held until asked again by you
    s.aiOffPaths = ["Open/"];
    tasks.renamed("Diary/b.md", "Elsewhere/b.md");
    tasks.board.again(t.id); await tick(); await tick();
    eq("any path it had in an AI-off folder holds it back", sent.length, 1);
  }

  // follow-ups: at once, typed ahead, after a failure, and under an answer you took
  {
    const { tasks, sent, editor, s } = setup();
    const e = editor("words\n;;;question", undefined, "Diary/c.md");
    tasks.send(e.view, e.doc.indexOf(";;;"), "question", true);
    const talk = tasks.board.list()[0].talk, id = tasks.board.list()[0].id, host = talkBlockHost(tasks);
    host.followUp(e.view, talk, "typed ahead");
    s.aiOffPaths = ["Diary"];
    sent[0].ok("An answer."); await tick(); await tick();
    eq("follow-up typed ahead: the folder was turned off before its turn, nothing more is sent", [sent.length, tasks.board.get(id)?.versions.length], [1, 1]);
    const before = e.doc;
    eq("follow-up on a ready answer: refused, nothing sent, the note untouched", [host.followUp(e.view, talk, "why?"), sent.length, e.doc === before], ["off", 1, true]);
    s.aiOffPaths = [];
    eq("the rule is gone: a follow-up goes again", [host.followUp(e.view, talk, "why?"), sent.length], ["sent", 2]);
    s.aiOffPaths = ["Diary"];
    sent[1].no(new Error("SERVER_BUSY")); await tick();
    eq("follow-up after a change that failed: refused as well", [host.followUp(e.view, talk, "again please"), sent.length], ["off", 2]);
  }

  // AI turned off altogether while a request waits
  {
    const { tasks, sent, editor, s, may } = setup();
    s.aiParallelCli = 1;
    const a = editor(";;;first"), b = editor(";;;second", undefined, "b.md");
    tasks.send(a.view, 0, "first", true);
    tasks.send(b.view, 0, "second", true);
    may.ask = false;
    sent[0].ok("done"); await tick(); await tick();
    eq("AI switched off meanwhile: the waiting request is not sent", [sent.length, tasks.board.list().find(x => x.note === "b.md")?.error], [1, "AI_OFF"]);
  }

  // selected text inside the properties is never a request
  {
    const { tasks, sent, editor } = setup();
    const e = editor(NOTE + "body");
    e.select(4, 4 + "privateField".length);
    e.press(";"); e.press(";"); e.type("translate"); e.tab();
    eq("selection in the properties: nothing is sent", [sent.length, tasks.board.size], [0, 0]);
  }

  // a request typed inside the properties block itself: no gray line offers to send it, and nothing is sent
  {
    const { tasks, sent, editor, plugin } = setup();
    const at = NOTE.indexOf("cover:");
    const e = editor(NOTE.slice(0, at) + ";;what is this\n" + NOTE.slice(at) + "body");
    e.view.dispatch({ selection: { anchor: at + ";;what is this".length } });
    const offers = plugin.compute(e.view.state).filter(x => x.id.startsWith("ask")).length;
    tasks.send(e.view, at, "what is this", false);
    eq("request in the properties: not offered, nothing is sent", [offers, sent.length, tasks.board.size], [0, 0, 0]);
  }
})();
