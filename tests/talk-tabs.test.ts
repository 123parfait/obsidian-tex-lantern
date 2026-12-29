// Stage 3 S7 (user 12-20): a discussion in a tab of its own. The tab is only another place to show it: the same
// record, the same line you are typing. A discussion with no place in an open note (a new one with no note, one
// whose place is gone) goes on with its rounds only; a temporary one is never written; closing a tab ends nothing.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import type { KeptTalk } from "../src/discuss/history";
import { readFile } from "../src/discuss/history-format";
import { TalkTabs, isFree } from "../src/services/talk-tabs";
import { moveKept, renameKept } from "../src/services/history-edit";
import { talkBlockHost } from "../src/services/task-hosts";
import { sentText } from "../src/services/follow-sent";
import { changeOf, takeChange } from "../src/editor/change-review";
import { FREE_NOTE } from "../src/discuss/free-note";
import type { EditorView } from "@codemirror/view";

const saved = (text: string | null) => (text ? (JSON.parse(text) as { talks: KeptTalk[] }).talks : []);
const say: string[] = [];

await (async () => {
  const one = setup();
  await one.tasks.loadHistory();
  let last: EditorView | null = null;
  const tabs = new TalkTabs(one.tasks, { noteOf: v => one.tasks.host.noteOf(v.state), lastEditor: () => last, say: t => say.push(t), copy: () => {} });
  const host = tabs.host(talkBlockHost(one.tasks));

  // 新的讨论: no note at all; nothing kept until its first answer is back
  const t = tabs.fresh(false);
  eq("new: a talk of its own with a name that is no file", [isFree(one.tasks.talks.get(t)?.note ?? ""), tabs.floating(t), one.tasks.history.store.size], [true, true, 0]);
  eq("new: the first question goes", host.followUp(null as unknown as EditorView, t, "how to show a limit does not exist"), "sent");
  await tick();
  eq("new: sent with no note text, said to belong to no note", [one.sent[0].prompt.includes("belongs to no note yet"), one.sent[0].prompt.includes("⟨HERE⟩")], [true, false]);
  one.sent[0].ok("Find two paths with different values."); await tick(); await tick();
  await one.tasks.history.flush();
  const k = saved(one.hist.text)[0];
  eq("new: kept once answered, under its own name, no place", [isFree(k?.note ?? ""), !!k?.place, k?.rounds.length], [true, false, 1]);
  eq("its view says where it is", tabs.whereOf(t, k?.key).kind, "free");

  // a second question: the rounds go along, still no note
  eq("goes on", host.followUp(null as unknown as EditorView, t, "and in two variables?"), "sent"); await tick();
  eq("goes on: earlier rounds along", one.sent[1].prompt.includes("Find two paths"), true);
  one.sent[1].ok("Same idea along lines."); await tick(); await tick();
  eq("two rounds", one.tasks.talks.get(t)?.rounds.length, 2);

  // 查看发送内容: what the next one would go with, sent nowhere
  const sentBefore = one.sent.length;
  const preview = sentText(one.tasks.follow, null, t, "third?");
  eq("sent text: built like the real one, nothing sent", [preview.includes("third?"), preview.includes("Same idea along lines."), one.sent.length], [true, true, sentBefore]);

  // 重命名 survives a reload
  renameKept(one.tasks.history, k.key, "  Limits that do not exist  ");
  await one.tasks.history.flush();
  eq("renamed: kept trimmed, read back", readFile(one.hist.text ?? "").talks[0]?.title, "Limits that do not exist");
  renameKept(one.tasks.history, k.key, "");
  eq("renamed to nothing: the first question again", one.tasks.history.store.get(k.key)?.title, undefined);

  // 插入 with no place: at the cursor of the note you were in last; the note is the only thing changed
  const e = one.editor("# Notes\n\nText here.", 9, "a.md"); await tick();
  last = e.view;
  eq("insert with no place: at the cursor of the last note", [host.insert(e.view, t), e.doc], [true, "# Notes\n\nText here.\nSame idea along lines."]);
  eq("its button names the note", tabs.putWord(t), "插入到「a」");
  // Text selected there is never replaced unasked: you choose (user, 12-20)
  const e2 = one.editor("Keep this words.", 0, "a.md"); await tick();
  last = e2.view;
  e2.view.dispatch({ selection: { anchor: 5, head: 9 } });
  let asked: string[] = [], choose: ((i: number) => void) | null = null;
  const tabs2 = new TalkTabs(one.tasks, { noteOf: v => one.tasks.host.noteOf(v.state), lastEditor: () => last, say: () => {}, copy: () => {}, choose: (items, pick) => { asked = items; choose = pick; } });
  const host2 = tabs2.host(talkBlockHost(one.tasks));
  eq("selected text: asked first, nothing changed yet", [host2.insert(e2.view, t), asked, e2.doc], [false, ["替换选中文字", "在选区后插入"], "Keep this words."]);
  (choose as unknown as (i: number) => void)(1);
  eq("在选区后插入: on a line of its own after it, the selection kept", e2.doc, "Keep this words.\nSame idea along lines.");
  e2.view.dispatch({ selection: { anchor: 5, head: 9 } });
  host2.insert(e2.view, t); (choose as unknown as (i: number) => void)(0);
  eq("替换选中文字: only then", e2.doc.startsWith("Keep Same idea along lines. words."), true);
  e2.view.dispatch({ selection: { anchor: 0, head: 4 } });
  eq("no way to ask: never replaced, put after", [tabs.insert(talkBlockHost(one.tasks), t), e2.doc.startsWith("Keep Same")], [true, true]);
  last = e.view;

  // 关联到笔记: it moves into that note, where the cursor is; the tab follows it by its kept name
  e.view.dispatch({ selection: { anchor: e.doc.length } });
  one.tasks.follow.drafts.set(t, "half typed");
  const now = tabs.link(t);
  await tick();
  const rec = one.tasks.history.store.get(k.key);
  eq("linked: into a.md, no longer free or lost, a new talk number", [rec?.note, !!rec?.lost, typeof now === "number" && now !== t], ["a.md", false, true]);
  eq("linked: the line you were typing came along", typeof now === "number" ? one.tasks.follow.drafts.get(now) : "", "half typed");
  eq("linked: it stands at the cursor in the note", e.marks.map(m => [m.from, !!m.point]), [[e.doc.length, true]]);
  eq("linked: still the same record (no second one)", one.tasks.history.store.size, 1);
  eq("never sent anything by itself", one.sent.length, sentBefore);

  // 替换选中文字 on a table: what changes in it is shown over it first, and the discussion still has no place (user 12-26 千万不能擅自改内容)
  const TBL = "| 杯子 | 温度 |\n| --- | --- |\n| 纸杯 | 70 ℃ |", e3 = one.editor("前文\n\n" + TBL + "\n\n后文", 0, "a.md"); await tick();
  const free = tabs2.fresh(false);
  one.tasks.talks.answered(free, one.tasks.talks.get(free)!.note, 9001, "列成表", TBL.replace("70 ℃", "75 ℃"));
  last = e3.view;
  e3.view.dispatch({ selection: { anchor: 4, head: 4 + TBL.length } });
  host2.insert(e3.view, free); (choose as unknown as (i: number) => void)(0);
  eq("替换选中的表格: shown first, nothing written", [!!changeOf(e3.view.state), e3.doc.includes("70 ℃")], [true, true]);
  takeChange(e3.view);
  eq("替换选中的表格: taken → in, marked as taken, still with no place", [e3.doc.includes("75"), e3.doc.includes("70 ℃"), one.tasks.talks.get(free)?.rounds[0].taken, tabs2.floating(free), !!tabs2.viewFor(free)], [true, false, true, true, false]);
  one.tasks.stop(); await tick();
})();

