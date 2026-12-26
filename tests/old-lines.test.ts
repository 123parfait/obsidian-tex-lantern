// Stage 3 S6 (user 12-20): tidying old request lines, only when asked, after a preview, never sending anything. A line
// with a discussion becomes that discussion at the same place (the one kept, never a second one); a line with only a
// question keeps the question as text (only the signs go) unless you choose to remove it; a line that may not be a
// request is left alone; formulas, code and properties are never touched. One undo gives the text back.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import type { KeptTalk } from "../src/discuss/history";
import { defaultDo, oldLinesIn, placeAfterCut, tidyOldLines } from "../src/services/old-lines";
import { oldDepsOf } from "../src/services/old-lines";
import { EditorState } from "@codemirror/state";

const saved = (text: string | null) => (text ? (JSON.parse(text) as { talks: KeptTalk[] }).talks : []);
const now = Date.now();
const rec = (key: string, source: string, answer: string): KeptTalk => ({ key, mode: "deep", note: "a.md", paths: ["a.md"], source, rounds: [{ request: source.replace(/^;+/, ""), answer, taken: false }], seen: "", unread: true, startedAt: now - 5000, usedAt: now - 1000 });
const doc = "# Notes\n\nFirst paragraph.\n\n;;;why is it so\n\nSecond paragraph.\n;;only words here\n> ;;;an example of the syntax\nSome text ;;;inline one\n$a ;;;b$\n;;;asked again\nend";

eq("place after a cut: right after the text above (blank lines left out)", [placeAfterCut(EditorState.create({ doc: "ab\n\n\ncd" }).doc, 5), placeAfterCut(EditorState.create({ doc: "x" }).doc, 0)], [2, 0]);

await (async () => {
  const one = setup();
  one.hist.text = JSON.stringify({ version: 2, talks: [{ ...rec("old1", ";;;why is it so", "Because of this."), rounds: [{ request: "why is it so", answer: "Because of this.", taken: false }, { request: "and then?", answer: "Then that.", taken: false }] }] });
  await one.tasks.loadHistory();
  const e = one.editor(doc, 0, "a.md"); await tick();
  // kept for a line, but not standing on it now (e.g. it could not be told apart when the note opened)
  one.tasks.history.store.put(rec("old2", ";;;asked again", "Kept answer."));
  const deps = oldDepsOf(one.tasks);
  const lines = oldLinesIn(e.view, ";;", deps);
  eq("found: not in a formula; each with what it carries and whether it is surely a request", lines.map(l => [l.request, l.task !== undefined, l.key ?? "", l.rounds, l.unsure]),
    [["why is it so", true, "", 2, false], ["only words here", false, "", 0, false], ["an example of the syntax", false, "", 0, true], ["inline one", false, "", 0, true], ["asked again", false, "old2", 1, false]]);
  eq("defaults: discussion → discussion, only a question → keep it as text, not sure → left alone", lines.map(defaultDo), ["talk", "strip", null, null, "talk"]);
  const r = tidyOldLines(e.view, lines.flatMap(l => { const how = defaultDo(l); return how ? [{ line: l, how }] : []; }), deps);
  await tick();
  eq("tidied: discussion lines out, the question kept as text, the unsure ones as they were", e.doc, "# Notes\n\nFirst paragraph.\n\nSecond paragraph.\nonly words here\n> ;;;an example of the syntax\nSome text ;;;inline one\n$a ;;;b$\nend");
  eq("tidied: 3 lines, 2 discussions stay", r, { talks: 2, done: 3 });
  eq("never sent to AI", one.sent.length, 0);
  const at1 = "# Notes\n\nFirst paragraph.".length, at2 = e.doc.indexOf("$a ;;;b$") + "$a ;;;b$".length;
  eq("tidied: both discussions stand as points where their lines were", e.marks.map(m => [m.from, !!m.point]), [[at1, true], [at2, true]]);
  eq("tidied: the kept one was reused (no second record), all records box discussions", [one.tasks.history.store.size, one.tasks.history.store.list().map(k => [k.key, !!k.boxed]).sort()], [2, [["old1", true], ["old2", true]]]);
  await one.tasks.history.flush();
  const k1 = saved(one.hist.text).find(k => k.key === "old1");
  eq("kept: with its place, still unread, same start, every round", [k1?.place?.at, !!k1?.unread, k1?.startedAt, k1?.rounds.length], [at1, true, now - 5000, 2]);

  const two = setup();
  two.hist.text = one.hist.text;
  await two.tasks.loadHistory();
  const back = two.editor(e.doc, 0, "a.md"); await tick();
  eq("restart: both back at their places, nothing sent", [back.marks.map(m => [m.from, !!m.point]), two.sent.length], [[[at1, true], [at2, true]], 0]);

  e.undo(); await tick();
  eq("undo: all the text is back; the discussions stay discussions", [e.doc, e.marks.every(m => !!m.point)], [doc, true]);
  one.tasks.stop(); two.tasks.stop(); await tick();
})();

await (async () => {
  // choosing otherwise: remove the line; no discussions at all (no plugin parts)
  const one = setup();
  const e = one.editor("a\n\n;;q one\n\nb", 0, "n.md");
  const lines = oldLinesIn(e.view, ";;");
  tidyOldLines(e.view, [{ line: lines[0], how: "cut" }]);
  eq("remove the line: it goes with one blank line", e.doc, "a\n\nb");
  e.undo();
  tidyOldLines(e.view, [{ line: oldLinesIn(e.view, ";;")[0], how: "talk" }]);
  eq("a line with no discussion asked to become one: its question stays as text", e.doc, "a\n\nq one\n\nb");
})();
