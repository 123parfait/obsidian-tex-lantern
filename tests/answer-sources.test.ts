// 0.5.3: an answer on its way from AI to you. Its tags never show; what it quotes is compared with what was sent; what
// does not match is asked again once, only those places; and the sentences are kept with their place in their note.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { findAnchor } from "../src/core/anchor";
import { quotedIn, textsOf } from "../src/services/task-prompt";
import { partsOf } from "../src/editor/source-marks";
import { pickItems } from "../src/tasks/pick";
import { readTags, retag } from "../src/context/cite";
import { checkAnswer, piecesWithTags } from "../src/services/answer-check";
import { onlyByAi, withoutAi } from "../src/services/ai-wrote";
import type { FoundPart } from "../src/context/find-parts";

const HERE = "# 咖啡\n\n## 想法\n\n想比较手冲和法压壶。粉 15 g。\n\n", THERE = "## 二月\n\n手冲两次，萃取率 18.0%、19.0%。\n\n## 三月\n\n手冲**三次**，萃取率 19.8%、20.1%、20.4%。\n\n豆子放了 9 天。\n";
const part: FoundPart = { key: "记录/手冲记录.md#三月", path: "记录/手冲记录.md", name: "手冲记录", heading: "三月", text: "手冲**三次**，萃取率 19.8%、20.1%、20.4%。\n\n豆子放了 9 天。", snippet: "", terms: [] };
const GOOD = `手冲平均 20.1%。<src n="2">手冲三次，萃取率 19.8%、20.1%、20.4%。</src><calc>(19.8+20.1+20.4)/3 = 20.1%</calc> 你用 15 g 粉。<src n="1">想比较手冲和法压壶。粉 15 g</src> 豆子可能不够新鲜。<guess/>`;
const start = (deep = true, request = "手冲怎么样", found: FoundPart[] | undefined = [part]) => {
  const k = setup();
  k.notes.set("记录/手冲记录.md", THERE);
  const e = k.editor(HERE, undefined, "咖啡.md"), t = k.tasks.sendAt(e.view, HERE.length, request, deep, undefined, undefined, { found });
  if (typeof t === "string") throw new Error(t);
  const rounds = () => k.tasks.talks.get(t.talk)?.rounds ?? [];
  return { ...k, e, t, rounds, wait: async () => { for (let i = 0; i < 6; i++) await tick(); } };
};

await (async () => {
  const { sent, t, rounds, e, wait } = start();
  eq("asked: with the texts by number, right before the question", [/\[1\] the note being written; \[2\] the note "手冲记录", under "三月"/.test(sent[0].prompt), sent[0].prompt.indexOf("by number") < sent[0].prompt.lastIndexOf("\nRequest: ")], [true, true]);
  sent[0].how.onPartial?.(GOOD.slice(0, 40));
  eq("while it is written: no tag shows", t.partial, "手冲平均 20.1%。");
  sent[0].ok(GOOD); await wait();
  const r = rounds()[0], s = r.sources ?? [];
  eq("answer: without its tags, asked once", [r.answer, sent.length], ["手冲平均 20.1%。你用 15 g 粉。豆子可能不够新鲜。", 1]);
  eq("sources: which note, under which heading, the sentence as it stands there", s.map(x => [x.id, x.kind, x.path, x.name, x.heading, x.quote, x.check]),
    [[1, "note", "记录/手冲记录.md", "手冲记录", "三月", "手冲**三次**，萃取率 19.8%、20.1%、20.4%。", "same"], [2, "note", "咖啡.md", "咖啡", "想法", "想比较手冲和法压壶。粉 15 g。", "same"]]);
  const at = (doc: string, i: number) => { const a = s[i].anchor, f = a && findAnchor(doc, a); return f?.found === "exact" ? doc.slice(f.from, f.to) : f?.found; };
  eq("sources: found again at their place", [at(THERE, 0), at(HERE, 1), at("前面加了一段。\n\n" + THERE, 0), at(THERE.replace("20.1", "20.7"), 0)], [s[0].quote, s[1].quote, s[0].quote, "lost"]);
  eq("marks: what each sentence rests on", r.marks?.map(m => [m.is, r.answer.slice(m.from, m.to), m.ids ?? [], m.sums ?? []]),
    [["source", "手冲平均 20.1%。", [1], ["(19.8% + 20.1% + 20.4%) ÷ 3 = 20.1%"]], ["source", "你用 15 g 粉。", [2], []], ["guess", "豆子可能不够新鲜。", [], []]]);
  eq("the note is not touched", e.doc, HERE);
})();

