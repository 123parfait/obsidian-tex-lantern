// The user's rule of 12-26: a note an answer rests on was changed after the answer was written → nothing goes in by
// itself, whatever way in: you choose 按新内容重算 or 仍插入旧答案. Asking AI again happens only when you press that.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import type { Mark, Source } from "../src/core/source";
import type { FoundPart } from "../src/context/find-parts";
import { setPending } from "../src/editor/talk-pending";
import { setPicking } from "../src/editor/talk-pick";
import { SourceFinder } from "../src/services/source-find";
import { type StaleAsk, sourcesFor } from "../src/services/fresh-gate";
import { pastAct, pastRows } from "../src/services/note-talks";
import { sentText } from "../src/services/follow-sent";
import { FREE_NOTE } from "../src/discuss/free-note";
import { talkBlockHost } from "../src/services/task-hosts";
import { TalkTabs } from "../src/services/talk-tabs";
import { redoRound } from "../src/services/redo";

const A = "第一次读数 120 mV。", B = "第二次读数 150 mV。", B2 = "第二次读数 180 mV。", HERE = `## 记录\n\n${A}\n${B}\n\n`;
const REPLY = `${A}<src n="1">${A}</src>\n${B}<src n="1">${B}</src>`, ANSWER = `${A}\n${B}`, NEW = `${B2}<src n="1">${B2}</src>`;
const OTHER = "法压壶四分钟，萃取率 18.6%。", part: FoundPart = { key: "法压.md#四月", path: "法压.md", name: "法压", heading: "四月", text: OTHER, snippet: "", terms: [] };

/** A request with its answer back. The note is open: its text is known at once, as on screen. */
const start = async (deep = false, o: { reply?: string; found?: FoundPart[]; request?: string } = {}) => {
  const k = setup(), asked: StaleAsk[] = [];
  await k.tasks.loadHistory();
  const e = k.editor(HERE, undefined, "记录.md"), stamps = new Map<string, number>();
  let version = 0;
  Object.assign(k.tasks.host, { askStale: (a: StaleAsk) => { asked.push(a); }, openText: (p: string) => (p === "记录.md" ? e.doc : undefined),
    noteStamp: (p: string) => (p === "记录.md" ? e.v.state.doc : k.notes.has(p) ? stamps.get(p) ?? 0 : null) });
  /** Another note, not open, is changed (null = deleted). */
  const other = (path: string, text: string | null) => { stamps.set(path, ++version); if (text === null) k.notes.delete(path); else k.notes.set(path, text); };
  other("法压.md", `## 四月\n\n${OTHER}\n`);
  const t = k.tasks.sendAt(e.view, HERE.length, o.request ?? "列出读数", deep, undefined, undefined, o.found ? { found: o.found } : {});
  if (typeof t === "string") throw new Error(t);
  const wait = async () => { for (let i = 0; i < 8; i++) await tick(); };
  await wait();
  k.sent[0].ok(o.reply ?? REPLY); await wait();
  e.moveTo(HERE.length);
  /** 150 → 180 in the note itself. */
  const change = () => { const at = e.doc.indexOf("150 mV"); e.v.dispatch({ changes: { from: at, to: at + 3, insert: "180" } }); };
  const end = () => { e.moveTo(e.marks[0]?.to ?? e.doc.length); };
  return { ...k, e, t, wait, asked, other, change, end, was: () => e.doc.replace("180 mV", "150 mV"), box: talkBlockHost(k.tasks) };
};

{ // Which sentences a part of an answer rests on
  const src = (id: number): Source => ({ id, kind: "note", path: "a.md", name: "a", quote: "q" + id, check: "same" }), one = src(1), two = src(2);
  const answer = "甲。\n乙。\n丙。", m = (from: number, is: string, ids?: number[]): Mark => ({ from, to: from + 2, is, ...(ids ? { ids } : {}) });
  const r = { answer, sources: [one, two], marks: [m(0, "source", [1]), m(3, "source", [2]), m(6, "guess")] }, ids = (t?: string) => sourcesFor(r, t).map(s => s.id);
  eq("the whole answer: all of them", [ids(), ids(answer), ids(" " + answer + "\n")], [[1, 2], [1, 2], [1, 2]]);
  eq("a sentence with its own: only that", [ids("甲。"), ids("乙。"), ids("甲。\n乙。")], [[1], [2], [1, 2]]);
  eq("inferred, or beside one that is: all of them", [ids("丙。"), ids("乙。\n丙。")], [[1, 2], [1, 2]]);
  const once = (is: string, part: string) => sourcesFor({ answer: "读数 150。\n1. 差 30。对。", sources: [one, two], marks: [m(11, is, [1])].map(x => ({ ...x, from: 11, to: 16 })) }, part).map(s => s.id);
  eq("AI named its sources once, at the end: a line without any asks about all of them", once("source", "读数 150。"), [1, 2]);
  eq("only half of a line has its own: all of them", once("source", "1. 差 30。对。"), [1, 2]);
  eq("the number of a list is no word of its own", once("source", "1. 差 30。"), [1]);
  eq("common knowledge: none", sourcesFor({ ...r, marks: [m(6, "known")] }, "丙。"), []);
  eq("edited by you: all of them, to be safe", ids("甲改过。"), [1, 2]);
  eq("worked out from numbers: all of them", sourcesFor({ ...r, marks: [m(6, "sum")] }, "丙。").length, 2);
}

