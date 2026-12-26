// Stage 3 S1 (design baseline 1.0): a discussion's place is found again after the note changed (edited while closed,
// synced, text added or removed around it, renamed); when it cannot be found for sure the discussion is kept as lost,
// never put somewhere by guessing; deleting text never deletes a discussion, and an undo brings it back.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { answerRange, relocate } from "../src/discuss/relocate";
import type { KeptPlace, KeptTalk } from "../src/discuss/history";
import { PLACE_TEXT } from "../src/discuss/history-format";

const saved = (text: string | null) => (text ? (JSON.parse(text) as { talks: KeptTalk[] }).talks : []);
const placeAt = (doc: string, at: number, quote = ""): KeptPlace => ({ at, left: doc.slice(Math.max(0, at - quote.length - PLACE_TEXT), at - quote.length), right: doc.slice(at, at + PLACE_TEXT), ...(quote ? { quote } : {}) });

// ---- the pure search ------------------------------------------------------------------------------------------------
{
  const doc = "# Notes\n\nThe first paragraph talks about light and colour.\n\nThe second one is about sound and echo.\n\nEnd.";
  const at = doc.indexOf("\n\nThe second");
  const p = placeAt(doc, at);
  eq("relocate: unchanged → the same place", relocate(doc, p), at);
  const more = "A new paragraph written at the top while the note was closed.\n\n" + doc + "\n\nMore at the end.";
  eq("relocate: text added far above and below → found, moved along", relocate(more, p), more.indexOf("\n\nThe second"));
  const near = doc.replace("light and colour", "light, colour and shadow");
  eq("relocate: the text just before it changed → found by the text after it", relocate(near, p), near.indexOf("\n\nThe second"));
  const after = doc.replace("The second one is about sound", "The second one, rewritten, is about noise");
  eq("relocate: the text just after it changed → found by the text before it", relocate(after, p), after.indexOf("\n\nThe second"));
  const gone = "# Notes\n\nSomething else entirely now.\n\nEnd.";
  eq("relocate: the text on both sides is gone → not found (never a guess)", relocate(gone, p), null);
  const twice = doc + "\n\n" + doc.slice(doc.indexOf("The first"));
  eq("relocate: the same paragraphs twice → not known for sure (spec v0.9 T3: never the nearest by guessing)", relocate(twice, p), null);
  const editedTwice = twice.split("light and colour").join("light");
  eq("relocate: two places fit the text after it alone → not found", relocate(editedTwice, { ...p, left: "unrelated words that are not there any more" }), null);
  eq("relocate: …unless the headings it stood under tell them apart", relocate(editedTwice, { ...p, left: "unrelated words that are not there any more", heads: ["Notes"] }, { headsAt: pos => (pos < doc.length ? ["Notes"] : ["Other"]) }), editedTwice.indexOf("\n\nThe second"));
  eq("relocate: a place another discussion holds is not taken", relocate(doc, p, { held: [{ from: at, to: at }] }), null);
  // a request about selected text: the text itself finds it
  const s = "Say hello wrld here, and then go on with a long sentence about other things.";
  const q = placeAt(s, s.indexOf(" here"), "hello wrld");
  const s2 = "Changed start. Say hello wrld; then a completely different ending.";
  eq("relocate: selected text still there, everything around changed → found after it", relocate(s2, q), s2.indexOf("hello wrld") + 10);
  // at the start of the note
  const st = "Top line.\n\nBody.";
  const ps = placeAt(st, 0);
  eq("relocate: a place at the very start stays there", [relocate(st, ps), relocate("Other text first.\n\n" + st, ps)], [0, 19]);
}
{
  const doc = "Before.\nThe answer that went in, with quite a few words in it.\nAfter.";
  const at = 8, ans = "The answer that went in, with quite a few words in it.";
  eq("answer: unchanged → its whole length", answerRange(doc, at, ans), { from: at, to: at + ans.length });
  const ed = doc.replace("went in", "was put in");
  eq("answer: changed in the middle → up to its last words", answerRange(ed, at, ans), { from: at, to: ed.indexOf("words in it.") + 12 });
  eq("answer: neither its first nor its last words there → not the answer", answerRange("Before.\nSomebody else's text.\nAfter.", at, ans), null);
}
{
  // random edits: away from the place it is always found exactly; near it, found exactly or not at all, never wrong
  const words = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau".split(" ");
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const para = () => Array.from({ length: 8 + rnd(10) }, () => words[rnd(words.length)]).join(" ") + ".";
  let exact = 0, none = 0, wrong = 0;
  const bad: string[] = [];
  for (let run = 0; run < 300; run++) {
    let doc = Array.from({ length: 6 }, para).join("\n\n");
    let at = doc.indexOf("\n\n", rnd(doc.length - 10));
    if (at < 0) at = doc.length;
    const p = placeAt(doc, at);
    // where the place is after the edits (unknown when an edit deleted text across it)
    let truth: number | null = at;
    for (let k = 0; k < 4; k++) {
      const from = rnd(doc.length + 1), len = rnd(3) === 0 ? rnd(30) : 0, ins = rnd(2) ? " " + para() + " " : "";
      const to = Math.min(doc.length, from + len);
      if (truth !== null) {
        if (to < truth || (to === truth && from < truth)) truth += ins.length - (to - from);
        else if (from > truth || (from === truth && to === truth)) { /* after it: stays */ }
        else truth = null;
      }
      doc = doc.slice(0, from) + ins + doc.slice(to);
    }
    const got = relocate(doc, p);
    if (got === null) none++;
    else if (got === truth) exact++;
    else if (truth !== null) { wrong++; if (bad.length < 2) bad.push(JSON.stringify({ got, truth, around: doc.slice(got - 20, got + 20) })); }
  }
  if (bad.length) console.log(bad.join("\n"));
  eq("random edits: never a wrong place in 300 runs", wrong, 0);
  eq("random edits: most found exactly, the rest said not found", [exact > 200, exact + none + wrong], [true, 300]);
}