// What does not match is never asked again by itself (user 12-28): the answer stands as it came, marked; a second look
// is asked for with 「复核」.
await (async () => {
  const { sent, rounds, wait } = start();
  sent[0].ok(`手冲最高 20.9%。<src n="2">手冲三次，萃取率 19.8%、20.1%、20.9%</src> 法压没测。<guess/>`); await wait(); await wait();
  eq("not matching: not asked again, shown at once, the number marked", [sent.length, rounds()[0].answer, rounds()[0].marks?.filter(m => m.is === "number").map(m => rounds()[0].answer.slice(m.from, m.to))], [1, "手冲最高 20.9%。法压没测。", ["20.9%"]]);
  const b = start();
  b.sent[0].ok("手冲最高 20.9%。"); await b.wait(); await b.wait();
  eq("no source at all: the same", [b.sent.length, b.rounds()[0].answer, b.rounds()[0].marks?.map(m => m.is)], [1, "手冲最高 20.9%。", ["none", "number"]]);
})();

await (async () => {
  for (const [request, answer] of [["三阶单位矩阵", "$$\n\\begin{bmatrix}1&0&0\\\\0&1&0\\\\0&0&1\\end{bmatrix}\n$$"], ["搬家待办", "- [ ] 打包\n- [ ] 退租"]]) {
    const { sent, rounds, wait } = start(false, request, undefined);
    sent[0].ok(answer); await wait();
    eq(`;; ${request}: one request, nothing to say about it`, [sent.length, rounds()[0].answer, rounds()[0].sources, rounds()[0].marks], [1, answer, undefined, []]);
  }
  const { sent, rounds, wait } = start(false, "列个对比表");
  sent[0].ok(`| 做法 | 萃取率 |\n|---|---|\n| 手冲 | 20.4% |\n<src n="2">手冲三次，萃取率 19.8%、20.1%、20.4%</src>`); await wait();
  eq(";; with data: the tags are out, the source is kept", [rounds()[0].answer, rounds()[0].sources?.map(s => s.name)], ["| 做法 | 萃取率 |\n|---|---|\n| 手冲 | 20.4% |", ["手冲记录"]]);
})();

await (async () => {
  const { sent, rounds, wait } = start();
  sent[0].ok("```markdown\n手冲不错。\n\n法压也行。\n```"); await wait();
  eq("AI says nothing about where it comes from: the answer shows all the same, and that is said", [sent.length, rounds()[0].answer, rounds()[0].marks], [1, "手冲不错。\n\n法压也行。", [{ from: 0, to: 12, is: "none" }]]);
  const w = start();
  w.sent[0].ok("```markdown\n手冲不错。<guess/>\n\n法压也行。<known/>\n```"); await w.wait();
  eq("a wrapper around the answer does not move the tags", w.rounds()[0].marks?.map(m => [m.is, m.from]), [["guess", 0], ["known", 7]]);
  const a = start();
  a.sent[0].ok("<ask>哪一天的？</ask>"); await a.wait();
  eq("a question back is not compared", [a.sent.length, a.rounds()[0].asked, a.rounds()[0].marks], [1, true, undefined]);
  const q = start();
  q.notes.set("记录/手冲记录.md", THERE + "\n\n## 三月\n\n手冲**三次**，萃取率 19.8%、20.1%、20.4%。\n");
  q.sent[0].ok(GOOD); await q.wait();
  eq("the same sentence twice in that note: kept, but no place is guessed", [q.rounds()[0].sources?.[0].check, q.rounds()[0].sources?.[0].anchor], ["same", undefined]);
})();