await (async () => {
  const { e, asked, sent, change, end, tasks, t } = await start();
  eq(";; nothing changed: Tab puts it in, nothing is asked", [e.tab(), e.doc, asked.length], [true, HERE + ANSWER, 0]);
  e.undo(); await tick();
  e.v.dispatch({ changes: { from: 0, insert: "前言。\n\n" } }); end();
  eq("text added elsewhere in the note: still goes in", [e.tab(), e.doc, asked.length], [true, "前言。\n\n" + HERE + ANSWER, 0]);
  e.undo(); await tick(); change(); end();
  const before = e.doc;
  eq(";; the sentence was changed: Tab writes nothing (nor a tab into the line)", [e.tab(), e.doc, asked.length], [true, before, 1]);
  eq("…it says which one, and what it said", asked[0].changed.map(c => [c.is, c.source.quote]), [["changed", B]]);
  eq("…AI is not asked by itself; the answer still waits", [sent.length, tasks.board.get(t.id)?.state], [1, "ready"]);
  asked[0].back();
  eq("Esc: nothing at all", [e.doc, sent.length], [before, 1]);
  e.tab(); asked[1].anyway();
  eq("仍插入旧答案: the answer as it was", [e.doc, sent.length, tasks.board.get(t.id)], [before + ANSWER, 1, undefined]);
  eq("…Ctrl+Z once: out again", [e.undo(), e.doc], [true, before]);
  await tick(); end();
  eq("…and it is not asked about twice", [e.tab(), e.doc, asked.length], [true, before + ANSWER, 2]);
})();

await (async () => {
  const { e, asked, sent, change, end, tasks, t, wait, failures } = await start();
  change(); end(); e.tab();
  asked[0].redo?.(); await wait();
  eq("按新内容重算: asked once more, the same question", [sent.length, sent[1]?.prompt.includes("Request: 列出读数")], [2, true]);
  eq("…with the note as it is now, and nothing of the old text", [sent[1].prompt.includes(B2), sent[1].prompt.includes("150 mV")], [true, false]);
  eq("…the note is as you left it", e.doc.includes(ANSWER), false);
  sent[1].no(new Error("timeout")); await wait();
  eq("it fails: the old answer is still there", [tasks.board.get(t.id)?.versions, failures()], [[ANSWER], ["timeout"]]);
  e.tab(); asked[1].redo?.(); await wait(); sent[2].ok(NEW); await wait(); end();
  eq("the new answer is the one shown, the old one the version before", [tasks.board.get(t.id)?.versions, e.ghost?.insert], [[ANSWER, B2], B2]);
  const n = asked.length;
  eq("Tab: in at once, it rests on the note as it is", [e.tab(), e.doc.endsWith("\n\n" + B2), asked.length], [true, true, n]);
})();

await (async () => {
  const { e, asked, sent, change, end, wait, tasks, t } = await start();
  change(); end(); e.tab(); asked[0].redo?.(); await wait(); sent[1].ok(NEW); await wait(); end();
  e.key("prev");
  eq("the version before is chosen again: asked again before it goes in", [e.tab(), asked.length, tasks.board.get(t.id)?.state], [true, 2, "ready"]);
})();

