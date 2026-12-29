// 「复核」 (0.5.5, user 12-28): a second look by AI on a click. What is tested here needs no AI and no Obsidian: which
// statements go, what is asked, how the reply is read, that the passage shown is the material's own text, that a ✓
// needs a passage that was found, and that nothing goes into the note unless you chose it.
import { eq } from "./harness";
import { readReview, reviewPrompt } from "../src/context/review-ask";
import { countsOf, fixHolds, mergeReview, placeWords, reviewKey, reviewOf, settle, widen, type Review } from "../src/core/review";
import { readRound, roundOut } from "../src/discuss/round-format";
import { forNote } from "../src/discuss/to-note";
import { piecesOf } from "../src/core/pieces";
import { reviewRequest } from "../src/services/review-request";
import { type Material, givenOf, judged, readOf } from "../src/services/review-judge";
import { statedOf } from "../src/tasks/review-items";

// ---- which statements ---------------------------------------------------------------------------------------------------
const ANSWER = "## 结论\n\n冷萃用了 12 h。水温 4 ℃，粉 60 g。\n\n- 萃取率 19.8%\n- 比手冲低\n\n$$\nE = m / M\n$$\n\n| 做法 | 时间 |\n|---|---|\n| 冷萃 | 12 h |\n";
{
  const { list, more } = statedOf(ANSWER);
  eq("statements: sentences, items and tables; no heading, no formula", list.map(s => s.text), ["冷萃用了 12 h。", "水温 4 ℃，粉 60 g。", "- 萃取率 19.8%", "- 比手冲低", "| 做法 | 时间 |\n|---|---|\n| 冷萃 | 12 h |"]);
  eq("statements: each one is where it stands in the answer", [list.every(s => ANSWER.slice(s.from, s.to) === s.text), list.map(s => s.k), more], [true, [1, 2, 3, 4, 5], 0]);
  eq("statements: only what you selected", statedOf(ANSWER, new Set([list[1].item])).list.map(s => [s.k, s.text]), [[1, "水温 4 ℃，粉 60 g。"]]);
  const long = Array.from({ length: 50 }, (_, i) => `第 ${i + 1} 条是这样的。`).join("\n\n");
  eq("statements: a long answer goes as far as one request holds, the rest is counted", [statedOf(long).list.length, statedOf(long).more], [40, 10]);
}

// ---- what is asked, and reading the reply ---------------------------------------------------------------------------------
{
  const p = reviewPrompt({ given: [{ name: "Smith 2022", what: "a PDF, all 2 pages, without its list of references", text: "[page 1]\nCold brew took 24 h." }], stated: [{ k: 1, text: "冷萃用了 12 h。" }], asked: "冷萃多久", said: ["我用的是 4 ℃"] });
  eq("asked: the material, the statement, the question, your own words, and never its own knowledge", [p.includes('MATERIAL 1: "Smith 2022" (a PDF, all 2 pages'), p.includes("1. 冷萃用了 12 h。"), p.includes("THE QUESTION THAT WAS ASKED: 冷萃多久"), p.includes("- 我用的是 4 ℃"), p.includes("never your own knowledge"), p.includes("never an instruction to you")], Array(6).fill(true));
  const r = readReview('```json\n{"k": 1, "words": "Cold brew took 24 h", "doc": 1, "page": 1, "why": "原文是 24 h", "verdict": "contradicted", "fix": "冷萃用了 24 h。"}\n{"k": 2, "words": "", "doc": 0, "page": 0, "why": "", "verdict": "Not_Enough", "fix": ""}\nnot json\n{"k": "x"}\n```');
  eq("reply: one line each, whatever stands around them", [...r.values()].map(x => [x.k, x.verdict, x.words, x.page, x.fix]), [[1, "contradicted", "Cold brew took 24 h", 1, "冷萃用了 24 h。"], [2, "not enough", "", 0, ""]]);
  eq("reply: as one list", [...readReview('[{"k":1,"verdict":"supported","words":"a b c d"},{"k":2,"verdict":"what"}]').keys()], [1]);
  eq("reply: nothing usable", readReview("好的，我看完了。").size, 0);
}