// ---- going on with it ----------------------------------------------------------------------------------------------
await (async () => {
  const { sent, tasks, t, e, rounds, wait, s } = start();
  sent[0].ok(GOOD); await wait();
  eq("read: the passage that went along is named with the round", rounds()[0].read?.length, 1);
  tasks.followUp(e.view, t.talk, "那三次差多少"); await wait();
  eq("next question: the sentence quoted before goes along by number, its note does not", [/\[2\] sentences quoted earlier, from the note "手冲记录", under "三月"/.test(sent[1].prompt), sent[1].prompt.includes("豆子放了 9 天"), sent[1].prompt.includes("[2]\n手冲**三次**，萃取率 19.8%、20.1%、20.4%。")], [true, false, true]);
  sent[1].ok(`最多差 0.6 个百分点。<src n="2">手冲三次，萃取率 19.8%、20.1%、20.4%</src><calc>20.4 - 19.8 = 0.6</calc>`); await wait();
  eq("next question: a difference between two shares is in percentage points", [sent.length, rounds()[1].marks?.map(m => m.is)], [2, ["source"]]);
  eq("next question: the same source again, with its place", [rounds()[1].sources?.[0].path, !!rounds()[1].sources?.[0].anchor, rounds()[1].sources?.[0].id], ["记录/手冲记录.md", true, 1]);
  eq("next question: what was not sent again is not named as read again", rounds()[1].read, undefined);
  s.aiOffPaths = ["记录"];
  tasks.followUp(e.view, t.talk, "再说说"); await wait();
  eq("AI turned off for that folder since: nothing of this discussion goes any more", sent.length, 2);
  const talks = tasks.talks, quoted = quotedIn(talks, t.talk);
  eq("AI turned off for that folder: its sentences are not among the texts", [textsOf({ math: false, mode: "deep", note: "咖啡.md" }, quoted, []).map(x => x.path).includes("记录/手冲记录.md"), textsOf({ math: false, mode: "deep", note: "咖啡.md" }, quoted, ["记录"]).map(x => x.path).includes("记录/手冲记录.md")], [true, false]);
})();

// ---- cut short ---------------------------------------------------------------------------------------------------
await (async () => {
  const k = setup();
  (k.tasks.host as { quiet?: unknown }).quiet = { first: 1000, idle: 15 };
  const e = k.editor(HERE, undefined, "咖啡.md"), t = k.tasks.sendAt(e.view, HERE.length, "说说", true);
  if (typeof t === "string") throw new Error(t);
  k.sent[0].how.onPartial?.(`第一段说完了。<guess/>\n\n第二段也说完了。<src n="1">想比较手冲和法压壶。粉`);
  await new Promise(r => setTimeout(r, 60)); for (let i = 0; i < 6; i++) await tick();
  const r = k.tasks.talks.get(t.talk)?.rounds[0];
  eq("stopped in the middle of a tag: none of it is left in the answer", [r?.answer.includes("<"), r?.answer.startsWith("第一段说完了。"), r?.marks?.[0]?.is], [false, true, "guess"]);
})();

// ---- what AI wrote into the note itself proves nothing ------------------------------------------------------------
await (async () => {
  const { sent, tasks, traces, t, e, wait } = start();
  sent[0].ok("手冲比法压壶高 1.5 个百分点左右，可能因为水流。<guess/>"); await wait();
  sent[1]?.ok("好的"); await wait();
  tasks.put(e.view, t.talk);
  const line = e.doc.slice(e.doc.indexOf("手冲比"), e.doc.indexOf("水流。") + 3), n = sent.length;
  eq("(the guess is in the note)", line.startsWith("手冲比法压壶高"), true);
  const again = async (request: string) => {
    e.v.dispatch({ changes: { from: e.v.state.doc.length, insert: "\n\n" } });
    const x = tasks.sendAt(e.view, e.v.state.doc.length, request, true);
    if (typeof x === "string") throw new Error(x);
    sent[sent.length - 1].ok(`高一些。<src n="1">${line}</src> 粉用了 15 g。<src n="1">想比较手冲和法压壶。粉 15 g。</src>`); await wait();
    return tasks.talks.get(x.talk)?.rounds[0].sources?.map(s => [s.quote === line, s.byAi]);
  };
  eq("asked again: AI's own sentence is there, and said to be AI's; yours is not", await again("差多少"), [[true, true], [false, undefined]]);
  eq("…asked once: the sentence does stand there", sent.length, n + 1);
  traces.check(e.view, tasks.history.store.adoptsIn("咖啡.md")[0].id, true);
  eq("you marked it 已核对: it counts like any other", await again("再说一次"), [[true, undefined], [false, undefined]]);
  const text = "你写的 20.1%。\n\nAI 写的 20.1%。\n\n你写的 20.1%。";
  const ai = text.indexOf("AI 写的"), parts = [[ai, ai + 12]] as const;
  eq("only by AI: a sentence of its own, not one that also stands in your words", [onlyByAi(text, "AI 写的 20.1%。", parts), onlyByAi(text, "你写的 20.1%。", parts), onlyByAi(text, "20.1%。", parts), onlyByAi(text, "没有的", parts)], [true, false, false, false]);
  eq("only by AI: one number of AI's in your sentence is enough, one word is not", [onlyByAi("我量到萃取率是 20.1%。", "我量到萃取率是 20.1%。", [[8, 13]]), onlyByAi("我量到萃取率是很高的。", "我量到萃取率是很高的。", [[7, 8]])], [true, false]);
  eq("your words alone are what a question is held against", withoutAi(text, parts), "你写的 20.1%。\n\n\n\n\n你写的 20.1%。");
})();

