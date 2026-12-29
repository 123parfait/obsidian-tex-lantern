// AI tasks (0.5.0): who runs when, cancelling, trying again, versions, and the request's place following your edits.
import { EditorState } from "@codemirror/state";
import { eq } from "./harness";
import { RunHandle, TaskBoard } from "../src/tasks/board";
import { TaskEnd, answerOf } from "../src/tasks/types";
import { MAX_VERSIONS, addAnswer, step } from "../src/discuss/rounds";
import { locate } from "../src/tasks/locate";
import { lostMarks, markAt, markTask, taskMarks, unmarkTask } from "../src/editor/task-marks";

const tick = () => new Promise<void>(r => setTimeout(r, 0));

/** A board whose requests are answered by hand. */
function setup() {
  const open = new Map<number, { ok: (s: string) => void; no: (e: Error) => void; handle: RunHandle; stopped: number }>();
  const ends: [number, TaskEnd][] = [];
  const changes: string[] = [];
  const board = new TaskBoard({
    run: (t, handle) => new Promise<string>((ok, no) => { const o = { ok, no, handle, stopped: 0 }; handle.onCancel(() => { o.stopped++; }); open.set(t.id, o); }),
    settle: addAnswer,
    ended: (t, how) => { ends.push([t.id, how]); },
    changed: (t, removed) => { changes.push(t.id + ":" + (removed ? "removed" : t.state)); },
  });
  const add = (mode: "quick" | "deep", request = "x") => board.add({ mode, note: "a.md", source: (mode === "deep" ? ";;;" : ";;") + request, request, prompt: "p", math: false, auto: false });
  const states = () => board.list().map(t => t.state);
  return { board, open, ends, changes, add, states };
}

// Two at a time, the rest wait in line, oldest first
{
  const { board, open, add, states } = setup();
  const a = add("quick"), b = add("quick"), c = add("quick");
  eq("tasks: two run, the third waits", states(), ["running", "running", "queued"]);
  open.get(a.id)!.ok("A");
  await tick();
  eq("tasks: a place is free → the waiting one starts", states(), ["ready", "running", "running"]);
  eq("tasks: the answer waits on the task", answerOf(board.get(a.id)!), "A");
  eq("tasks: load", board.load(), { running: 2, deep: 0, queued: 0 });
  void b; void c;
}

// One deep at a time: a place always stays free for a quick one
{
  const { open, add, states } = setup();
  const d1 = add("deep"), d2 = add("deep"), q1 = add("quick"), q2 = add("quick");
  eq("tasks: second deep waits, a quick one passes it", states(), ["running", "queued", "running", "queued"]);
  open.get(q1.id)!.ok("q");
  await tick();
  eq("tasks: deep still waits behind the running deep; next quick starts", states(), ["running", "queued", "ready", "running"]);
  open.get(d1.id)!.ok("d");
  await tick();
  eq("tasks: deep ended → the next deep starts", states(), ["ready", "running", "ready", "running"]);
  void d2; void q2;
}

// Quick ones first (user review: A, B quick run, C deep and D quick wait → D before C); a deep one passed twice goes next
{
  const { open, add, states } = setup();
  const a = add("quick"), b = add("quick"), c = add("deep"), d = add("quick");
  open.get(a.id)!.ok("A"); await tick();
  eq("tasks: a quick one waiting goes before an older deep one", states(), ["ready", "running", "queued", "running"]);
  open.get(b.id)!.ok("B"); await tick();
  eq("tasks: no quick one waits → the deep one starts", states(), ["ready", "ready", "running", "running"]);
  void c; void d;
}
{
  const { open, add, states, board } = setup();
  const q = [add("quick"), add("quick")];
  const deep = add("deep");
  for (let i = 0; i < 4; i++) q.push(add("quick"));
  open.get(q[0].id)!.ok("x"); await tick();
  open.get(q[1].id)!.ok("x"); await tick();
  eq("tasks: passed twice by quick ones", board.get(deep.id)!.state, "queued");
  open.get(q[2].id)!.ok("x"); await tick();
  eq("tasks: then the deep one goes first", board.get(deep.id)!.state, "running");
  eq("tasks: the rest still waits", states().filter(s => s === "queued").length, 2);
}

