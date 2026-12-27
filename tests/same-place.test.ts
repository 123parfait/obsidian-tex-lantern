// Several questions asked at one place (a lantern alone on a line, asked there again): each is a discussion of its
// own. A new one never takes an old one away: both stay in the note, in the list and on disk, also after a restart.
import { eq } from "./harness";
import { lampsIn } from "../src/services/task-hosts";
import { toggleLamp } from "../src/editor/lamps";
import { setup, tick } from "./task-kit";

type Kit = ReturnType<typeof setup>;
type Ed = ReturnType<Kit["editor"]>;
const lamps = (k: Kit, e: Ed) => lampsIn(k.tasks, e.v.state).map(l => [l.request, l.at, l.box] as const);
const kept = (k: Kit) => k.tasks.history.store.list().map(t => [t.rounds[0].request, !!t.lost] as const).sort();
const ask = (k: Kit, e: Ed, pos: number, q: string, deep: boolean) => { const t = k.tasks.sendAt(e.view, pos, q, deep); if (typeof t === "string") throw new Error(t); return t; };
const start = async (doc: string, at: number) => { const k = setup(); await k.tasks.loadHistory(); return { k, e: k.editor(doc, at) }; };
const later = (k: Kit, doc: string) => { const n = setup(); n.hist.text = k.hist.text; return { n, open: async () => { await n.tasks.loadHistory(); const e = n.editor(doc); await tick(); await tick(); return e; } }; };

for (const [first, second] of [[true, true], [true, false], [false, true], [false, false]]) await (async () => {
  const name = `${first ? ";;;" : ";;"} then ${second ? ";;;" : ";;"}`, NOTE = "Morning coffee\n\n\n\nThe end of it";
  const { k, e } = await start(NOTE, 16);
  const a = ask(k, e, 16, "one", first); await tick();
  k.sent[0].ok("The first answer, which matters."); await tick();
  const b = ask(k, e, 16, "two", second); await tick();
  eq(`${name}: both are there while AI thinks`, [k.tasks.board.size, lamps(k, e).map(l => l[0])], [2, ["one", "two"]]);
  k.sent[1].ok("The second answer, another one."); await tick(); await tick();
  e.moveTo(16);
  eq(`${name}: the older one is read in its box, the newer one as it always was`, lamps(k, e), [["one", 16, true], ["two", 16, second]]);
  eq(`${name}: the gray text there is the newer one's`, e.ghost?.task === a.id, false);
  if (!second) eq(`${name}: …and is its answer`, [e.ghost?.task, e.answer], [b.id, "The second answer, another one."]);
  eq(`${name}: both are kept`, kept(k), [["one", false], ["two", false]]);
  await k.tasks.history.flush(); await tick();

  const { n, open } = later(k, NOTE), r = await open();
  eq(`${name}: after a restart both stand there again, the newer one on top`, [lamps(n, r), kept(n)], [[["one", 16, true], ["two", 16, second]], [["one", false], ["two", false]]]);
  // written above while the note was closed
  const m = later(k, "A new line\n" + NOTE), w = await m.open();
  eq(`${name}: …also where the text above grew meanwhile`, [lamps(m.n, w).map(l => [l[0], l[1]]), kept(m.n)], [[["one", 27], ["two", 27]], [["one", false], ["two", false]]]);

  // the newer answer goes in: the older one stays where it was asked, right before it
  e.moveTo(16);
  eq(`${name}: the newer answer goes in`, [k.tasks.put(e.view, b.talk), e.doc.includes("The second answer")], [true, true]);
  eq(`${name}: …the older one still waits there`, [e.marks.length, e.marks[0].id, lamps(k, e).find(l => l[0] === "one")?.[1]], [1, a.id, 16]);
  await k.tasks.history.flush(); await tick();
  const x = later(k, e.doc), y = await x.open();
  eq(`${name}: …and both come back after a restart`, [kept(x.n), lamps(x.n, y).map(l => l[0]).sort()], [[["one", false], ["two", false]], ["one", "two"]]);
  eq(`${name}: undo takes the answer out, both wait again`, [e.undo(), e.doc, e.marks.map(q => q.id)], [true, NOTE, [a.id, b.id]]);
})();