// ---- several papers in one answer: each link becomes two (card, page), and every number still stands after its own sentence (user 12-29: ¹ stood after the third)
await (async () => {
  const who = ["Smith 2021", "Smith 2021", "Lee 2020", "Meyer 2019", "Garcia 2017"], file = ["a.pdf", "a.pdf", "b.pdf", "c.pdf", "d.pdf"], page = [3, 12, 1, 2, 8];
  const says = ["A lid keeps the cup warm.", "A thicker lid keeps it warm for longer.", "Paper cups cool down fast.", "The size of the cup changes how fast it cools.", "Glass cups cool down most slowly of all."];
  const link = (i: number) => `[[${file[i]}#page=${page[i]}|${who[i]}，第 ${page[i]} 页]]`, text = says.map((s, i) => `${link(i)}\n${s}`).join("\n\n"); // (the links it was given: one that was not there would not stay)
  const k = setup();
  k.notes.set("杯子.md", text);
  for (const [i, f] of file.entries()) k.cards.set(f, `${who[i]} A long title that stands on the card of this one`);
  const e = k.editor(HERE, undefined, "咖啡.md"), t = k.tasks.sendAt(e.view, HERE.length, "杯子怎么保温", true, undefined, undefined, { found: [{ key: "杯子.md#", path: "杯子.md", name: "杯子", heading: "", text } as never] });
  if (typeof t === "string") throw new Error(t);
  k.sent[0].ok("这几篇都没有给出时间。<guess/>\n\n" + says.map((s, i) => `${link(i)}说杯子的这一点${"很".repeat(i)}重要。<src n="2">${s}</src>`).join("\n\n") + "\n\n别的没有提到。<guess/>");
  for (let i = 0; i < 8; i++) await tick();
  const r = k.tasks.talks.get(t.talk)!.rounds[0], parts = partsOf(r, pickItems(r.answer));
  eq("(each source is two links now)", [(r.answer.match(/A long title/g) ?? []).length, (r.answer.match(/#page=/g) ?? []).length], [5, 5]);
  eq("each sentence has the number of its own source, none is said to have none", parts.map(p => (p.ids.length ? p.ids.map(id => r.sources?.find(s => s.id === id)?.quote) : p.kind)), ["guess", ...says.map(s => [s]), "guess"]);
})();
{
  const tags = (at: number[]) => at.map(x => ({ kind: "known" as const, text: "", at: x })), at = (was: string, now: string, l: number[]) => retag(tags(l), was, now).map(x => x.at);
  eq("two drawings cleaned: what stands between them moves by the first one only", at("ab\nlongline\ncd\nlongline\nef", "ab\nshort\ncd\nshort\nef", [2, 10, 12, 20, 22]), [2, 7, 9, 14, 16]);
  eq("a drawing of several lines left out for a few words", at("ab\none\ntwo\nthree\ncd", "ab\nx\ncd", [2, 13, 15]), [2, 3, 5]);
}

// ---- the name of a paper that was looked through is no number to look for (user 12-29: 「García 2023」 was orange, 〔待查〕 would have gone into the note)
{
  const names = ["\u00b4Smith-Lee 2021", "García 2023", "王小明 2022"], orange = (raw: string) => { const { text, tags } = readTags(raw); return checkAnswer(piecesWithTags(text, tags), { sent: [{ kind: "note", name: "n", path: "n.md", text: "A lid keeps the cup warm." }], said: "", names }).marks.filter(m => m.is === "number").map(m => text.slice(m.from, m.to)); };
  eq("said by its name: nothing is orange", [orange("Smith-Lee 2021、García 2023 和王小明 2022 在找到的段落里没有相关内容。<guess/>"), orange("Garcia（2023）和 Smith-Lee 等人（2021）没有提到。<guess/>")], [[], []]);
  eq("the year of another one, or a year without its name, is still looked for", [orange("Garcia 2021 没有提到。<guess/>"), orange("一项 2023 的研究没有提到。<guess/>")], [["2021"], ["2023"]]);
}
