// Found by the retest of 12-26: the note says 92 ℃ of the morning and 88 ℃ of the afternoon; AI wrote "下午水温 92 ℃"
// and quoted the afternoon. The plugin found 92 ℃ in the other sentence by itself and put a ✓ there. A number has to be
// in the sentence AI quoted for it; where it stands instead is said, on screen and before it goes into the note.
// And sums that are right in another form ("27 × 18 g = 486 g", "15:240 = 1:16") are no longer taken for made up.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { readTags } from "../src/context/cite";
import type { Sent } from "../src/context/sent";
import { otherWords } from "../src/editor/source-rows";
import { bareParts } from "../src/discuss/talks";
import { fixesOf, notMatching } from "../src/editor/number-says";
import { checkAnswer, piecesWithTags } from "../src/services/answer-check";

const AM = "早上：粉 15 g，水 240 g，水温 92 ℃，用时 2 分 30 秒。", PM = "下午：粉 18 g，水 270 g，水温 88 ℃，用时 185 秒。", NOTE = `${AM}\n${PM}\n一袋豆子 500 g，每次用 18 g。`;
const sent: Sent[] = [{ kind: "note", here: true, path: "a.md", name: "a", text: NOTE }];
const q = (s: string) => `<src n="1">${s}</src>`;
const look = (raw: string, over: Partial<Parameters<typeof checkAnswer>[1]> = {}) => {
  const { text, tags } = readTags(raw), r = checkAnswer(piecesWithTags(text, tags), { sent, said: "整理一下", ...over }), cut = (is: string) => r.marks.filter(m => m.is === is).map(m => text.slice(m.from, m.to));
  return { r, bad: cut("number"), other: r.marks.filter(m => m.is === "other").map(m => [text.slice(m.from, m.to), ...(m.ids ?? []).map(i => r.cited[i - 1].quote)]), found: r.cited.filter(c => c.found).map(c => c.quote), sums: r.marks.flatMap(m => m.sums ?? []), wrong: r.wrong.map(w => w.what), why: r.wrong.map(w => w.why) };
};
const other = (raw: string, over = {}) => look(raw, over).other;

