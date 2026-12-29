// Stage 3 S2 (design baseline 1.0): 灯痕, the small mark where a discussion was asked. Five states (thinking, new
// answer, read, failed, stopped), three settings (all / still open / none), drawn only in the editor, and a
// click opens the discussion there while a second one folds it. "Read" is kept, so it stays read after a restart.
// Only fake senders and made-up notes.
import { eq, fast } from "./harness";
import { setup, tick } from "./task-kit";
import { groupKind } from "../src/editor/lamp-words";
import { LAMP_SHOWS, lampRanges, lampShows, toggleLamp, type Lamp, type LampKind } from "../src/editor/lamps";
import { lampsIn, talkBlockHost } from "../src/services/task-hosts";
import { talkUi } from "../src/editor/talk-ui";
import { taskMarks } from "../src/editor/task-marks";
import { anchorTalk } from "../src/editor/talk-anchors";
import { migrateSettings } from "../src/settings/settings";
import { taskDecorations } from "../src/editor/task-view";
import type { KeptTalk } from "../src/discuss/history-format";

/** The lines under the places of requests from the box, as the editor draws them (a stand-in for what you see). */
const linesOf = (k: ReturnType<typeof setup>, e: ReturnType<ReturnType<typeof setup>["editor"]>) => {
  const st = e.v.state, set = taskDecorations(st.field(taskMarks), undefined, id => k.tasks.board.get(id), new Set(), false);
  let n = 0;
  for (const it = set.iter(); it.value; it.next()) if ((it.value.spec as { block?: boolean }).block) n++;
  return n;
};

const ALL: LampKind[] = ["think", "fresh", "kept", "read", "fail", "stop"];
eq("setting: all shows every state", ALL.filter(k => lampShows(k, "all")), ALL);
eq("setting: still open = what is unfinished, unread or not used (12-25)", ALL.filter(k => lampShows(k, "open")), ["think", "fresh", "kept", "fail"]);
eq("setting: off shows none", ALL.filter(k => lampShows(k, "off")), []);
eq("setting: three choices, the default is all (12-27: a used answer keeps its gray lantern)", [LAMP_SHOWS, migrateSettings({}).lampShow, migrateSettings({ lampShow: "nonsense" }).lampShow, migrateSettings({ lampShow: "open" }).lampShow], [["all", "open", "off"], "all", "all", "open"]);

const kinds = (k: ReturnType<typeof setup>, e: { v: { state: Parameters<typeof lampsIn>[1] } }) => lampsIn(k.tasks, e.v.state).map(l => l.kind);

// ---- a quick request from the box: thinking → new → read (its gray text showed) -------------------------------------
await (async () => {
  const k = setup();
  await k.tasks.loadHistory();
  const e = k.editor("First line.\n\nSecond line.", 11, "n.md");
  k.tasks.sendAt(e.view, 11, "a short one", false);
  eq("quick: while AI works, the mark is thinking (purple)", kinds(k, e), ["think"]);
  e.moveTo(e.doc.length); // you go on writing elsewhere
  await tick(); k.sent[0].ok("An answer."); await tick();
  eq("quick: the answer came while you wrote elsewhere → new (green)", kinds(k, e), ["fresh"]);
  eq("quick: no line under the place: the 灯痕 alone says so (user 12-20)", linesOf(k, e), 0);
  e.moveTo(11); await tick();
  eq("quick: its gray text showed at the place → looked at, still lit until it is used (12-25)", [e.answer, kinds(k, e)], ["An answer.", ["kept"]]);
  e.esc(); e.moveTo(e.doc.length); await tick();
  eq("quick: read and left → no line under the place any more (nothing is left by default)", linesOf(k, e), 0);
  eq("quick: the discussion is still there, ready (Tab at the place still takes it)", [k.tasks.board.list()[0]?.state, e.marks.length], ["ready", 1]);
  eq("quick: the note never got any of it", e.doc, "First line.\n\nSecond line.");
  await k.tasks.history.flush();
  const rec = (JSON.parse(k.hist.text!) as { talks: KeptTalk[] }).talks[0];
  eq("quick: kept as read", rec.unread, undefined);
  k.tasks.stop(); await tick();
  const two = setup();
  two.hist.text = k.hist.text;
  await two.tasks.loadHistory();
  const back = two.editor("First line.\n\nSecond line.", 0, "n.md"); await tick();
  eq("restart: a discussion you read and did not use comes back so (no line)", [kinds(two, back), linesOf(two, back)], [["kept"], 0]);
})();

