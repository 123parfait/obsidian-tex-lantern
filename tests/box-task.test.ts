// Requests from the request box (0.5.3): nothing of the request is in the note, the answer goes to one point.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";

await (async () => {
  const k = setup();
  const e = k.editor("Intro\n\nend", 7);
  const t = k.tasks.sendAt(e.view, 7, "two things", false);
  eq("box quick: a task, the note unchanged, a point mark at the place", [typeof t === "object", e.doc, e.marks.map(m => [m.from, m.to, !!m.point])], [true, "Intro\n\nend", [[7, 7, true]]]);
  eq("box quick: the prompt carries the request", k.sent.length === 0 ? "" : k.sent[0].prompt.includes("two things"), true);
  await tick();
  k.sent[0].ok("One thing. Another thing."); await tick();
  e.moveTo(7);
  eq("box quick ready: gray answer at the point", [e.ghost?.id, e.answer], ["task", "One thing. Another thing."]);
  eq("box quick: Tab puts the answer in at the point, nothing else changes", [e.tab(), e.doc, k.tasks.board.size], [true, "Intro\n\nOne thing. Another thing.end", 0]);
  eq("box quick: one undo gives the note as it was (no request comes back)", [e.undo(), e.doc], [true, "Intro\n\nend"]);
})();

await (async () => {
  const k = setup();
  const e = k.editor("Intro\n\nend", 7);
  k.tasks.sendAt(e.view, 7, "first", false);
  e.moveTo(0); e.type("New "); // writing above moves the place along
  eq("box: the point follows edits before it", e.marks.map(m => m.from), [11]);
  e.moveTo(11); e.type("x");
  eq("box: typing at the point does not lose the task", [e.marks.length, e.doc], [1, "New Intro\n\nxend"]);
  // user 12-27: a new question never takes an old discussion away, nor stops one AI is still at
  await tick();
  eq("box: asked again at the same place, the older one stays and AI goes on with it", [typeof k.tasks.sendAt(e.view, e.marks[0].from, "second", false), k.tasks.board.size, k.sent[0].stopped, e.marks.length], ["object", 2, 0, 2]);
})();

await (async () => {
  const k = setup();
  const e = k.editor("Say hello wrld here", 0);
  const t = k.tasks.sendAt(e.view, 14, "fix spelling", false, undefined, { from: 4, to: 14 });
  eq("box on selected text: the task knows the text, the note unchanged", [typeof t === "object" && t.selected, e.doc], ["hello wrld", "Say hello wrld here"]);
  await tick();
  k.sent[0].ok("hello world"); await tick();
  e.moveTo(14);
  eq("box on selection: one Tab changes only the selected text", [e.tab(), e.doc], [true, "Say hello world here"]);
  eq("box on selection: one undo gives the old text", [e.undo(), e.doc], [true, "Say hello wrld here"]);
})();

await (async () => {
  const k = setup();
  const e = k.editor("Say hello wrld here", 0);
  k.tasks.sendAt(e.view, 14, "fix", false, undefined, { from: 4, to: 14 });
  e.moveTo(6); e.type("X");
  eq("box on selection: changing the selected text cancels the request", [e.marks.length], [0]);
})();

await (async () => {
  const k = setup();
  const e = k.editor("---\ntitle: a\n---\nBody", 8);
  eq("box: never from the properties block", k.tasks.sendAt(e.view, 8, "x", false), "AI_OFF");
  eq("box: an empty request is not sent", k.tasks.sendAt(e.view, 20, "  ", false), "PLACE");
  k.may.ask = false;
  eq("box: AI not allowed now", k.tasks.sendAt(e.view, 20, "x", false), "NO_AI");
  k.may.ask = true;
  k.s.aiOffPaths = ["a.md"];
  eq("box: AI off for this note: nothing leaves", [k.tasks.sendAt(e.view, 20, "x", false), k.sent.length], ["AI_OFF", 0]);
})();

await (async () => {
  const k = setup();
  const e = k.editor("Intro\n\nend", 7);
  const t = k.tasks.sendAt(e.view, 7, "think about this", true);
  // nothing opens by itself (user 12-20): its 灯痕 says it is thinking, and no gray text either
  eq("box deep: sent, nothing opens and nothing shows at the place, the note unchanged", [typeof t === "object" && t.mode, e.open.length, k.tasks.ghost(e.v.state), e.doc], ["deep", 0, null, "Intro\n\nend"]);
  await tick(); k.sent[0].ok("Some thoughts."); await tick();
  eq("box deep: ready, the cursor at its place: still no gray text (the box is where it is read)", [k.tasks.ghost(e.v.state), e.open.length], [null, 0]);
  e.openBox();
  eq("box deep: a click on its 灯痕 opens it there", e.open.length, 1);
})();

// A quick one at its place (user 12-20): nothing while it waits or before its first words, then only the words
await (async () => {
  const k = setup();
  const e = k.editor("Intro\n\nend", 5);
  k.tasks.sendAt(e.view, 5, "go on", false);
  const g = () => k.tasks.ghost(e.v.state)?.items[0];
  eq("box quick: while it is written nothing shows at the place, only its lantern", [g()?.insert, g()?.hint], ["", ""]);
  await tick(); k.sent[0].ok("and on."); await tick();
  eq("box quick: ready → its gray text at the place, to take with Tab", [g()?.insert.includes("and on."), e.open.length], [true, 0]);
})();

await (async () => {
  const k = setup();
  const e = k.editor("Intro words here\n\nend", 18);
  k.tasks.sendAt(e.view, 18, "go on", false);
  // the tab shows another note for a while, then this note again (as it was): the point is found again
  const text = e.doc;
  k.paths.set(e.v.key, "b.md");
  e.v.dispatch({ changes: { from: 0, to: e.doc.length, insert: "another note" } });
  k.paths.set(e.v.key, "a.md");
  e.v.dispatch({ changes: { from: 0, to: e.doc.length, insert: text } });
  k.tasks.restore(e.view);
  eq("box: back in the note, the point is at its place again", e.marks.map(m => [m.from, !!m.point]), [[18, true]]);
})();

await (async () => {
  const k = setup();
  const e = k.editor("Start\nmore", 0);
  k.tasks.sendAt(e.view, 0, "title", false);
  k.paths.set(e.v.key, "b.md");
  e.v.dispatch({ changes: { from: 0, to: e.doc.length, insert: "another note" } });
  k.tasks.restore(e.view);
  eq("box: a point at the very start never shows in the next note", [e.marks.length, k.tasks.board.size], [0, 1]);
  const f = k.editor("one two three", 4);
  k.tasks.sendAt(f.view, 4, "x", false);
  f.v.dispatch({ changes: { from: 0, to: 13 } });
  eq("box: its text cut as a whole: the request ends (never put somewhere by guessing)", f.marks.length, 0);
})();