// Cancelling: the request is stopped, a late answer is dropped, it is not counted as a failure, the line moves on
{
  const { board, open, ends, add, states } = setup();
  const a = add("quick"), b = add("quick"), c = add("quick");
  board.remove(a.id);
  eq("tasks: cancel stops the request itself", open.get(a.id)!.stopped, 1);
  eq("tasks: cancel is counted as cancelled", ends, [[a.id, "cancelled"]]);
  eq("tasks: the waiting one takes the place", states(), ["running", "running"]);
  open.get(a.id)!.ok("late");
  await tick();
  eq("tasks: a late answer of a cancelled task is dropped", board.get(a.id), undefined);
  eq("tasks: handle knows it was cancelled", open.get(a.id)!.handle.cancelled(), true);
  board.remove(c.id); board.remove(b.id);
  eq("tasks: nothing left, nothing running", [board.size, board.load().running], [0, 0]);
  eq("tasks: removing twice is harmless", board.remove(a.id), false);
}

// Failing and trying again, each task by itself
{
  const { board, open, ends, add } = setup();
  const a = add("quick"), b = add("quick");
  open.get(a.id)!.no(new Error("timeout"));
  await tick();
  eq("tasks: failed with its reason", [board.get(a.id)!.state, board.get(a.id)!.error], ["failed", "timeout"]);
  eq("tasks: the other one is untouched", board.get(b.id)!.state, "running");
  eq("tasks: a running task cannot be asked again", board.again(b.id), false);
  eq("tasks: try the failed one again", board.again(a.id), true);
  eq("tasks: it runs again", board.get(a.id)!.state, "running");
  open.get(a.id)!.ok("fine");
  await tick();
  eq("tasks: ready after the second try", [board.get(a.id)!.state, answerOf(board.get(a.id)!), board.get(a.id)!.error], ["ready", "fine", ""]);
  eq("tasks: failure and success both counted", ends, [[a.id, "failed"], [a.id, "done"]]);
  open.get(b.id)!.ok("   ");
  await tick();
  eq("tasks: an empty answer is a failure", [board.get(b.id)!.state, board.get(b.id)!.error], ["failed", "empty"]);
}

// The answer so far, versions (capped), and a failed change keeps the answer you have
{
  const { board, open, changes, add } = setup();
  const a = add("quick");
  open.get(a.id)!.handle.partial("half");
  eq("tasks: answer so far", board.get(a.id)!.partial, "half");
  const n = changes.length;
  open.get(a.id)!.handle.partial("half");
  eq("tasks: the same text again tells nobody", changes.length, n);
  open.get(a.id)!.ok("v1");
  await tick();
  for (let i = 2; i <= MAX_VERSIONS + 2; i++) { board.again(a.id); open.get(a.id)!.ok("v" + i); await tick(); }
  const t = board.get(a.id)!;
  eq("tasks: versions are capped, the oldest goes", [t.versions.length, t.versions[0], answerOf(t)], [MAX_VERSIONS, "v3", "v" + (MAX_VERSIONS + 2)]);
  eq("tasks: older version", [step(t, -1), answerOf(t)], [true, "v" + (MAX_VERSIONS + 1)]);
  eq("tasks: newer version", [step(t, 1), step(t, 1)], [true, false]);
  board.again(a.id);
  open.get(a.id)!.no(new Error("timeout"));
  await tick();
  eq("tasks: a failed change keeps the last answer", [t.state, t.error, answerOf(t), t.versions.length], ["ready", "timeout", "v" + (MAX_VERSIONS + 2), MAX_VERSIONS]);
}