// ---- not looked at before Obsidian closed: still new after a restart ------------------------------------------------
await (async () => {
  const k = setup();
  await k.tasks.loadHistory();
  const e = k.editor("Intro.\n\nend", 6, "m.md");
  k.tasks.sendAt(e.view, 6, "explain", true);
  e.moveTo(e.doc.length);
  await tick(); k.sent[0].ok("Because."); await tick();
  await k.tasks.history.flush();
  eq("unread: kept as not looked at", (JSON.parse(k.hist.text!) as { talks: KeptTalk[] }).talks[0].unread, true);
  k.tasks.stop(); await tick();
  const two = setup();
  two.hist.text = k.hist.text;
  await two.tasks.loadHistory();
  const back = two.editor("Intro.\n\nend", 0, "m.md"); await tick();
  eq("restart: still new (green), and still no line under the place", [kinds(two, back), linesOf(two, back)], [["fresh"], 0]);
  // its box shows it (in the note or in the side-by-side panel): read
  const talk = two.tasks.board.list()[0].talk;
  talkBlockHost(two.tasks).read(talk); await tick();
  eq("deep: its box showed the answer → looked at, not used yet", kinds(two, back), ["kept"]);
})();

// ---- failed, and a taken answer: read; a follow-up from its box: thinking → new; stopped ----------------------------
await (async () => {
  const k = setup();
  const e = k.editor("Text.\n\nmore", 5, "f.md");
  k.tasks.sendAt(e.view, 5, "will fail", true);
  e.moveTo(e.doc.length);
  await tick(); k.sent[0].no(new Error("timeout")); await tick();
  eq("failed: orange !", kinds(k, e), ["fail"]);
})();
await (async () => {
  const k = setup();
  const e = k.editor("Text.\n\nmore", 5, "t.md");
  k.tasks.sendAt(e.view, 5, "one line", false);
  await tick(); k.sent[0].ok("One line."); await tick();
  e.moveTo(5); e.tab(); await tick();
  eq("taken: the answer went in, its discussion is reached from it → read", [e.doc, e.anchors.length, kinds(k, e)], ["Text.One line.\n\nmore", 1, ["read"]]);
  eq("taken: a ;; discussion shows its mark too (user 12-20), at the end of the answer", lampsIn(k.tasks, e.v.state).map(l => [l.at, l.box]), [[14, true]]);
  const box = talkBlockHost(k.tasks), talk = e.anchors[0].talk;
  box.followUp(e.view, talk, "shorter"); await tick();
  eq("follow-up: asked from its box → thinking", kinds(k, e), ["think"]);
  eq("…its words name the question being answered, the discussion keeps its own", lampsIn(k.tasks, e.v.state).map(l => [l.request, l.now]), [["one line", "shorter"]]);
  k.sent[1].ok("Short."); await tick(); await tick();
  eq("…and answered: still that one", lampsIn(k.tasks, e.v.state).map(l => l.now), ["shorter"]);
  eq("follow-up: answered while the box is not looked at → new", kinds(k, e), ["fresh"]);
  box.read(talk); await tick();
  eq("follow-up: its box showed it → read", kinds(k, e), ["read"]);
  box.followUp(e.view, talk, "even shorter"); await tick();
  box.stop(talk); await tick();
  eq("stopped: its last round was stopped → gray square", kinds(k, e), ["stop"]);
})();

// ---- a click opens the discussion where it was asked; a second click folds it; the note is untouched ----------------
await (async () => {
  const k = setup();
  const e = k.editor("Para one.\n\nPara two.", 9, "c.md");
  k.tasks.sendAt(e.view, 9, "deep question", true);
  e.moveTo(e.doc.length);
  await tick(); k.sent[0].ok("Deep answer."); await tick();
  const lamp = lampsIn(k.tasks, e.v.state)[0];
  const before = e.doc;
  toggleLamp(e.view, lamp);
  eq("click: the cursor goes to the place and its box opens", [e.sel, e.v.state.field(talkUi).open.includes(lamp.talk)], [[9, 9], true]);
  toggleLamp(e.view, lamp);
  eq("click again: it folds (nothing lost: still ready at its place)", [e.v.state.field(talkUi).open.includes(lamp.talk), k.tasks.board.list()[0]?.state, e.v.state.field(taskMarks).length], [false, "ready", 1]);
  eq("click: the note is never changed by a mark", e.doc, before);
})();

