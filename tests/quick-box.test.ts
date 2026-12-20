// A ";;" answer ready as gray text: the AI key opens it as a discussion box, to pick sentences from (0.5.2, user 12-18).
// The gray text itself stays for typing: Tab takes it all, the arrows move the cursor as always.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";

await (async () => {
  const k = setup();
  const e = k.editor("Intro\n\n", 7);
  e.type(";;two things"); e.tab(); await tick();
  k.sent[0].ok("One thing. Another thing."); await tick();
  e.moveTo(e.marks[0].to);
  eq(";; ready: gray text, no box", [e.ghost?.id, e.open], ["task", []]);
  eq(";; ready, AI key: its box opens (to pick from), the note unchanged", [e.keydown("Alt-/"), e.open.length, e.ghost?.id, e.doc], [true, 1, "task-box", "Intro\n\n;;two things"]);
  eq(";; in its box: Tab puts the whole answer in, as from the gray text", [e.tab(), e.doc], [true, "Intro\n\nOne thing. Another thing."]);
  // ArrowDown elsewhere is the editor's
  e.moveTo(0);
  eq("↓ on a line with no open box under it: not taken", e.keydown("ArrowDown"), false);
})();
