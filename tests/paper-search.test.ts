// 加出处 and questions over several papers look in the papers' full text (0.5.5, user 12-29): which papers, what goes along,
// what is said of it. A stand-in AI; no paper leaves this computer but the places that were found.
import { eq } from "./harness";
import { type DocTexts, setDocTexts } from "../src/services/doc-parts";
import { type PaperOf, lookInPapers, papersFor, papersLine } from "../src/services/paper-search";
import type { RunnerHost } from "../src/services/task-runner";
import { readRound, roundOut } from "../src/discuss/round-format";
import type { Talks } from "../src/discuss/talks";
import type { RunHandle } from "../src/tasks/board";
import type { Task } from "../src/tasks/types";

const LID = "With a lid the water cooled by up to 9 °C in ten minutes.", COLD = "For cold drinks the lid made no difference.", page = (f: string, n: number, t: string) => `[[${f}.pdf#page=${n}|${f}，第 ${n} 页]]\n${t}`;
const texts: Record<string, string> = { "Smith.pdf": page("Smith", 4, `${LID} SECRET-A ${"Cups were washed first. ".repeat(60)}`) + "\n\n" + page("Smith", 9, `${"Nothing here is about it. ".repeat(60)} PRIVATE-END`), "Lee.pdf": page("Lee", 2, COLD), "Wu.pdf": page("Wu", 1, "Beans were roasted twice.") };
const paper = (name: string): PaperOf => ({ card: `资料/${name}.md`, path: `${name}.pdf`, name: `${name} 2022`, text: `论文: ${name}\n关键词: 杯盖 lid\n核心结论: AI 写的话\n[[${name}.pdf#page=4|${name}，第 4 页]] “A sentence of ${name}.”` });
const ALL = ["Smith", "Lee", "Wu"].map(paper);
const reads: string[] = [];
setDocTexts({ text: async (p: string) => { reads.push(p); return texts[p] ?? null; } } as unknown as DocTexts);
const host = (o: { off?: string[]; first?: boolean; reply?: string; fail?: boolean; may?: boolean } = {}) => { const asked: string[] = [];
  return { asked, h: { settings: () => ({ aiOffPaths: o.off ?? [], papersFirst: o.first ?? true }), mayAsk: () => o.may ?? true, papers: () => ALL, ask: async (p: string) => { asked.push(p); if (o.fail) throw new Error("timeout"); return o.reply ?? '{"things": [["lid", "杯盖"], ["cooled", "difference", "降温"]]}'; } } as unknown as RunnerHost }; };
const run = { cancelled: () => false, onCancel: () => {}, also: () => {}, partial: () => {}, short: () => {} } as unknown as RunHandle, talks = (rounds: unknown[] = []) => ({ get: () => ({ rounds }) }) as unknown as Talks;
const task = (o: Partial<Task>): Task => ({ id: 1, talk: 1, mode: "quick", paths: ["记.md"], note: "记.md", asking: "", request: "", prompt: "P", math: false, auto: false, sent: [], ...o }) as Task;