// A runner that throws at once, other notes, renaming, turning the plugin off
{
  const board = new TaskBoard({ run: () => { throw new Error("BAD_KEY"); }, settle: addAnswer });
  const t = board.add({ mode: "quick", note: "a.md", source: ";;x", request: "x", prompt: "p", math: false, auto: false });
  await tick();
  eq("tasks: a runner that throws = failed", [t.state, t.error], ["failed", "BAD_KEY"]);
  const s = setup();
  s.add("quick");
  s.board.add({ mode: "quick", note: "b.md", source: ";;y", request: "y", prompt: "p", math: false, auto: false });
  eq("tasks: per note", [s.board.inNote("a.md").length, s.board.inNote("b.md").length], [1, 1]);
  s.board.moved("b.md", "c.md");
  eq("tasks: a renamed note keeps its tasks", s.board.inNote("c.md").length, 1);
  s.board.stop();
  eq("tasks: plugin off → all stopped and forgotten", [s.board.size, [...s.open.values()].map(o => o.stopped)], [0, [1, 1]]);
  s.add("quick");
  eq("tasks: nothing starts after stop", s.board.list()[0].state, "queued");
}

// The request's place follows edits; changing or deleting it loses the mark
{
  const doc = "# Notes\n\n;;三阶矩阵\n\nmore text";
  const from = doc.indexOf(";;"), to = from + ";;三阶矩阵".length;
  let state = EditorState.create({ doc, extensions: [taskMarks] });
  state = state.update({ effects: markTask.of({ id: 1, from, to }) }).state;
  eq("marks: set", state.field(taskMarks), [{ id: 1, from, to }]);
  const s1 = state.update({ changes: { from: 0, insert: "new first line\n" } }).state;
  eq("marks: text above moves it", s1.field(taskMarks), [{ id: 1, from: from + 15, to: to + 15 }]);
  eq("marks: still the same text", s1.doc.sliceString(s1.field(taskMarks)[0].from, s1.field(taskMarks)[0].to), ";;三阶矩阵");
  const s2 = state.update({ changes: { from: doc.length, insert: " and more" } }).state;
  eq("marks: text below changes nothing (same object, nothing redrawn)", s2.field(taskMarks) === state.field(taskMarks), true);
  const s3 = state.update({ changes: { from: to, insert: "\nnext line" } }).state;
  eq("marks: Enter right after it keeps it", s3.field(taskMarks), [{ id: 1, from, to }]);
  const s4 = state.update({ changes: { from, insert: "x" } }).state;
  eq("marks: text right before it stays outside", s4.field(taskMarks), [{ id: 1, from: from + 1, to: to + 1 }]);
  const s5 = state.update({ changes: { from: from + 3, insert: "四" } }).state;
  eq("marks: changing the request loses it", lostMarks(state.field(taskMarks), s5.field(taskMarks)), [1]);
  const s6 = state.update({ changes: { from: from - 1, to: to + 1 } }).state;
  eq("marks: deleting the line loses it", lostMarks(state.field(taskMarks), s6.field(taskMarks)), [1]);
  const s7 = state.update({ changes: { from: to - 1, to } }).state;
  eq("marks: Backspace at its end loses it", s7.field(taskMarks), []);
  const s8 = state.update({ changes: { from: 0, to: doc.length, insert: "all new" } }).state;
  eq("marks: the whole note replaced loses it", s8.field(taskMarks), []);
  eq("marks: nothing lost when nothing changed", lostMarks(state.field(taskMarks), s2.field(taskMarks)), []);
  eq("marks: cursor on the request (inside it or at its end, not in front of it)", [markAt(state.field(taskMarks), from, state.doc), markAt(state.field(taskMarks), from + 1, state.doc)?.id, markAt(state.field(taskMarks), to, state.doc)?.id, markAt(state.field(taskMarks), to + 1, state.doc)], [null, 1, 1, null]);
  const s9 = state.update({ changes: { from: to, insert: "的行列式" } }).state;
  eq("marks: writing on at its end changes the request → lost", s9.field(taskMarks), []);
  const s10 = state.update({ changes: { from: to, insert: "\n- " } }).state;
  eq("marks: Enter that also starts a list item keeps it", s10.field(taskMarks), [{ id: 1, from, to }]);
  const two = state.update({ effects: markTask.of({ id: 2, from: 0, to: 7 }) }).state;
  eq("marks: sorted by place", two.field(taskMarks).map(m => m.id), [2, 1]);
  eq("marks: unmark", two.update({ effects: unmarkTask.of(1) }).state.field(taskMarks).map(m => m.id), [2]);
  eq("marks: a place outside the note is refused", state.update({ effects: markTask.of({ id: 3, from: 5, to: 999 }) }).state.field(taskMarks).map(m => m.id), [1]);
  // Random edits elsewhere: the mark always holds exactly its request
  let st = state, seed = 7, ok = true;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let i = 0; i < 400; i++) {
    const m = st.field(taskMarks)[0], len = st.doc.length;
    let a = rnd(len + 1), b = Math.min(len, a + rnd(4));
    if (a < m.to && b > m.from || (a > m.from && a <= m.to)) { a = b = m.from; } // never inside the request or right at its end
    st = st.update({ changes: { from: a, to: b, insert: rnd(3) ? "字a\n".slice(0, 1 + rnd(3)) : "" } }).state;
    const now = st.field(taskMarks)[0];
    if (!now || st.doc.sliceString(now.from, now.to) !== ";;三阶矩阵") { ok = false; break; }
  }
  eq("marks: 400 random edits around it, still exactly on its request", ok, true);
}