// ---- many discussions: working out the marks stays cheap ------------------------------------------------------------
await (async () => {
  const k = setup();
  const lines = Array.from({ length: 400 }, (_, i) => `Line ${i}.`).join("\n\n");
  const e = k.editor(lines, 0, "big.md");
  for (let i = 0; i < 200; i++) k.tasks.sendAt(e.view, e.doc.indexOf(`Line ${i * 2}.`) + `Line ${i * 2}.`.length, "q" + i, false);
  const t0 = performance.now();
  for (let i = 0; i < 50; i++) lampsIn(k.tasks, e.v.state);
  const ms = (performance.now() - t0) / 50;
  eq("perf: 200 discussions in one note, their marks", lampsIn(k.tasks, e.v.state).length, 200);
  fast("perf: 200 discussions in one note, marks in under 5 ms", ms < 5);
  // and 300 answers taken earlier (discussions found again in a reopened note)
  const effects = [];
  for (let i = 0; i < 300; i++) {
    const id = -1000 - i, at = e.doc.indexOf(`Line ${i + 1}.`);
    if (i % 2 === 0) continue;
    k.tasks.talks.revive(id, "big.md", id, { rounds: [{ request: "r" + i, answer: `Line ${i + 1}.`, taken: true }], seen: "", deep: false });
    effects.push(anchorTalk.of({ talk: id, from: at, to: at + `Line ${i + 1}.`.length }));
  }
  e.v.dispatch({ effects });
  const t1 = performance.now();
  for (let i = 0; i < 50; i++) lampsIn(k.tasks, e.v.state);
  const ms2 = (performance.now() - t1) / 50;
  eq("perf: with 150 taken answers as well", lampsIn(k.tasks, e.v.state).filter(l => l.kind === "read").length, 150);
  fast("perf: with 150 taken answers as well, still under 5 ms", ms2 < 5);
})();

// ---- many on one line: one lantern with a number (user 12-20) ---------------------------------------------------------
{
  const lamp = (talk: number, at: number, kind: LampKind): Lamp => ({ talk, at, to: at, kind, request: "q" + talk, box: true });
  const end = (p: number) => (p < 10 ? 9 : 19);
  const two = lampRanges([lamp(1, 2, "fresh"), lamp(2, 5, "fresh")], "all", end);
  const three = lampRanges([lamp(1, 2, "read"), lamp(2, 5, "fresh"), lamp(3, 7, "think"), lamp(4, 12, "fresh")], "all", end);
  eq("group: two on a line stay two", two.length, 2);
  eq("group: three on a line are one (and the other line keeps its own)", three.map(r => r.from), [9, 19]);
  eq("group: it shows the state that most wants you", [groupKind([lamp(1, 0, "read"), lamp(2, 0, "fresh")]), groupKind([lamp(1, 0, "fail"), lamp(2, 0, "think")]), groupKind([lamp(1, 0, "think"), lamp(2, 0, "fresh")]), groupKind([lamp(1, 0, "read")])], ["fresh", "fail", "fresh", "read"]);
  eq("group: hidden ones do not count (default setting hides read ones)", lampRanges([lamp(1, 2, "read"), lamp(2, 5, "read"), lamp(3, 7, "fresh")], "open", end).length, 1);
}

// the lantern of a taken answer stands after what is left of it (its last sentence deleted: not on the emptied line)
{
  const { EditorState: S } = await import("@codemirror/state");
  const { lastText } = await import("../src/services/task-hosts");
  const st = S.create({ doc: "First line.\nSecond line.\n\n\n" });
  eq("lantern: trailing blank lines of the answer are skipped", lastText(st, 0, st.doc.length), 24);
  eq("lantern: all blank → nothing left", lastText(st, 24, st.doc.length), 24);
  const long = S.create({ doc: "x" + " ".repeat(200) });
  eq("lantern: spaces longer than one look", lastText(long, 0, long.doc.length), 1);
}