(async () => {
  const src = { asking: "给这句话加上出处", selected: "加盖以后降温慢" };
  const names = (o: Partial<Task>, off?: string[], before?: Parameters<typeof papersFor>[2]) => papersFor(host({ off }).h, task(o), before).map(p => p.path);
  const doc = [{ kind: "note", path: "Smith.pdf", name: "Smith 2022 原文", text: "x" }], card = [{ kind: "note", path: "资料/Lee.md", name: "Lee", text: ALL[1].text }];
  eq("for a source, and for a question over several: all there are, the one whose card goes along first", [names(src), names({ asking: "哪几篇论文讲了杯盖？", sent: card })], [["Smith.pdf", "Lee.pdf", "Wu.pdf"], ["Lee.pdf", "Smith.pdf", "Wu.pdf"]]);
  eq("other questions: only the papers whose cards go along", [names({ asking: "杯盖为什么有用？" }), names({ asking: "杯盖为什么有用？", sent: card })], [[], ["Lee.pdf"]]);
  const deep = { asking: "杯盖为什么有用？", mode: "deep" as const };
  eq("a ;;; question looks in all of them, whatever its words, the nearest first; not when that is turned off, for selected text, by itself, or with 「只看这一篇」", [names(deep).length, names({ ...deep, sent: card })[0], papersFor(host({ first: false }).h, task(deep)).length, names({ ...deep, selected: "x" }).length, names({ ...deep, auto: true }).length, names({ ...deep, scope: "note" }).length], [3, "Lee.pdf", 0, 0, 0, 0]);
  eq("a paper that goes along whole needs no search, unless others are asked for", [names({ asking: "这篇论文里说了什么？", sent: doc }), names({ asking: "和其他论文比呢？", sent: doc })], [[], ["Lee.pdf", "Wu.pdf"]]);
  eq("going on in that discussion: the same papers again", names({ asking: "那冷的呢？" }, [], [{ path: "Lee.pdf", name: "Lee 2022 原文", heading: "", bits: 1 }]), ["Lee.pdf"]);
  eq("never one where AI is off (paper or card), nor one you took out with ×, nor with 「只看这一篇」, nor for a formula or a rewording", [names(src, ["Smith.pdf"]), names(src, ["资料"]), names({ ...src, without: ["资料/Lee.md"] }), names({ ...src, scope: "note" }), names({ ...src, math: true }), names({ asking: "写得更清楚一点", selected: "x", sent: card })],
    [["Lee.pdf", "Wu.pdf"], [], ["Smith.pdf", "Wu.pdf"], [], [], []]);
  eq("said before it is sent", [papersLine(papersFor(host().h, task(src)).length).includes("3 篇"), papersLine(papersFor(host().h, task({ asking: "你好" })).length)], [true, ""]);

  { // a source
    const { h, asked } = host(), t = task({ ...src, sent: [{ kind: "note", here: true, path: "记.md", name: "记", text: "加盖以后降温慢" }, ...card] });
    await lookInPapers(h, t, run, talks());
    eq("AI is asked for the words once, and gets nothing of a paper or a card for it", [asked.length, /SECRET|A sentence|AI 写的话/.test(asked[0]), asked[0].includes(src.selected)], [1, false, true]);
    eq("what was found goes along, of its paper, with the link before it", t.sent!.map(s => s.path), ["记.md", "资料/Lee.md", "Lee.pdf", "Smith.pdf"]);
    eq("…the places, not the paper; and against as well as for", [t.prompt.includes(LID), t.prompt.includes(COLD), t.prompt.includes("PRIVATE-END"), t.prompt.includes("[[Smith.pdf#page=4|")], [true, true, false, true]);
    eq("of a card whose paper was looked through only the paper's own sentences stay", [t.sent!.find(s => s.path === "资料/Lee.md")!.text.includes("AI 写的话"), t.sent!.find(s => s.path === "资料/Lee.md")!.text.includes("“A sentence of Lee.”")], [false, true]);
    eq("what was looked through is kept: places, nothing in it", t.read!.map(r => [r.path, r.bits]), [["Lee.pdf", 1], ["Smith.pdf", 1], ["Wu.pdf", 0]]);
    const kept = readRound(JSON.parse(JSON.stringify(roundOut({ request: src.asking, answer: "x", taken: false, read: t.read }))))!;
    eq("…also after a restart", kept.read?.map(r => r.bits), [1, 1, 0]);
  }
  { // several papers, AI slow with its words
    const { h } = host({ fail: true }), t = task({ asking: "哪几篇论文讲了杯盖？" });
    await lookInPapers(h, t, run, talks());
    eq("no words from AI: those of the question and of the cards are looked for", [t.sent!.map(s => s.path), t.prompt.includes('No place was found in: "Wu 2022 原文"')], [["Smith.pdf", "Lee.pdf"], true]);
  }
  { // any ;;; question
    const { h, asked } = host(), t = task({ asking: "杯盖为什么有用？", mode: "deep" }), no = host({ reply: '{"things": []}' }), q = task({ asking: "帮我把这段写短", mode: "deep" });
    await lookInPapers(h, t, run, talks());
    eq("what bears on it goes along, and AI may leave it out", [asked.length, t.prompt.includes(LID), t.prompt.includes("may not be about papers"), t.prompt.includes("Go through every paper")], [1, true, true, false]);
    await lookInPapers(no.h, q, run, talks());
    eq("AI says no paper has to do with it: the request goes as it was", [no.asked.length, q.prompt, q.sent, q.read], [1, "P", [], undefined]);
    const s = host({ reply: '{"things": []}' }), several = task({ asking: "哪几篇论文讲了杯盖？", mode: "deep" });
    await lookInPapers(s.h, several, run, talks());
    eq("…but not where papers are asked for: they are searched all the same", [s.asked[0].includes('"things": []'), several.prompt.includes(LID)], [false, true]);
  }
  { // not allowed
    const n = reads.length, { h, asked } = host({ may: false }), t = task(src);
    await lookInPapers(h, t, run, talks());
    eq("AI may not be asked: no paper is read, nothing is asked", [reads.length - n, asked.length, t.prompt], [0, 0, "P"]);
    const quiet = host(), q = task({ asking: "你好" });
    await lookInPapers(quiet.h, q, run, talks());
    eq("a question about something else: as before, no request more", [quiet.asked.length, q.prompt, q.sent], [0, "P", []]);
  }
  setDocTexts(null);
})().catch(e => { console.error(e); process.exit(1); });