// Finding the request again in a reopened note
{
  const d = "a\n;;表格\nb\n;;表格\nc";
  const first = d.indexOf(";;表格"), second = d.lastIndexOf(";;表格");
  eq("locate: the copy nearest to where it was", locate(d, ";;表格", second + 1), { from: second, to: second + 4 });
  eq("locate: the other copy is taken", locate(d, ";;表格", second, [{ from: second, to: second + 4 }]), { from: first, to: first + 4 });
  eq("locate: two equally near → no guessing", locate(d, ";;表格", (first + second) / 2), null);
  eq("locate: gone", locate("nothing here", ";;表格", 0), null);
  eq("locate: written on after it → not the same request", locate("x\n;;表格和图", ";;表格", 2), null);
  eq("locate: ;; is not found inside ;;;", locate("x\n;;;介绍背景", ";;介绍背景", 2), null);
  eq("locate: nor inside ；；；", locate("x\n；；；介绍背景", "；；介绍背景", 2), null);
  eq("locate: ;;; is not found inside ;;;;", locate(";;;;a", ";;;a", 0), null);
  eq("locate: prose right before the trigger is fine", locate("读书;;表格", ";;表格", 0), { from: 2, to: 6 });
  eq("locate: selected text mid-line", locate("前言【原文;;润色】，这段保留。", ";;润色", 0, [], "原文"), { from: 5, to: 9 });
  eq("locate: the text after it changed → gone", locate("前言原文;;润色并翻译，保留。", ";;润色", 0, [], "原文", { left: "前言", right: "，保留。" }), null);
  eq("locate: the same request with other text before it → gone", locate("前言已删除，保留。\n第二段原文;;润色，保留。", ";;润色", 0, [], "原文", { left: "前言", right: "，保留。" }), null);
  eq("locate: the text around it unchanged → found", locate("x\n前言原文;;润色，保留。", ";;润色", 0, [], "原文", { left: "前言", right: "，保留。" }), { from: 6, to: 10 });
  eq("locate: selected text changed → gone", locate("前言【原话;;润色】。", ";;润色", 0, [], "原文"), null);
  eq("locate: at the very end of the note", locate("x\n;;表格", ";;表格", 0), { from: 2, to: 6 });
  eq("locate: Windows line ends", locate("x\r\n;;表格\r\ny", ";;表格", 0), { from: 3, to: 7 });
}