await (async () => {
  // 临时讨论: never written; closing forgets it. A normal one closed while answering goes on and is kept.
  const one = setup();
  await one.tasks.loadHistory();
  const tabs = new TalkTabs(one.tasks, { noteOf: v => one.tasks.host.noteOf(v.state), lastEditor: () => null, say: () => {}, copy: () => {} });
  const host = tabs.host(talkBlockHost(one.tasks));
  const temp = tabs.fresh(true);
  host.followUp(null as unknown as EditorView, temp, "quick check"); await tick();
  one.sent[0].ok("Sure."); await tick(); await tick();
  await one.tasks.history.flush();
  eq("temporary: answered, nothing written", [one.tasks.talks.get(temp)?.rounds.length, saved(one.hist.text).length], [1, 0]);
  tabs.closed(temp);
  eq("temporary closed: forgotten", one.tasks.talks.get(temp), undefined);

  const kept = tabs.fresh(true);
  host.followUp(null as unknown as EditorView, kept, "keep me"); await tick();
  one.sent[1].ok("Kept."); await tick(); await tick();
  tabs.keep(kept);
  await one.tasks.history.flush();
  eq("保留这个讨论: written from then on", saved(one.hist.text).map(x => x.rounds[0].request), ["keep me"]);

  const busy = tabs.fresh(false);
  host.followUp(null as unknown as EditorView, busy, "long one"); await tick();
  tabs.closed(busy);
  eq("closed while its first answer is on the way: it goes on", !!one.tasks.desk.liveOf(busy), true);
  one.sent[2].ok("Done."); await tick(); await tick();
  await one.tasks.history.flush();
  eq("…and is kept when it comes", saved(one.hist.text).map(x => x.rounds[0].request).sort(), ["keep me", "long one"]);

  // A new one whose first question fails stays (empty) for you to ask again; its question is kept as not sent
  const fail = tabs.fresh(false);
  host.followUp(null as unknown as EditorView, fail, "will fail"); await tick();
  one.sent[3].no(new Error("timeout")); await tick(); await tick(); await tick();
  eq("first question failed: the discussion stays, the question is kept to try again", [!!one.tasks.talks.get(fail), one.tasks.follow.heldIn(fail).map(h => h.text)], [true, ["will fail"]]);
  one.tasks.stop(); await tick();
})();

