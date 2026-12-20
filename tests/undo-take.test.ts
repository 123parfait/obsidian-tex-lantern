// Ctrl+Z right after an answer was taken (0.5.2, found in 0.5.1): the request comes back with its ready answer, as
// before the Tab, and no "already in the note" place is left on it. Ctrl+Y takes it again.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";

await (async () => {
  // ";;" taken with Tab
  {
    const k = setup();
    const e = k.editor("Intro\n\n", 7);
    e.type(";;abc thing");
    e.tab(); await tick();
    k.sent[0].ok("ANSWER ONE"); await tick();
    e.moveTo(e.marks[0].to);
    e.tab(); await tick();
    eq(";; taken: answer in, its place kept", [e.doc, e.anchors.length, k.tasks.board.size], ["Intro\n\nANSWER ONE", 1, 0]);
    e.undo(); await tick();
    eq(";; undo: the request is back, marked, with its task ready again; no place left on it", [e.doc, e.marks.map(m => [m.from, m.to]), e.anchors.length, k.tasks.board.list().map(t => t.state)], ["Intro\n\n;;abc thing", [[7, 18]], 0, ["ready"]]);
    e.moveTo(18);
    eq(";; undo: at the request the gray answer shows again, not a box of a taken answer", [e.ghost?.id, e.ghost?.insert], ["task", "ANSWER ONE"]);
    eq(";; undo: the round is not taken any more", k.tasks.talks.get(k.tasks.board.list()[0].talk)?.rounds.map(r => r.taken), [false]);
    e.redo(); await tick();
    eq(";; redo: taken again", [e.doc, e.anchors.length, e.marks.length, k.tasks.board.size], ["Intro\n\nANSWER ONE", 1, 0, 0]);
    e.undo(); await tick();
    e.moveTo(18);
    eq(";; undo again, Tab again: the same answer, nothing left over", [e.tab(), e.doc], [true, "Intro\n\nANSWER ONE"]);
    await tick();
    // Written above in between: the request still comes back at its own place
    e.moveTo(0); e.type("Top ");
    e.undo(); await tick(); // the typing
    e.moveTo(0); e.type("Top ");
    eq("typed above after the take", e.doc, "Top Intro\n\nANSWER ONE");
    e.undo(); await tick(); e.undo(); await tick();
    eq("undo the typing, then the take: request back at its place", [e.doc, e.marks.map(m => e.doc.slice(m.from, m.to))], ["Intro\n\n;;abc thing", [";;abc thing"]]);
  }
  // Not kept any more (only the last 20 takes are): the request comes back as a line not sent yet (no old answer, no box)
  {
    const k = setup();
    const e = k.editor("Intro\n\n", 7);
    e.type(";;abc thing");
    e.tab(); await tick();
    k.sent[0].ok("ANSWER ONE"); await tick();
    e.moveTo(e.marks[0].to); e.tab(); await tick();
    (k.tasks.stash as unknown as { gone: Map<number, unknown> }).gone.clear();
    e.undo(); await tick(); await tick();
    e.moveTo(0); e.moveTo(18);
    eq("undo of a take no longer kept: only the text, no task, no mark, no place", [e.doc, k.tasks.board.size, e.marks.length, e.anchors.length], ["Intro\n\n;;abc thing", 0, 0, 0]);
    e.type("!");
    eq("undo of a take no longer kept: it is a request like any typed one (Tab sends it)", [e.ghost?.id, e.tab(), k.sent.length], ["ask", true, 2]);
  }
  // ";;;" put in from its box
  {
    const k = setup();
    const e = k.editor("Intro\n\n", 7);
    e.type(";;;why so");
    e.tab(); await tick();
    k.sent[0].ok("BECAUSE."); await tick();
    e.moveTo(e.marks[0].to); await tick();
    const opened = e.open.length;
    eq(";;; box: Tab puts the answer in", [opened > 0, e.tab(), e.doc], [true, true, "Intro\n\nBECAUSE."]);
    await tick();
    e.undo(); await tick();
    eq(";;; undo: the request is back with its ready discussion, no place on it", [e.doc, e.marks.length, e.anchors.length, k.tasks.board.list().map(t => t.state)], ["Intro\n\n;;;why so", 1, 0, ["ready"]]);
  }
  // Another round put in where the taken answer still stands as it was: it takes that answer's place (user, 12-18)
  for (const changed of [false, true]) {
    const k = setup();
    const e = k.editor("Intro\n\n", 7);
    e.type(";;;why so");
    e.tab(); await tick();
    k.sent[0].ok("BECAUSE."); await tick();
    e.moveTo(e.marks[0].to); await tick();
    e.tab(); await tick();
    const talk = e.anchors[0].talk;
    if (changed) { e.moveTo(10); e.type("!"); }
    e.moveTo(0);
    k.tasks.followUp(e.view, talk, "shorter"); await tick();
    k.sent[1].ok("SHORT."); await tick(); await tick();
    const rounds = k.tasks.desk.view(talk).rounds;
    eq(`another round (${changed ? "answer changed" : "answer as taken"}): two rounds`, rounds.map(r => r.answer), ["BECAUSE.", "SHORT."]);
    eq(`put in (${changed ? "changed: below it" : "unchanged: in its place"}), cursor stays`, [k.tasks.put(e.view, talk, 1), e.doc, e.sel[0]],
      changed ? [true, "Intro\n\nBEC!AUSE.\n\nSHORT.", 0] : [true, "Intro\n\nSHORT.", 0]);
    if (!changed) {
      eq("replaced: its place is the new answer, the old round is not taken any more", [e.doc.slice(e.anchors[0].from, e.anchors[0].to), k.tasks.desk.view(talk).rounds.map(r => r.taken)], ["SHORT.", [false, true]]);
      e.undo(); await tick();
      eq("replaced: one undo gives the old answer back", e.doc, "Intro\n\nBECAUSE.");
    }
  }
})();