await (async () => {
  const { k, e } = await start("Tea\n\n\nend", 5);
  ask(k, e, 5, "one", true); await tick();
  ask(k, e, 5, "two", false); await tick();
  eq("asked while AI is at the first: nothing is stopped", [k.sent[0].stopped, k.tasks.board.size], [0, 2]);
  k.sent[1].ok("The second came first."); await tick();
  k.sent[0].ok("The first came after it."); await tick(); await tick();
  eq("…and both answers are kept", kept(k), [["one", false], ["two", false]]);
})();

await (async () => {
  const { k, e } = await start("Tea\n\n\nend", 5);
  ask(k, e, 5, "one", false); await tick();
  k.sent[0].no(new Error("no answer")); await tick(); await tick();
  const failed = k.tasks.board.list()[0]?.state;
  ask(k, e, 5, "two", false); await tick();
  eq("one that failed with nothing to show gives way to the new question", [failed, k.tasks.board.list().map(t => t.request)], ["failed", ["two"]]);
})();

await (async () => {
  // three or more on one line, each with its own point
  const { k, e } = await start("Tea\n\n\nend", 5);
  for (const [i, q] of ["one", "two", "three", "four"].entries()) { ask(k, e, 5, q, i % 2 === 0); await tick(); k.sent[i].ok(`Answer number ${i} of the four.`); await tick(); }
  await tick();
  eq("four questions at one place: four discussions", [kept(k).length, lamps(k, e).map(l => l[0])], [4, ["one", "two", "three", "four"]]);
})();

await (async () => {
  // the older one's box is open: the newer one's gray text steps aside, and Tab takes the answer you are looking at
  const { k, e } = await start("Tea\n\n\nend", 5);
  const a = ask(k, e, 5, "one", false); await tick(); k.sent[0].ok("The first answer, which matters."); await tick();
  const b = ask(k, e, 5, "two", false); await tick(); k.sent[1].ok("The second answer, another one."); await tick(); await tick();
  const lamp = (q: string) => lampsIn(k.tasks, e.v.state).find(l => l.request === q)!;
  toggleLamp(e.view, lamp("one")); await tick();
  eq("a click on the older lantern: its box, no gray text of the other", [e.open, e.ghost?.task === b.id], [[a.talk], false]);
  toggleLamp(e.view, lamp("one")); await tick();
  eq("a second click folds it: the newer one's gray text again", [e.open, e.ghost?.task], [[], b.id]);
  toggleLamp(e.view, lamp("one")); await tick();
  eq("Tab with that box open puts in the older one's answer", [e.keydown("Tab"), e.doc.includes("The first answer"), e.doc.includes("The second answer")], [true, true, false]);
  eq("…and the newer one still waits", [e.marks.map(m => m.id), kept(k)], [[b.id], [["one", false], ["two", false]]]);
})();

await (async () => {
  // Esc goes back, it never removes: closed, closed again and again, the answer is still kept
  const { k, e } = await start("Tea\n\n\nend", 5);
  ask(k, e, 5, "one", false); await tick(); k.sent[0].ok("The first answer, which matters."); await tick(); await tick();
  e.moveTo(5);
  e.keydown("Escape"); e.keydown("Escape"); e.keydown("Escape"); await tick();
  eq("Esc three times at a ready answer: its lantern and its record stay", [lamps(k, e).map(l => l[0]), kept(k)], [["one"], [["one", false]]]);
  const s = await start("The wether is nice.\nend", 0);
  const t = s.k.tasks.sendAt(s.e.view, 19, "fix it", false, undefined, { from: 0, to: 19 }); await tick();
  s.k.sent[0].ok("The weather is nice."); await tick(); await tick();
  s.e.moveTo(19);
  s.e.keydown("Escape"); s.e.keydown("Escape"); await tick();
  eq("…a rewrite you do not want: the text is not left selected (the next key would replace it), the answer stays in the list", [typeof t, s.e.doc, s.e.sel, kept(s.k)], ["object", "The wether is nice.\nend", [19, 19], [["fix it", false]]]);
})();

await (async () => {
  // AI asked you something, you replied, and stopped that round: its question and the discussion stay
  const { k, e } = await start("Tea\n\n\nend", 5);
  const t = ask(k, e, 5, "one", false); await tick(); k.sent[0].ok("<ask>Which tea?</ask>"); await tick(); await tick();
  k.tasks.followUp(e.view, t.talk, "green"); await tick();
  k.tasks.follow.stop(t.talk); await tick();
  eq("stopped after a reply to AI's question: nothing of it is lost", [k.tasks.board.list().map(x => [x.state, x.asked]), kept(k)], [[["ready", "Which tea?"]], [["one", false]]]);
})();