// ---- in the editor: deleting text keeps the discussion, an undo brings it back ------------------------------------
await (async () => {
  // The sentence it was asked after is deleted (up to the point, from the line start): it must not slide onto the
  // paragraph above; kept as lost (user 12-20: 原文位置已失效)
  const { tasks, sent, editor, hist } = setup();
  await tasks.loadHistory();
  const doc = "First para.\n\nThe sentence asked about.\n\nEnd.", at = doc.indexOf("about.") + 6;
  const e = editor(doc, at, "s.md");
  tasks.sendAt(e.view, at, "why", true);
  await tick(); sent[0].ok("Because."); await tick();
  e.moveTo(doc.length);
  e.v.dispatch({ changes: { from: doc.indexOf("The"), to: at }, userEvent: "delete" });
  await tick(); await tasks.history.flush();
  eq("its sentence deleted: no mark on the paragraph above, the discussion stays kept, as lost", [e.marks.length, tasks.board.size, saved(hist.text).map(t => !!t.lost)], [0, 0, [true]]);
})();
await (async () => {
  const { tasks, editor } = setup();
  const doc = "One two three.\n\nEnd.", e = editor(doc, 14, "w.md");
  tasks.sendAt(e.view, 14, "go on", false);
  e.v.dispatch({ changes: { from: 8, to: 14 }, userEvent: "delete" });
  eq("part of its line deleted (not from the line start): the point stays where it is", e.marks.map(m => m.from), [8]);
})();
await (async () => {
  const { tasks, sent, editor, hist } = setup();
  await tasks.loadHistory();
  const e = editor("Para one is here.\n\nPara two follows, with more words.\n\nEnd.", 19, "n.md");
  tasks.sendAt(e.view, 19, "explain", true);
  await tick(); sent[0].ok("An answer."); await tick();
  await tasks.history.flush();
  e.v.dispatch({ changes: { from: 0, to: 54 }, userEvent: "delete" });
  await tick(); await tasks.history.flush();
  eq("deleted: the text with its place is gone → the request ends, the discussion stays kept, as lost", [tasks.board.size, saved(hist.text).map(t => [t.lost, t.rounds[0].answer])], [0, [[true, "An answer."]]]);
  e.undo(); await tick(); await tasks.history.flush();
  eq("undo: the text is back → the discussion is found again, waiting at its place", [tasks.board.size, e.marks.map(m => m.from), saved(hist.text).map(t => !!t.lost)], [1, [19], [false]]);
})();
await (async () => {
  const { tasks, sent, editor, hist } = setup();
  await tasks.loadHistory();
  const e = editor("Intro words here.\n\n", 19, "n.md");
  tasks.sendAt(e.view, 19, "write", true);
  await tick(); sent[0].ok("The taken answer text."); await tick();
  e.moveTo(19); e.tab(); if (e.open.length) e.tab();
  await tick(); await tasks.history.flush();
  eq("taken: the answer is in the note, its place noted", [e.doc, e.anchors.length, saved(hist.text)[0]?.rounds[0].taken], ["Intro words here.\n\nThe taken answer text.", 1, true]);
  e.v.dispatch({ changes: { from: 19, to: e.doc.length }, userEvent: "delete" });
  await tasks.history.flush();
  eq("taken answer deleted: the discussion stays, as lost", saved(hist.text).map(t => t.lost), [true]);
  e.undo(); await tick(); await tasks.history.flush();
  eq("undo: the answer is back → found again", [e.anchors.length, saved(hist.text).map(t => !!t.lost)], [1, [false]]);
})();