await (async () => {
  const { e, asked, change, tasks, t, box, sent, wait } = await start(true);
  change();
  const before = e.doc;
  eq("the button in a discussion: nothing goes in", [box.insert(e.view, t.talk), e.doc, asked.length], [false, before, 1]);
  eq("a sentence that rests on what was not changed goes in", [box.insert(e.view, t.talk, 0, A), e.doc.endsWith(A), asked.length], [true, true, 1]);
  e.undo(); await tick();
  setPicking(t.talk, ANSWER, { at: 0, picked: new Set([1]) });
  e.v.dispatch({ effects: setPending.of({ talk: t.talk, round: 0, answer: ANSWER, pos: HERE.length }) }); e.moveTo(HERE.length);
  e.tab();
  eq("待插入: held back too, and it goes on waiting", [e.doc, asked.length], [before, 2]);
  asked[1].anyway();
  eq("…put in all the same: only what was picked", e.doc, before + B);
  e.undo(); await tick();
  eq("a preview of what the next question sends is built", sentText(tasks.follow, e.view, t.talk, "再短一点").includes("changed since"), true);
  const n = sent.length;
  box.followUp(e.view, t.talk, "再短一点"); await wait();
  const p = sent[n]?.prompt ?? "";
  eq("a question more on it: AI is told that the note was changed, and cannot quote the old sentence as a source", [p.includes("the note this answer rested on was changed since"), p.includes(B2), /\[\d+\][^\n]*quoted earlier/.test(p)], [true, true, false]);
  sent[n].ok(B); await wait(); sent[n + 1]?.ok("好的"); await wait();
  eq("…an old number that comes back is not taken for true", tasks.talks.forNote(t.talk, t.id, B).includes("150 mV〔待查〕"), true);
})();

await (async () => { // a note that is not open is read first
  const { e, asked, other, wait, sent, end } = await start(false, { found: [part], reply: `${OTHER}<src n="2">${OTHER}</src>` });
  eq("another note, not looked at yet: Tab waits for it…", [e.tab(), e.doc, asked.length], [true, HERE, 0]);
  await wait();
  eq("…and the answer goes in", [e.doc, asked.length], [HERE + OTHER, 0]);
  e.undo(); await tick(); end();
  other("法压.md", "## 四月\n\n法压壶四分钟，萃取率 17.2%。\n");
  e.tab(); await wait();
  eq("that note was changed: nothing goes in", [e.doc, asked.length, asked[0]?.changed[0].is], [HERE, 1, "changed"]);
  asked[0].redo?.(); await wait();
  eq("按新内容重算: with its passage as it is now", [sent.length, sent[1].prompt.includes("17.2%"), sent[1].prompt.includes("18.6%"), sent[1].prompt.includes('heading="四月"')], [2, true, false, true]);
  sent[1].ok(OTHER); await wait(); sent[2]?.ok("好的"); await wait(); end();
  e.key("prev"); other("法压.md", null); e.tab(); await wait();
  eq("that note is gone: said so", asked.at(-1)?.changed.map(c => c.is), ["gone"]);
})();

await (async () => { // typed on while the note was being read
  const { e, asked, wait } = await start(false, { found: [part], reply: `${OTHER}<src n="2">${OTHER}</src>` });
  e.tab(); e.type("我接着写"); await wait();
  eq("you went on writing meanwhile: nothing lands in the middle of it", [e.doc, asked.length], [HERE + "我接着写", 0]);
})();

await (async () => { // AI off by now
  const { e, asked, sent, change, end, wait, may } = await start();
  change(); end(); e.tab(); may.ask = false; asked[0].redo?.(); await wait();
  eq("AI was turned off meanwhile: 重算 sends nothing", [sent.length, e.doc.includes(ANSWER)], [1, false]);
})();

await (async () => { // its answer is in the note, more is put in from the discussion; then its own tab
  const { e, asked, sent, change, tasks, t, wait, box } = await start(true);
  box.insert(e.view, t.talk);
  const at = e.doc.indexOf("150 mV"); e.v.dispatch({ changes: { from: at, to: at + 3, insert: "180" } });
  box.insert(e.view, t.talk, 0, B);
  eq("already used once: more of it is held back all the same", asked.length, 1);
  const n = sent.length;
  asked[0].redo?.(); await wait();
  eq("重算 there is the next round of the discussion", [sent.length, sent[n].prompt.includes("Request: 列出读数"), sent[n].prompt.includes(B2)], [n + 1, true, true]);
  sent[n].ok(NEW); await wait();
  eq("…its answer stands in the discussion", tasks.talks.get(t.talk)?.rounds.map(r => r.answer), [ANSWER, B2]);
  change();
})();

await (async () => {
  const { e, asked, change, tasks, t } = await start(true), other = e.view;
  change();
  const tabs = new TalkTabs(tasks, { noteOf: () => "b.md", lastEditor: () => other, say: () => {}, copy: () => {} }), host = tabs.host(talkBlockHost(tasks));
  tasks.follow.floats.add(t.talk);
  tasks.talks.get(t.talk)!.note = FREE_NOTE + "x";
  const doc = e.doc;
  tabs.insert(talkBlockHost(tasks), t.talk);
  eq("from a tab: held back", [e.doc, asked.length], [doc, 1]);
  asked[0].anyway();
  eq("…put in all the same", [e.doc.includes(ANSWER), typeof host.insert], [true, "function"]);
})();