// ---- the number is in what AI quoted, or it is said ---------------------------------------------------------------
{
  const x = look(`下午水温 92 ℃。${q(PM)}`);
  eq("the morning's number, with the afternoon's sentence quoted: said, with the place it stands in", [x.other, x.found, x.bad, x.wrong], [[["92 ℃", AM]], [AM], [], ["other"]]);
  eq("the right one: nothing to say", [other(`下午水温 88 ℃。${q(PM)}`), look(`下午水温 88 ℃。${q(PM)}`).found], [[], []]);
  eq("a list with the two changed over: both", other(`- 早上 88 ℃${q(AM)}\n- 下午 92 ℃${q(PM)}`).map(o => o[0]), ["88 ℃", "92 ℃"]);
  eq("both sentences quoted for one part: either is fine", other(`早上 92 ℃，下午 88 ℃。${q(AM)}${q(PM)}`), []);
  eq("in another unit: from the quoted sentence, or said too", [other(`下午用时 3 分 05 秒。${q(PM)}`), other(`下午用时 150 秒。${q(PM)}`).map(o => o[0])], [[], ["150 秒"]]);
  eq("a number that is nowhere stays that", [look(`下午水温 85 ℃。${q(PM)}`).bad, other(`下午水温 85 ℃。${q(PM)}`)], [["85 ℃"], []]);
  eq("a short quotation that stands there once and has the number is what AI meant", [look(`粉是 15 g。${q("粉 15 g")}`).wrong, look(`粉是 15 g。${q("粉 15 g")}`).found], [[], []]);
}
// ---- your own numbers ---------------------------------------------------------------------------------------------
{
  const said = { said: "我用 20 g 粉，下午是 92 ℃ 吗", typed: "我用 20 g 粉，下午是 92 ℃ 吗" };
  eq("in place of what the quoted sentence says: said", other(`下午水温 92 ℃。${q(PM)}`, said).map(o => o[0]), ["92 ℃"]);
  eq("next to it, or of a kind that sentence says nothing of: fine", [other(`不是 92 ℃，笔记里是 88 ℃。${q(PM)}`, said), other(`你用 20 g，那次水温 90 ℃。${q("那次水温是 90 ℃。")}`, { ...said, sent: [{ ...sent[0], text: "那次水温是 90 ℃。" }] })], [[], []]);
}
// ---- AI quoted nothing --------------------------------------------------------------------------------------------
{
  const x = look("下午水温 92 ℃。");
  eq("no quotation at all: the place the number stands at is shown", [x.found, x.other], [[AM], []]);
  eq("quoted for another part of the answer: that one is AI's", look(`早上水温 92 ℃。${q(AM)}所以 92 ℃ 更高。`).found, []);
}
// ---- sums said another way ----------------------------------------------------------------------------------------
{
  const say = "一袋 500 g，每次 18 g，能冲 27 次，剩 14 g。" + q("一袋豆子 500 g，每次用 18 g。");
  const forms = ["<calc>27 × 18 g = 486 g</calc><calc>500 g - 486 g = 14 g</calc>", "<calc>500 g - 486 g = 14 g</calc><calc>27 × 18 g = 486 g</calc>", "<calc>500 g / 18 g = 27.8</calc><calc>500 g - 27 × 18 g = 14 g</calc>", "<calc>500 / 18 = 27</calc><calc>500 - 27 * 18 = 14</calc>", "<calc>500 g ÷ 18 g = 27 次</calc><calc>500 g − 27 次 × 18 g/次 = 14 g</calc>", "<calc>27次×18g=486g</calc><calc>500g-486g=14g</calc>"];
  eq("27 times and 14 g left over, whichever way AI shows it", forms.map(f => { const x = look(say + f); return [...x.bad, ...x.wrong]; }), forms.map(() => []));
  eq("…what 27 is comes from is shown too", [look(say + forms[0]).sums, look(say + forms[3]).sums[0]], [["500 g ÷ 18 g ≈ 27.8", "27 × 18 g = 486 g", "500 g − 486 g = 14 g"], "500 g ÷ 18 g ≈ 27.8 → 27"]);
  const wrong = (s: string, calc: string) => look(s + q("一袋豆子 500 g，每次用 18 g。") + calc).bad;
  eq("a wrong count, a wrong rest, and more times than it goes are still marked", [wrong("能冲 26 次，剩 32 g。", "<calc>26 × 18 g = 468 g</calc><calc>500 g - 468 g = 32 g</calc>"), wrong("剩 16 g。", "<calc>27 × 18 g = 486 g</calc><calc>500 g - 486 g = 16 g</calc>"), wrong("能冲 28 次。", "<calc>500 g / 18 g = 27.8</calc>"), wrong("能冲 30 次。", "<calc>500 g / 18 g = 30</calc>")], [["26 次", "32 g"], ["16 g"], ["28 次"], ["30 次"]]);
  {
    const kg = { sent: [{ ...sent[0], text: `一袋 0.5 kg，磨豆机调到 8 格。\n${PM}` }] }, src = q("一袋 0.5 kg，磨豆机调到 8 格。") + q(PM), all = (s: string) => { const x = look(s + src, kg); return [x.bad, x.wrong, x.sums]; };
    const end = ["500 g ÷ 18 g ≈ 27.8", "27 × 18 g = 486 g", "500 g − 486 g = 14 g"];
    eq("the text says 0.5 kg, the sum takes it as 500 g: right, and shown", [look(`能冲 27 次，剩 14 g。${src}<calc>27 × 18 g = 486 g</calc><calc>500 g - 486 g = 14 g</calc>`, kg)].map(x => [x.bad, x.wrong, x.sums]), [[[], [], ["0.5 kg = 500 g", ...end]]]);
    eq("…also with a step that only changes the unit", [look(`一袋 0.5 kg 是 500 g，能冲 27 次，剩 14 g。${src}<calc>0.5 kg = 500 g</calc><calc>27 × 18 g = 486 g</calc><calc>500 g - 486 g = 14 g</calc>`, kg)].map(x => [x.bad, x.wrong, x.sums[0]]), [[[], [], "0.5 kg = 500 g"]]);
    eq("a wrong change of unit, one of a number from nowhere, a wrong rest: still marked", ["是 50 g。<calc>0.5 kg = 50 g</calc>", "是 600 g。<calc>0.6 kg = 600 g</calc>", "剩 16 g。<calc>27 × 18 g = 486 g</calc><calc>500 g - 486 g = 16 g</calc>"].map(s => all(s)[0]), [["50 g"], ["600 g"], ["16 g"]]);
  }
  const ratio = (s: string) => { const x = look(s); return [...x.bad, ...x.wrong]; };
  eq("a ratio written as one, or as a division that ends in one", ["粉水比 1:16。<calc>15:240 = 1:16</calc>", "粉水比 1:16。<calc>15 g : 240 g = 1:16</calc>", "粉水比 1:15。<calc>18 g / 270 g = 1 : 15</calc>", "水粉比 16:1。<calc>240：15 = 16：1</calc>"].map(ratio), [[], [], [], []]);
  eq("a wrong ratio is still marked, and one of numbers from nowhere", [ratio("粉水比 1:15。<calc>15:240 = 1:15</calc>"), ratio("粉水比 1:17。<calc>10 g : 170 g = 1:17</calc>")], [["1:15", "sum", "number"], ["1:17", "sum", "number"]]);
}

