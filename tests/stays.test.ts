// An answer that showed stays when the cursor goes elsewhere (user 12-27: "点到下一行就没了"), and what puts it away: Esc,
// writing on in its line, its discussion opened, its place gone. A stand-in editor and a fake AI only.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { backTo, staysIn } from "../src/editor/stays";
import { closeTask, taskMarks } from "../src/editor/task-marks";
import { openTalk } from "../src/editor/talk-ui";

const DOC = "Coffee.\n\nNext line.\nLast.";
const start = async (doc = DOC, at = 7, sel?: { from: number; to: number }, answer = "Stronger.") => {
  const k = setup(), e = k.editor(doc, at);
  const t = k.tasks.sendAt(e.view, at, "how is it", false, undefined, sel) as { id: number; talk: number };
  await tick(); k.sent[0].ok(answer); await tick(); e.moveTo(at);
  return { k, e, t, stay: () => staysIn(e.v.state).map(x => [x.id === t.id, x.s.insert, x.s.pos]) };
};

await (async () => {
  const { e, t, stay } = await start(), next = DOC.indexOf("Next");
  eq("the cursor is there: it shows as before", [e.ghost?.insert, stay()], ["Stronger.", []]);
  e.moveTo(next);
  eq("elsewhere: it stays, and Tab is not for it", [e.ghost?.task, stay(), e.tab()], [undefined, [[true, "Stronger.", 7]], false]);
  e.type("I "); e.moveTo(0); e.moveTo(next);
  eq("writing in another line leaves it", [e.doc, stay().length], [DOC.replace("Next", "I Next"), 1]);
  e.v.dispatch({ changes: { from: 0, insert: "# Notes\n" }, userEvent: "input.type" });
  eq("a line above it: it moves along", stay(), [[true, "Stronger.", 15]]);
  eq("back to it by a click: Tab takes it", [backTo(e.view, t.id), e.ghost?.insert, stay(), e.tab(), e.doc.split("\n")[1]], [true, "Stronger.", [], true, "Coffee.Stronger."]);
  e.moveTo(0);
  eq("taken: nothing stays", stay(), []);
})();

await (async () => {
  const { e, t, stay } = await start();
  e.v.dispatch({ changes: { from: 7, insert: "\n" }, selection: { anchor: 8 }, userEvent: "input" });
  eq("Enter goes to the next line, the answer stays", stay(), [[true, "Stronger.", 7]]);
  e.v.dispatch({ changes: { from: 0, to: 1, insert: "K" }, userEvent: "input.type" });
  eq("writing on in its line puts it into its lantern, and nothing is lost", [stay(), e.marks.map(m => m.id === t.id)], [[], [true]]);
})();

await (async () => {
  const { e, stay } = await start();
  e.type(" Good");
  eq("writing on at its place: the same", [e.doc.split("\n")[0], stay()], ["Coffee. Good", []]);
})();

await (async () => {
  const { e, t, stay } = await start();
  e.esc(); e.moveTo(DOC.length);
  eq("Esc, then elsewhere: away", stay(), []);
  e.moveTo(7); e.moveTo(DOC.length);
  eq("looked at again: it stays again", stay().length, 1);
  e.v.dispatch({ selection: { anchor: 7 }, effects: openTalk.of(t.talk) });
  eq("its discussion opened: that shows it", [stay(), e.open], [[], [t.talk]]);
  e.moveTo(DOC.length);
  eq("…and left: folded, it is in its lantern", stay(), []);
})();

await (async () => {
  const { e, t, stay } = await start();
  e.moveTo(DOC.length); e.v.dispatch({ effects: closeTask.of(t.id) });
  eq("closed from elsewhere", stay(), []);
  e.moveTo(7); e.moveTo(DOC.length); e.v.dispatch({ changes: { from: 0, to: e.doc.length, insert: "Another note." } });
  eq("another note in this editor: none of it there", [stay(), e.v.state.field(taskMarks)], [[], []]);
})();

await (async () => {
  const { k, e, stay } = await start();
  e.moveTo(DOC.length); k.s.enabled = false; e.moveTo(DOC.length - 1);
  eq("paused: nothing shows", stay(), []);
})();

await (async () => {
  const { e, t, stay } = await start("The model is fast.\n\nNext.", 18, { from: 0, to: 18 }, "The model is quick.");
  e.moveTo(20);
  eq("a rewrite stays too, with its changes", [stay().length, staysIn(e.v.state)[0].s.changes?.hunks.map(h => h.insert)], [1, ["quick"]]);
  eq("…and is taken from there", [backTo(e.view, t.id), e.tab(), e.doc], [true, true, "The model is quick.\n\nNext."]);
})();

await (async () => {
  const k = setup(), e = k.editor(DOC, 7);
  k.tasks.sendAt(e.view, 7, "one", false); await tick(); k.sent[0].ok("First."); await tick(); e.moveTo(7);
  const end = DOC.length; e.moveTo(end);
  k.tasks.sendAt(e.view, end, "two", false); await tick(); k.sent[1].ok("Second."); await tick(); e.moveTo(end); e.moveTo(end - 2);
  eq("two of them: both stay", staysIn(e.v.state).map(x => x.s.insert), ["First.", "Second."]);
  e.moveTo(7);
  eq("at one of them: the other stays", [e.ghost?.insert, staysIn(e.v.state).map(x => x.s.insert)], ["First.", ["Second."]]);
})();