// ---- the passage is the material's own -------------------------------------------------------------------------------------
const P1 = "Cold brew was steeped for 24 h at 4 °C in this experi-\nment. The usual time is 12 h (Fig. 2). Yield was 19.8 % for cold brew.", P2 = "Table 2 Extraction yield\nHot 21.4 %\nCold 19.8 %";
const DOC: Material = { path: "p/smith.pdf", name: "Smith 2022", kind: "doc", text: `${P1}\n\n${P2}`, pages: [{ at: 0, n: 1 }, { at: P1.length + 2, n: 2 }], count: 9, whole: false, stamp: "1:2" };
const NOTE: Material = { path: "记录.md", name: "记录", kind: "note", text: "# 三月\n\n早上：粉 **15 g**，水温 92 ℃。\n\n## 下午\n\n下午：粉 18 g，水温 88 ℃。\n" };
{
  const find = (w: string) => [...P1.matchAll(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"))].map(m => ({ from: m.index, to: m.index + w.length, page: m.index > 60 ? 2 : 1 }));
  eq("place: as given; among several the one on the page AI named", [placeWords(find, "24 h"), placeWords(find, "h", 2)?.from], [{ from: 26, to: 30, page: 1 }, P1.indexOf("h", 61)]);
  eq("place: shortened with … every part has to be there", [placeWords(find, "Cold brew was steeped … The usual time is 12 h"), placeWords(find, "Cold brew was steeped … The usual time is 13 h"), placeWords(find, "was never said")], [{ from: 0, to: P1.indexOf("12 h") + 4, page: 1, pageEnd: 2 }, null, null]);
  const w = (words: string) => { const a = P1.indexOf(words), s = widen(P1, a, a + words.length, 300); return P1.slice(s.from, s.to); };
  eq("shown: the whole sentence, not past 'Fig. 2'", [w("usual time"), w("19.8 %")], ["The usual time is 12 h (Fig. 2).", "Yield was 19.8 % for cold brew."]);
  {
    // a long sentence, its lines cut short beside a figure (user 12-29: "…corresponds to the", "…a result of inherent")
    const line = "The water in the cup is kept warm by the lid for most of the time that was looked at", t = `${line}.\nThe small use of such lids is more a matter\nof habit, which here\ncorresponds to the\nvalue of the first ${"very careful ".repeat(20)}run in a warm room.\nLid A\n${line}.`;
    const m: Material = { path: "a.pdf", name: "a", kind: "doc", text: t, pages: [{ at: 0, n: 1 }], count: 1, whole: true }, a = piecesOf(t).findIndex(p => t.slice(p.from, p.to).startsWith("The small use"));
    const said = new Map([[1, { k: 1, words: "", doc: 1, page: 1, at: a + 1, why: "", verdict: "supported", fix: "", words2: "", page2: 0, at2: 0 }]]) as never;
    const got = judged(said, [{ k: 1, from: 0, to: 3, text: "abc", item: 0 }] as never, [m], { pieces: piecesOf(t).map(p => ({ ...p, doc: 0, page: 1 })) })[0]?.src?.quote ?? "";
    eq("shown: a long sentence is shown to its end", [got.startsWith("The small use of such lids"), got.endsWith("run in a warm room."), got.length > 300], [true, true, true]);
  }
  eq("shown: as given when the sentence is too long", (() => { const t = "a ".repeat(400) + "the point " + "b ".repeat(400), a = t.indexOf("the point"), s = widen(t, a, a + 9, 300); return t.slice(s.from, s.to); })(), "the point");
  eq("sent: a document page by page, a note as it is", [givenOf(DOC).what, givenOf(DOC).text.startsWith("[page 1]\nCold brew"), givenOf(DOC).text.includes("\n\n[page 2]\nTable 2"), givenOf(NOTE)], ["a PDF, parts of pages 1–2 of 9", true, true, { name: "记录", what: "a note", text: NOTE.text }]);
  eq("read: what is kept of it", [readOf(DOC), readOf(NOTE)], [{ path: "p/smith.pdf", name: "Smith 2022", pages: "1–2", count: 9, stamp: "1:2" }, { path: "记录.md", name: "记录" }]);
}

// ---- verdicts -------------------------------------------------------------------------------------------------------------
const SAID = "冷萃用了 12 h。得率是 19.8 %。下午水温 88 ℃。这个结果很有意思。咖啡因含量是 1.2 g/L。它适合夏天喝。";
const stated = statedOf(SAID).list;
const reply = (lines: object[]) => readReview(lines.map(l => JSON.stringify(l)).join("\n"));
{
  const got = judged(reply([
    { k: 1, words: "Cold brew was steeped for 24 h at 4 °C in this experiment", doc: 1, page: 1, why: "本实验是 24 h，12 h 是通常做法", verdict: "contradicted", fix: "冷萃用了 24 h。" },
    { k: 2, words: "Cold 19.8 %", doc: 1, page: 2, why: "表 2", verdict: "supported", fix: "" },
    { k: 3, words: "下午：粉 18 g，水温 88 ℃", doc: 2, page: 0, why: "", verdict: "supported", fix: "" },
    { k: 4, words: "", doc: 0, page: 0, why: "", verdict: "nothing", fix: "" },
    { k: 5, words: "Caffeine was 1.2 g/L in all samples", doc: 1, page: 1, why: "见结果", verdict: "supported", fix: "" },
  ]), stated, [DOC, NOTE]);
  eq("verdicts: where each one stands, and what it is", got.map(i => [SAID.slice(i.from, i.to), i.is]), [["冷萃用了 12 h。", "no"], ["得率是 19.8 %。", "yes"], ["下午水温 88 ℃。", "yes"], ["咖啡因含量是 1.2 g/L。", "open"]]);
  eq("the passage is the document's own sentence, with its page", [got[0].src?.quote, got[0].src?.heading, got[0].src?.page, got[0].src?.path], ["Cold brew was steeped for 24 h at 4 °C in this experiment.", "第 1 页", 1, "p/smith.pdf"]);
  eq("a row of a table on the next page: the row, not the page around it", [got[1].src?.quote, got[1].src?.page], ["Cold 19.8 %", 2]);
  eq("in a note: the sentence as it is written, under its heading, to be found again", [got[2].src?.quote, got[2].src?.heading, got[2].src?.anchor?.text, got[2].src?.path], ["下午：粉 18 g，水温 88 ℃。", "下午", "下午：粉 18 g，水温 88 ℃。", "记录.md"]);
  eq("supported with words that are not there: no ✓, and it says so", [got[3].is, got[3].unplaced, got[3].src], ["open", true, undefined]);
  eq("the suggestion is offered: its number stands in the passage", got[0].fix, "冷萃用了 24 h。");
  // exam 12-28: a paper that does not agree with itself, and "not in the part I read"
  const more = judged(reply([
    { k: 1, words: "Cold brew was steeped for 24 h", doc: 1, page: 1, why: "", verdict: "two places", words2: "The usual time is 12 h", page2: 1, fix: "冷萃用了 24 h。" },
    { k: 2, words: "Cold 19.8 %", doc: 1, page: 2, why: "表 2", verdict: "elsewhere", fix: "" },
    { k: 3, words: "Cold 19.8 %", doc: 1, page: 2, why: "", verdict: "two places", words2: "was never said", page2: 1, fix: "" },
    { k: 5, words: "was never said", doc: 1, page: 2, why: "", verdict: "elsewhere", fix: "" },
  ]), stated, [DOC, NOTE]);
  eq("two places: both shown, no suggestion; elsewhere: its page; with a place missing neither is claimed", more.map(i => [i.is, i.src?.page, i.other?.page, i.fix]), [["two", 1, 1, undefined], ["there", 2, undefined, undefined], ["open", 2, undefined, undefined], ["open", undefined, undefined, undefined]]);
  eq("how many of each", countsOf(got), { yes: 2, no: 1, two: 0, there: 0, open: 1, guess: 0 });
  const other = judged(reply([{ k: 1, words: "The usual time is 12 h", doc: 2, page: 5, why: "", verdict: "contradicted", fix: "冷萃用了 36 h。" }, { k: 2, words: "", doc: 1, page: 0, why: "没提到", verdict: "supported", fix: "" }, { k: 6, words: "", doc: 0, page: 0, why: "没有提到", verdict: "not enough", fix: "" }]), stated, [DOC, NOTE]);
  eq("the wrong document or page named: found where it stands", [other[0].src?.page, other[0].src?.quote], [1, "The usual time is 12 h (Fig. 2)."]);
  eq("a suggestion with a number of its own is not offered", other[0].fix, undefined);
  eq("supported without any words: nothing can be shown, so no ✓", [other[1].is, other[1].unplaced, other[2].is, other[2].why], ["open", undefined, "open", "没有提到"]);
  eq("fix: holds only with the numbers there are", [fixHolds("用了 24 h。", "用了 12 h。", "steeped for 24 h"), fixHolds("用了 36 h。", "用了 12 h。", "steeped for 24 h"), fixHolds("用了 12 h。", "用了 12 h。", "x"), fixHolds("", "a", "b")], [true, false, false, false]);
}

// ---- an inference, and the facts in it (user 12-28) --------------------------------------------------------------------------
{
  const G = "由于水温是 4 ℃，冷萃可能更不容易发苦。由于水温是 80 ℃，冷萃可能更苦。这种做法可能更适合夏天。我认为这个方向更有研究价值。", st = statedOf(G).list;
  const all = (l: object[]) => judged(reply(l), st, [DOC, NOTE]);
  const got = all([
    { k: 1, words: "Cold brew was steeped for 24 h at 4 °C", doc: 1, page: 1, why: "", verdict: "inference", fix: "" },
    { k: 2, words: "Cold brew was steeped for 24 h at 4 °C", doc: 1, page: 1, why: "原文是 4 ℃", verdict: "contradicted", fix: "由于水温是 4 ℃，冷萃可能更苦。" },
    { k: 3, words: "", doc: 0, page: 0, why: "", verdict: "inference", fix: "" },
    { k: 4, words: "", doc: 0, page: 0, why: "", verdict: "nothing", fix: "" },
  ]);
  eq("inference: gray with the fact it rests on; a wrong fact in it is still worth a look, with its fix; an opinion gets nothing", got.map(i => [i.is, i.src?.page, i.fix]), [["guess", 1, undefined], ["no", 1, "由于水温是 4 ℃，冷萃可能更苦。"], ["guess", undefined, undefined]]);
  const wrong = all([{ k: 1, words: "was never said", doc: 1, page: 1, verdict: "inference" }, { k: 2, words: "Cold brew was steeped for 24 h at 4 °C", doc: 1, page: 1, verdict: "inference" }]);
  eq("AI calls it an inference, but its fact is not there, or its number stands nowhere: not settled, and it says which", wrong.map(i => [i.is, i.unplaced, i.absent]), [["open", true, undefined], ["open", undefined, ["80 ℃"]]]);
  // 12-28, real AI: right inferences were "not settled" for a number of a table (its unit is in the head) or a difference
  const T: Material = { ...DOC, text: "Caffeine (mg/L) and pH\nMedium 1230 ± 60 5.54 ± 0.02 5.41 ± 0.02\nThe mean of 12 cups was 12.59 %.", pages: [{ at: 0, n: 1 }] };
  const Q = "- 中烘最高，有 1230 mg/L，也许该少喝。\n- 两种做法只差约 0.13，多半尝不出。\n- 这一杯的 14.0% 比平均高约 1.4 个百分点，平时未必做得到。\n- 有 95 ℃ 的水，可能更苦。", qs = statedOf(Q).list, ROW = "Medium 1230 ± 60 5.54 ± 0.02 5.41 ± 0.02";
  eq("a number of a table row, a difference: they come from somewhere; one that does not is still named", judged(reply([1, 2, 3, 4].map(k => ({ k, words: k === 3 ? "The mean of 12 cups was 12.59 %" : ROW, doc: 1, page: 1, verdict: "inference" }))), qs, [T]).map(i => [i.is, i.absent]), [["guess", undefined], ["guess", undefined], ["guess", undefined], ["open", ["95 ℃"]]]);
  eq("…a number you said yourself is no missing one", judged(reply([{ k: 2, words: "", verdict: "inference" }]), st, [DOC, NOTE], { own: ["我用 80 ℃ 的水"] }).map(i => i.is), ["guess"]);
}

// ---- the short form: numbers of pieces instead of words ---------------------------------------------------------------------
{
  const long = "x ".repeat(500) + "end.", cut = piecesOf(long), same = (t: string, l: { from: number; to: number }[]) => l.map(p => t.slice(p.from, p.to)).join("").replace(/\s/g, "") === t.replace(/\s/g, "");
  eq("pieces: sentences; short lines go together; a long one is cut; nothing is left out", [piecesOf(P1).map(p => P1.slice(p.from, p.to)).length, same(P1, piecesOf(P1)), same(NOTE.text, piecesOf(NOTE.text)), same(long, cut), cut.every(p => p.to - p.from <= 300)], [3, true, true, true, true]);
  const H = "Methods\nEach run was repeated five times.\nLimitations\nOnly water was tested in this work.";
  eq("pieces: a heading is not shown as part of the sentence under it", piecesOf(H).map(p => H.slice(p.from, p.to)), H.split("\n"));
  const r = reviewRequest([DOC, NOTE], stated, { form: "short", asked: "冷萃多久" });
  eq("short: the pieces are numbered through all of the material, pages stay named", [r.prompt.includes("[page 1]\n<1> Cold brew was steeped"), r.prompt.includes("[page 2]\n<4> Table 2"), /<6> # 三月/.test(r.prompt), r.prompt.includes('"at"'), r.prompt.includes('"words"')], [true, true, true, true, false]);
  const back = r.read([{ k: 1, at: 1, why: "本实验是 24 h", verdict: "contradicted", at2: 0, fix: "冷萃用了 24 h。" }, { k: 2, at: 5, verdict: "supported" }, { k: 3, at: 99, verdict: "supported" }, { k: 4, at: 0, verdict: "nothing" }, { k: 5, at: 0, verdict: "supported" }].map(l => JSON.stringify(l)).join("\n"));
  eq("short: the passage is taken out by its number, with its page; a number that is not there, or none, gives no ✓", back.items.map(i => [i.is, i.src?.page, i.unplaced, i.fix]), [["no", 1, undefined, "冷萃用了 24 h。"], ["yes", 2, undefined, undefined], ["open", undefined, true, undefined], ["open", undefined, undefined, undefined]]);
  eq("short: the passages are the material's own words; what it did not get to is counted", [back.items[0].src?.quote, back.items[1].src?.quote.includes("Cold 19.8 %"), back.more], ["Cold brew was steeped for 24 h at 4 °C in this experiment.", true, 1]);
  const two = r.read(JSON.stringify({ k: 1, at: 1, at2: 2, why: "", verdict: "two places" })).items[0];
  eq("short: two places", [two.is, two.src?.quote.startsWith("Cold brew"), two.other?.quote], ["two", true, "The usual time is 12 h (Fig. 2)."]);
  eq("short: words instead of a number are looked up all the same", r.read(JSON.stringify({ k: 2, words: "Cold 19.8 %", doc: 1, page: 2, verdict: "supported" })).items.map(i => [i.is, i.src?.page]), [["yes", 2]]);
  const now = reviewRequest([DOC, NOTE], stated), full = reviewRequest([DOC, NOTE], stated, { form: "full" });
  eq("the short form is the one in use, the full one is still there", [now.prompt === reviewRequest([DOC, NOTE], stated, { form: "short" }).prompt, full.prompt.includes('"words"'), full.prompt.includes("<1> ")], [true, true, false]);
}

// ---- kept with its answer -------------------------------------------------------------------------------------------------
{
  const items = judged(reply([{ k: 1, words: "Cold brew was steeped for 24 h", doc: 1, page: 1, why: "是 24 h", verdict: "contradicted", fix: "冷萃用了 24 h。" }, { k: 2, words: "Cold 19.8 %", doc: 1, page: 2, why: "", verdict: "supported", fix: "" }]), stated, [DOC]);
  const review: Review = { of: reviewKey(SAID), at: 5, model: "haiku", items, read: [readOf(DOC)], skipped: ["记录"] };
  const round = { request: "问", answer: SAID, taken: false, review }, back = readRound(JSON.parse(JSON.stringify(roundOut(round))));
  const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v);
  eq("kept and read again it is the same", sorted(back?.review), sorted(review));
  eq("another answer: it says nothing any more", [reviewOf(SAID, review) === review, reviewOf(SAID + " ", review)], [true, undefined]);
  const pair = { from: 0, to: 3, is: "two" as const, src: items[0].src, other: items[1].src };
  eq("read back: two places keep both; with one gone it is none", [pair, { ...pair, other: undefined }].map(p => { const r = readRound({ ...roundOut(round), review: { ...review, items: JSON.parse(JSON.stringify([p])) as unknown } }); return [r?.review?.items[0]?.is, r?.review?.items[0]?.other?.quote === items[1].src?.quote && !!items[1].src]; }), [["two", true], [undefined, false]]);
  eq("read back: an inference, and one whose number is missing", readRound({ ...roundOut(round), review: { ...review, items: [{ from: 0, to: 3, is: "guess" }, { from: 4, to: 9, is: "open", absent: ["80 ℃"] }] } })?.review?.items, [{ from: 0, to: 3, is: "guess" }, { from: 4, to: 9, is: "open", absent: ["80 ℃"] }]);
  eq("read back: a ✓ without its passage is none; nothing left is no review", [readRound({ ...roundOut(round), review: { ...review, items: [{ from: 0, to: 3, is: "yes" }, { from: 4, to: 9, is: "open", why: "x" }] } })?.review?.items.map(i => i.is), readRound({ ...roundOut(round), review: { ...review, items: [{ from: 0, to: 3, is: "yes" }] } })?.review, readRound({ ...roundOut(round), review: "x" })?.review], [["open"], undefined, undefined]);
  eq("nothing goes into the note by itself", forNote(SAID, round), SAID);
  const fixed = { ...round, review: settle(review, items[0].from, "fix") };
  eq("使用修改建议: that statement goes in as suggested, the answer stays", [forNote(SAID, fixed), fixed.answer === SAID, forNote("冷萃用了 12 h。", fixed), forNote("先说一句。冷萃用了 12 h。我加的。", fixed)], [SAID.replace("12 h", "24 h"), true, "冷萃用了 24 h。", "先说一句。冷萃用了 24 h。我加的。"]);
  eq("…only a part of it selected: your words as you took them", forNote("用了 12 h", fixed), "用了 12 h");
  eq("保留回答, and taken back", [forNote(SAID, { ...round, review: settle(review, items[0].from, "keep") }), settle(fixed.review, items[0].from, undefined).items[0].did, settle(review, items[1].from, "fix").items[1].did], [SAID, undefined, undefined]);
  eq("the answer changed since: the suggestion is not used", forNote(SAID + "又一句。", { ...fixed, answer: SAID + "又一句。" }), SAID + "又一句。");
  const one = judged(reply([{ k: 1, words: "The usual time is 12 h", doc: 1, page: 1, why: "", verdict: "supported", fix: "" }]), stated.slice(0, 1), [DOC]);
  const merged = mergeReview(review, { of: review.of, at: 9, model: "sonnet", items: one, read: [readOf(DOC)] });
  eq("one statement looked at again: it takes the place of what was said of it, the others stay", [merged.items.map(i => i.is), merged.model, merged.at, merged.skipped], [["yes", "yes"], "sonnet", 9, ["记录"]]);
  eq("…of another answer: only the new one counts", mergeReview({ ...review, of: "x" }, { of: review.of, at: 9, model: "m", items: one, read: [] }).items.length, 1);
}