// ---- on the way into the note -------------------------------------------------------------------------------------
await (async () => {
  const start = async (said = "下午水温 92 ℃。") => {
    const k = setup();
    await k.tasks.loadHistory();
    const e = k.editor(NOTE + "\n\n", undefined, "记录.md");
    Object.assign(k.tasks.host, { askStale: () => {}, openText: () => e.doc, noteStamp: () => e.v.state.doc });
    k.tasks.sendAt(e.view, e.doc.length, "下午水温多少", false);
    const wait = async () => { for (let i = 0; i < 8; i++) await tick(); };
    await wait(); k.sent[0].ok(`${said}${q(PM)}`); await wait();
    await wait();
    const round = () => k.tasks.talks.list()[0].rounds[0];
    return { k, e, wait, round };
  };
  const b = await start(), r = b.round();
  eq("AI is not asked again: the answer stands as it came", [b.k.sent.length, r.answer], [1, "下午水温 92 ℃。"]);
  eq("it stays: said in words, with the place it is from", [notMatching(r).length, otherWords(r)], [0, [`AI 引的那句里没有 92 ℃，它来自另一处：「${AM}」`]]);
  eq("kept so: that place is not compared, and the number is no basis later", [r.sources?.map(s => s.check), bareParts(r).map(([x, y]) => r.answer.slice(x, y))], [["same", "found"], ["92 ℃"]]);
  const was = b.e.doc;
  b.e.moveTo(b.e.marks[0]?.to ?? b.e.doc.length); b.e.tab(); await b.wait();
  eq("Tab: it goes in with 〔待查〕 after that number, nobody is asked anything", b.e.doc.includes("下午水温 92 ℃〔待查〕。"), true);
  b.e.undo(); await b.wait();
  eq("Ctrl+Z: the note as it was", b.e.doc, was);

  // 「用 18 g」
  const c = await start("下午用粉 18 kg。"), press = () => { const x = c.round(); c.k.tasks.sources.use?.(x.marks!, fixesOf(x)[0].these); };
  c.e.moveTo(c.e.marks[0]?.to ?? c.e.doc.length);
  press(); await c.wait();
  eq("用 18 g: the gray text has it at once, the answer is kept as AI wrote it", [c.e.ghost?.insert, c.round().answer, notMatching(c.round())], ["下午用粉 18 g。", "下午用粉 18 kg。", []]);
  c.k.tasks.sources.use?.(c.round().marks!, c.round().marks!.filter(m => m.use).map(mark => ({ mark })));
  eq("taken back", [c.e.ghost?.insert, fixesOf(c.round()).length], ["下午用粉 18 kg〔待查〕。", 1]);
  press(); c.e.tab(); await c.wait();
  eq("Tab: so it stands in the note, and its discussion on it", [c.e.doc.includes("下午用粉 18 g。"), c.e.anchors.map(x => c.e.doc.slice(x.from, x.to))], [true, ["下午用粉 18 g。"]]);
  c.k.tasks.sources.use?.(c.round().marks!, c.round().marks!.filter(m => m.use).map(mark => ({ mark }))); await c.wait();
  eq("changed your mind after that: the note is not touched, and is still known as what went in", [c.e.doc.includes("下午用粉 18 g。"), c.round().put], [true, "下午用粉 18 g。"]);
})();