// ---- after a restart, with the note changed meanwhile --------------------------------------------------------------
async function session(doc: string, note: string, at: number, answer: string, take: boolean) {
  const { tasks, sent, editor, hist } = setup();
  await tasks.loadHistory();
  const e = editor(doc, at, note);
  tasks.sendAt(e.view, at, "q", true);
  await tick(); sent[0].ok(answer); await tick();
  if (take) { e.moveTo(at); e.tab(); if (e.open.length) e.tab(); await tick(); }
  tasks.stop(); await tick();
  return hist.text;
}
await (async () => {
  const text = await session("Start of the note, long enough.\n\n", "n.md", 33, "An answer you took, long enough to know.", true);
  const { tasks, editor, hist } = setup();
  hist.text = text;
  await tasks.loadHistory();
  const e = editor("Start of the note, long enough.\n\nAn answer you took, edited a little, long enough to know.", 0, "n.md"); await tick();
  eq("restart: a taken answer you changed a little is found again (by the text before it and its last words)", e.anchors.map(a => [a.from, a.to]), [[33, 90]]);
})();
await (async () => {
  const text = await session("Start of the note, long enough.\n\n", "n.md", 33, "Some answer.", false);
  const { tasks, editor, hist } = setup();
  hist.text = text;
  await tasks.loadHistory();
  editor("A note that has nothing of it any more.", 0, "n.md"); await tick(); await tasks.history.flush();
  eq("restart: its place is gone → kept, as lost, nothing put anywhere", [tasks.board.size, saved(hist.text).map(t => t.lost)], [0, [true]]);
  const again = editor("Start of the note, long enough.\n\n", 0, "n.md"); await tick(); await tasks.history.flush();
  eq("restart: the text is back later → found again", [again.marks.map(m => m.from), saved(hist.text).map(t => !!t.lost)], [[33], [false]]);
})();
await (async () => {
  const text = await session("Start of the note, long enough.\n\n", "Old name.md", 33, "Some answer.", false);
  const { tasks, editor, hist } = setup();
  hist.text = text;
  await tasks.loadHistory();
  tasks.renamed("Old name.md", "Folder/New name.md");
  const e = editor("Start of the note, long enough.\n\n", 0, "Folder/New name.md"); await tick(); await tasks.history.flush();
  eq("renamed or moved: its discussions go along and come back under the new name", [e.marks.length, saved(hist.text)[0]?.note], [1, "Folder/New name.md"]);
})();
await (async () => {
  // the note changed on another device and was synced in while open: the editor gets the whole text replaced
  const { tasks, sent, editor, hist } = setup();
  await tasks.loadHistory();
  const e = editor("A first paragraph, long enough.\n\nA second paragraph here.", 33, "n.md");
  tasks.sendAt(e.view, 33, "ask", true);
  await tick(); sent[0].ok("An answer."); await tick();
  await tasks.history.flush();
  const synced = "Written on the phone.\n\nA first paragraph, long enough.\n\nA second paragraph, changed on the phone.";
  e.v.dispatch({ changes: { from: 0, to: e.doc.length, insert: synced } });
  await tick(); await tasks.history.flush();
  eq("synced while open: the whole text replaced → the discussion is found again in the new text", [e.marks.map(m => m.from), saved(hist.text).map(t => !!t.lost)], [[synced.indexOf("A second")], [false]]);
})();