// Basic token work: the two kinds of task are counted apart, and cancelling is not failing
{
  const { AiClient } = await import("../src/ai/client");
  const { setPost } = await import("../src/ai/providers/openai");
  const { migrateSettings } = await import("../src/settings/settings");
  const { usageLines } = await import("../src/settings/usage-text");
  const s = migrateSettings(null);
  s.aiBackend = "openai"; s.aiBaseUrl = "https://api.deepseek.com"; s.aiModel = "deepseek-flash";
  const client = new AiClient(() => s, () => {}, () => "sk-test");
  const bodies: { model: string; max_tokens?: number; thinking?: { type: string } }[] = [];
  const hold: ((r: { status: number; text: string }) => void)[] = [];
  setPost((_url, _headers, body) => { bodies.push(JSON.parse(body ?? "{}") as { model: string; max_tokens?: number; thinking?: { type: string } }); return new Promise(r => hold.push(r)); });
  const reply = (text: string, tokens: number) => ({ status: 200, text: JSON.stringify({ choices: [{ message: { content: text } }], usage: { prompt_tokens: tokens, completion_tokens: 10 } }) });
  // a deep request you cancel
  let stop = () => {};
  const a = client.ask("p", { kind: "deep", parallel: true, effort: "high", model: "deepseek-v4-pro", maxTokens: 4000, onStop: f => { stop = f; } });
  await tick();
  stop();
  let msg = ""; await a.catch(e => { msg = (e as Error).message; });
  const u = client.usage.today();
  eq("usage: a cancelled request ends as cancelled, not failed", [msg, u.cancelled, u.failed, u.modes.deep.cancelled, u.modes.deep.failed], ["cancelled", 1, 0, 1, 0]);
  eq("usage: the deep request used its own model, with thinking on and no length limit for the thoughts to use up", [bodies[0].model, bodies[0].max_tokens, bodies[0].thinking?.type], ["deepseek-v4-pro", undefined, "enabled"]);
  // a quick one that answers, a deep one that fails
  const b = client.ask("p", { kind: "quick", parallel: true, maxTokens: 1500 });
  await tick(); hold[1](reply("$x$", 300)); await b;
  const c = client.ask("p", { kind: "deep", parallel: true });
  await tick(); hold[2]({ status: 401, text: "{}" }); await c.catch(() => {});
  eq("usage: quick and deep counted apart", [u.modes.quick, u.modes.deep], [{ requests: 1, done: 1, failed: 0, cancelled: 0, tokens: 310, rough: 0 }, { requests: 2, done: 0, failed: 1, cancelled: 1, tokens: 0, rough: 0 }]);
  eq("usage: the quick request keeps the model of the settings", [bodies[1].model, bodies[1].max_tokens], ["deepseek-flash", 1500]);
  const lines = usageLines(u, [], 0).join("\n");
  eq("usage: the settings page says it in words", [/插入内容（;;）：1 次，写完 1/.test(lines), /讨论问题（;;;）：2 次，写完 0，失败 1，你取消 1/.test(lines), /你取消 1/.test(lines.split("\n")[0])], [true, true, true]);
  // old saved numbers (0.4.x) still load
  const { readUsage } = await import("../src/ai/usage");
  const old = readUsage({ day: "2026-01-01", requests: 3, failed: 1, measured: 2, tokens: 900 });
  eq("usage: numbers saved by an older version load with the new counts at zero", [old.requests, old.cancelled, old.modes.quick.requests, old.modes.deep.tokens], [3, 0, 0, 0]);
  // the deep model setting
  const m = migrateSettings({ aiModel: "haiku" });
  eq("settings: deep requests use the same model until you choose one", [m.aiModelDeep, migrateSettings({ aiModelDeep: "opus" }).aiModelDeep, migrateSettings({ aiModelDeep: 5 }).aiModelDeep], [null, "opus", null]);
  const { chooseAi } = await import("../src/settings/settings");
  m.aiModelDeep = "opus"; chooseAi(m, "codex", "", true);
  eq("settings: another AI starts without a deep model of its own", m.aiModelDeep, null);
}