await (async () => {
  // A lost one (its place is gone) goes on floating: same record, kept lost, rounds only
  const one = setup();
  const now = Date.now();
  one.hist.text = JSON.stringify({ version: 2, talks: [{ key: "l1", mode: "deep", note: "a.md", paths: ["a.md"], source: "", boxed: true, lost: true, rounds: [{ request: "why", answer: "Because.", taken: false }], seen: "", startedAt: now - 9000, usedAt: now - 9000 }] });
  await one.tasks.loadHistory();
  const tabs = new TalkTabs(one.tasks, { noteOf: v => one.tasks.host.noteOf(v.state), lastEditor: () => null, say: () => {}, copy: () => {} });
  const t = tabs.live("l1");
  eq("lost: brought back floating", [t !== undefined, t !== undefined && tabs.floating(t), t !== undefined && tabs.whereOf(t, "l1").kind], [true, true, "lost"]);
  if (t === undefined) return;
  tabs.host(talkBlockHost(one.tasks)).followUp(null as unknown as EditorView, t, "again please"); await tick();
  one.sent[0].ok("Again."); await tick(); await tick();
  await one.tasks.history.flush();
  eq("lost: goes on, still lost, same record", saved(one.hist.text).map(x => [x.key, !!x.lost, x.rounds.length]), [["l1", true, 2]]);
  // 插入 of a lost one: only into its own note, never another one you happen to be in (user, 12-20)
  const other = one.editor("Other note.", 11, "b.md"), opened: string[] = [], told: string[] = [];
  let mine: EditorView | null = null;
  const tabs3 = new TalkTabs(one.tasks, { noteOf: v => one.tasks.host.noteOf(v.state), lastEditor: () => other.view, say: x => told.push(x), copy: () => {}, viewOf: n => (n === "a.md" ? mine : null), showNote: n => opened.push(n) });
  eq("lost: its button names its own note", tabs3.putWord(t), "插入到「a」");
  eq("lost, its note not open: opened, nothing put anywhere", [tabs3.insert(talkBlockHost(one.tasks), t), opened, other.doc, told[0]?.includes("「a」")], [false, ["a.md"], "Other note.", true]);
  const own = one.editor("Mine.", 5, "a.md"); mine = own.view;
  eq("lost, its note open: at the cursor there", [tabs3.insert(talkBlockHost(one.tasks), t), own.doc, other.doc], [true, "Mine.\nAgain.", "Other note."]);
  eq("moving a live one is refused", moveKept(one.tasks.history, "l1", "b.md", []), false);
  eq("free names are not files", isFree(FREE_NOTE + "x"), true);
  one.tasks.stop(); await tick();
})();