await (async () => { // the list of this note's discussions, and an answer brought back
  const { e, asked, change, tasks, t, end } = await start(true);
  change(); end();
  const row = { ...pastRows(tasks, e.v.state, "记录.md")[0], to: undefined };
  const doc = e.doc;
  eq("from the list, its place lost: held back", [pastAct(tasks, { noteOf: () => "记录.md" }, e.view, row, "answer"), e.doc, asked.length, asked[0]?.redo], [false, doc, 1, undefined]);
  tasks.kept.keep({ answer: ANSWER, request: "列出读数", note: "记录.md", math: false, deep: true, rests: tasks.talks.roundOf(t.talk, t.id, ANSWER) });
  e.moveTo(0); tasks.bringBack(e.view); e.tab();
  eq("找回的 AI 答案: held back", [e.doc, asked.length], [doc, 2]);
  asked[1].anyway();
  eq("…put in all the same", e.doc, ANSWER + doc);
})();

await (async () => { // a note renamed: the gray answer still names it by its old path, and nothing in it was changed
  const notes = new Map([["旧名.md", A]]);
  const f = new SourceFinder({ settings: () => ({ aiOffPaths: ["私人/"] }), noteStamp: p => (notes.has(p) ? 1 : null), openText: p => notes.get(p) });
  const s: Source = { id: 1, kind: "note", path: "旧名.md", name: "旧名", quote: A, check: "same" };
  const move = (from: string, to: string) => { notes.set(to, notes.get(from)!); notes.delete(from); f.moved(from, to); };
  eq("a note in its place", f.now(s)?.is, "same");
  move("旧名.md", "中间.md"); move("中间.md", "新名.md");
  eq("renamed twice: still the same", f.now(s)?.is, "same");
  move("新名.md", "旧名.md");
  eq("named back: no circle", f.now(s)?.is, "same");
  move("旧名.md", "私人/旧名.md");
  eq("moved to where AI is off: not read", f.now(s)?.is, "off");
  move("私人/旧名.md", "别处.md"); notes.clear();
  eq("deleted: gone", f.now(s)?.is, "gone");
})();

// ── 0.5.5: the ways a drawing or a table goes in
const SVG = "```svg\n<svg viewBox=\"0 0 9 9\"><text>150 mV</text></svg>\n```";
await (async () => {
  const { e, asked, change, end, tasks, t, wait } = await start(false, { reply: `${SVG}\n<src n="1">${B}</src>`, request: "画一个读数示意图" }), saves: string[] = [];
  tasks.host.drawings = { check: a => Promise.resolve(a), save: s => { saves.push(s); return Promise.resolve("![[图.svg]]"); } };
  change(); end();
  const before = e.doc;
  eq("a sketch on a changed sentence: shown, and Tab writes nothing", [e.ghost?.thing?.title, e.tab(), e.doc, asked.length], ["新的示意图", true, before, 1]);
  eq("…nor from its box: asked first, no picture file is written", [tasks.put(e.view, t.talk), e.doc, asked.length, saves.length], [false, before, 2, 0]);
  asked[1].anyway(); await wait();
  eq("…put in all the same: one file, not asked again", [e.doc.includes("![[图.svg]]"), asked.length, saves.length], [true, 2, 1]);
})();
await (async () => {
  const k = setup(), table = "| 杯子 | 开始 |\n| --- | --- |\n| 纸杯 | 90 |\n| 玻璃杯 | 90 |", doc = "# 冷却\n\n" + table, e = k.editor(doc, doc.length);
  const t = k.tasks.sendAt(e.view, doc.length, "改一下", false, undefined, { from: 6, to: doc.length, cells: { r0: 1, r1: 1, c0: 1, c1: 1 } });
  if (typeof t === "string") throw new Error("not sent");
  const words = "row 1 below the header";
  k.sent[0].ok(table.replace("90", "85")); for (let i = 0; i < 8; i++) await tick();
  const round = k.tasks.talks.get(t.talk)!.rounds.length - 1;
  await redoRound(k.tasks, e.view, t.talk, round); for (let i = 0; i < 8; i++) await tick();
  eq("按新内容重算 for picked cells: AI is told which again", [k.sent.length, k.sent[0].prompt.includes(words), k.sent[1]?.prompt.includes(words), k.tasks.board.get(t.id)?.cells], [2, true, true, { r0: 1, r1: 1, c0: 1, c1: 1 }]);
})();
