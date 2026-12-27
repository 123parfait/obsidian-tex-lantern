// Round 3 on the user's computer (12-27): asked for milligrams, AI said "文中未给出毫克数" of a note with 15 g. It had
// most likely worked them out, the check did not know the 1000 of its sum, and asked it to leave the number out. A
// change of unit is no number from nowhere, however AI writes the way there; a wrong one still is. A number that was
// right is never lost by asking again. A number of the note keeps the note as its source, also when it was said before.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { citeRules, fixPrompt, readTags } from "../src/context/cite";
import type { Sent } from "../src/context/sent";
import { turnsIn } from "../src/core/turn-sum";
import { numbersIn } from "../src/core/numbers";
import { numberChanges } from "../src/core/number-changes";
import { unitsNamed } from "../src/core/named-units";
import { rewritePrompt } from "../src/context/prompts";
import { forNote, ownNumbers } from "../src/discuss/to-note";
import { rewriteOf } from "../src/editor/review-hunks";
import { rewriteSays } from "../src/editor/review-bar";
import { checkAnswer, piecesWithTags } from "../src/services/answer-check";

const AM = "早上：粉 15 g，水 240 g，用时 2 分 30 秒，出 210 g。", PM = "下午：粉 18 g，水 270 g，用时 3 分 05 秒，出 232 g。", NOTE = `${AM}\n${PM}`;
const sent: Sent[] = [{ kind: "note", here: true, path: "a.md", name: "a", text: NOTE }], q = (s: string) => `<src n="1">${s}</src>`;
const look = (raw: string, said = "换一下单位") => {
  const { text, tags } = readTags(raw), r = checkAnswer(piecesWithTags(text, tags), { sent, said });
  return { wrong: r.wrong.map(w => w.what), sums: r.marks.flatMap(m => m.sums ?? []), rests: r.marks.map(m => [m.is, text.slice(m.from, m.to).slice(0, 2), ...(m.ids ?? []).map(i => r.cited[i - 1].quote.slice(0, 2))]) };
};
const sum = (words: string, calc: string) => { const r = look(`${words}<calc>${calc}</calc>`); return r.wrong.length ? r.wrong : r.sums; };

// ---- the way there, in every form AI may write it ------------------------------------------------------------------
{
  const secs = (calc: string) => sum("下午用时 185 秒。", calc), mg = (calc: string) => sum("早上的粉是 15000 mg。", calc);
  for (const s of ["3*60+5 = 185 秒", "3 分 * 60 + 5 秒 = 185 秒", "3 分 * 60 秒/分 + 05 秒 = 185 秒", "3 min × 60 s/min + 5 s = 185 s", "3 分 05 秒 = 185 秒", "3*60+5 = 185", "(3*60)+5 = 185 秒"]) eq(`minutes and seconds in seconds: ${s}`, secs(s).filter(x => /number|sum/.test(x)), []);
  for (const s of ["15*1000 = 15000 mg", "15 g * 1000 = 15000 mg", "15 g * 1000 mg/g = 15000 mg", "15 * 1000 = 15000", "15 g = 15000 mg"]) eq(`grams in milligrams: ${s}`, mg(s), ["15 g = 15000 mg"]);
  eq("the other way, out of a difference, and in the middle of a sum", [sum("早上用时 2.5 分钟。", "150/60 = 2.5 分钟"), sum("多 3000 mg。", "(18-15)*1000 = 3000 mg"), sum("一共 0.033 kg。", "(15+18)/1000 = 0.033 kg"), sum("一共 33000 mg。", "15*1000 + 18*1000 = 33000 mg"), sum("多用 35 秒。", "(3*60+5) - (2*60+30) = 35 秒")],
    [["2 分 30 秒 = 2.5 分钟"], ["(18 g − 15 g) = 3000 mg"], ["(15 g + 18 g) = 0.033 kg"], ["15 g + 18 g = 33000 mg"], ["(3 分 05 秒) − (2 分 30 秒) = 35 秒"]]);
}

// ---- a wrong one is still said ---------------------------------------------------------------------------------------
{
  eq("a wrong factor, a wrong result", [sum("早上是 1500 mg。", "15*100 = 1500 mg"), sum("早上是 1500 mg。", "15 g = 1500 mg"), sum("下午 186 秒。", "3*60+5 = 186 秒"), sum("多 300 mg。", "(18-15)*100 = 300 mg"), sum("多用 25 秒。", "(3*60+5) - (2*60+30) = 25 秒")], Array(5).fill(["sum", "number"]));
  eq("a factor on a number from nowhere, one that no unit has", [sum("是 16000 mg。", "16*1000 = 16000 mg"), sum("是 240 g。", "15*16 = 240 g")], [["sum", "number"], ["sum"]]);
  eq("brackets left out where they are needed: not read as if they stood there", sum("多用 35 秒。", "3*60+5 - 2*60+30 = 35 秒"), ["sum", "number"]);
  eq("nothing to change in an ordinary sum", turnsIn("(15+18)/2 = 16.5 g", numbersIn(NOTE, { words: true }), []), []);
  const t = performance.now();
  turnsIn(Array.from({ length: 400 }, (_, i) => i + 1).join("*") + " = 5 g", numbersIn(NOTE, { words: true }), []); turnsIn("3*60+".repeat(14) + "5 = 185 秒", Array.from({ length: 3000 }, (_, i) => numbersIn(`3 分 ${i % 60} 秒，${i} g`)).flat(), []);
  eq("a very long one takes no time", performance.now() - t < 500, true);
}

// ---- what AI is told ---------------------------------------------------------------------------------------------------
{
  const rules = citeRules(sent, { quick: false }), fix = fixPrompt([{ item: "x", why: ["y"] }], sent, "");
  eq("another unit is not missing from the note, in both", [rules, fix].map(s => s.includes("in another unit is not missing from them") && s.includes("<calc>2 km = 2000 m</calc>")), [true, true]);
  eq("asked again, what is right stays", fix.includes("every number that is right stays"), true);
  eq("a table is not said over again to carry its tags", rules.includes("never add a sentence only to carry tags"), true);
}

// ---- asked again: a right number is never lost ----------------------------------------------------------------------------
await (async () => {
  const run = async (first: string, fix: string) => {
    const k = setup(), e = k.editor(NOTE + "\n", NOTE.length + 1, "a.md");
    k.tasks.sendAt(e.view, e.doc.length, "粉多少毫克", false);
    const wait = async () => { for (let i = 0; i < 8; i++) await tick(); };
    await wait(); k.sent[0].ok(first); await wait(); k.sent[1]?.ok(`<fix k="1">${fix}</fix>`); await wait();
    return [k.sent.length, k.tasks.talks.list()[0].rounds[0].answer];
  };
  eq("a change of unit: not asked again at all", await run("粉 15 g，即 15000 mg。<calc>15*1000 = 15000 mg</calc>", "粉 15 g，文中未给出毫克数。"), [1, "粉 15 g，即 15000 mg。"]);
  eq("a sum that does not hold: the new sentence lost the right number, so it is not taken", await run("水 240 g，即 240000 mg。<calc>15*16000 = 240000 mg</calc>", "水 240 g，文中未给出毫克数。"), [2, "水 240 g，即 240000 mg。"]);
  eq("a wrong number may go, or be put right", [await run("粉 15 g，即 1500 mg。", "粉 15 g，即 15000 mg。<calc>15 g = 15000 mg</calc>"), await run("粉 15 g，即 1500 mg。", "粉是 15 g。")], [[2, "粉 15 g，即 15000 mg。"], [2, "粉是 15 g。"]]);
})();

// ---- said before in this discussion: the note is still where it comes from ------------------------------------------------
{
  const said = "早上粉 15 g\n下午用时 3 分 05 秒，粉 18 g";
  eq("the source is found, said before or not", [look("下午用时 3 分 05 秒。\n\n早上的粉是 15 g。", said).rests, look("下午用时 3 分 05 秒。\n\n早上的粉是 15 g。").rests], Array(2).fill([["source", "下午", "下午"], ["source", "早上", "早上"]]));
  const line = "早上：粉 15 g，用时 2 分 30 秒。", { text, tags } = readTags(line), anew = (rewriting?: string) => checkAnswer(piecesWithTags(text, tags), { sent, said: AM, ...(rewriting ? { rewriting } : {}) }).cited.length;
  eq("the text being rewritten is no source of its own rewrite", [anew(AM), anew()], [0, 1]);
  eq("one only you said has none", look("你说的是 20 g。", "我用了 20 g").rests, []);
}

// ---- two sentences named at the end of one: each part rests on its own ----------------------------------------------------
{
  const both = [["source", "早上", "早上"], ["source", "下午", "下午"]];
  eq("both at the end; the first named twice", [look(`早上粉 15 g、水 240 g；下午粉 18 g、水 270 g。${q(AM)}${q(PM)}`).rests, look(`早上粉 15 g、水 240 g；${q(AM)}下午粉 18 g、水 270 g。${q(AM)}${q(PM)}`).rests], [both, both]);
  eq("one part that has numbers of both keeps both", look(`两次的粉是 15 g 和 18 g。${q(AM)}${q(PM)}`).rests, [["source", "两次", "早上", "下午"]]);
  eq("nothing before it has them: it stays where AI put it", look(`下午粉 18 g，比早上苦。${q(AM)}${q(PM)}`).rests, [["source", "下午", "早上", "下午"]]);
}

// The unit was changed, the number not with it (user test 12-27, "将g改成mg": 18 g → 18 mg). You named the unit: you may
// mean just that, so it goes in as it is and is only told. AI did it by itself: pointed out, and still yours to take.
{
  const old = "粉 18 g，水 270 g，水温 88 ℃，用时 3 分 05 秒。", raw = "粉 18 mg，水 270 mg，水温 88 ℃，用时 3 分 05 秒。", right = "粉 18000 mg，水 270000 mg，水温 88 ℃，用时 3 分 05 秒。";
  const redone = (answer: string, asked: string) => { const { text, tags } = readTags(answer); return { answer: text, marks: checkAnswer(piecesWithTags(text, tags), { sent, said: `${asked}\n${old}`, rewriting: old, typed: asked }).marks }; };
  // it goes in as AI wrote it; what is said in orange, what quietly; how many changes are orange; does the numbers window ask
  const look = (answer: string, asked: string) => { const r = redone(answer, asked), w = rewriteOf(old, answer, asked, ownNumbers(r, "new").map(x => x.text)), says = rewriteSays(w, []); return [forNote(answer, r) === answer, says.warn, says.plain, w.hunks.filter(h => h.odd).length, numberChanges(old, answer, asked) !== null]; };
  eq("mg asked for, only the sign changed: it goes in, and is only told", look(raw, "将g改成mg"), [true, "", "只换了单位，数值没换算", 0, false]);
  eq("…and converted: nothing to say", look(right, "将g改成mg"), [true, "", "", 0, false]);
  eq("…asked for in words", look(raw, "单位换成毫克"), [true, "", "只换了单位，数值没换算", 0, false]);
  eq("nobody asked for mg: orange", look(raw, "改得更简短"), [true, "18 g 变成了 18 mg；270 g 变成了 270 mg，你没让它改", "", 2, true]);
  eq("a number of AI's own: orange, never written as 数字待查 over yours", look(old.replace("270 g", "999 g"), "改得更简短"), [true, "270 g 变成了 999 g，你没让它改", "", 1, true]);
  eq("another number changed beside what you asked for: only that one is orange", look(raw.replace("88", "98"), "将g改成mg"), [true, "88 ℃ 变成了 98 ℃，你没让它改", "只换了单位，数值没换算", 1, true]);
  eq("a number you asked for", look(old.replace("88", "85"), "把 88 改成 85"), [true, "", "", 0, false]);
  eq("a number is shown whole, with its unit", rewriteOf(old, raw, "将g改成mg").hunks.map(h => [h.old, h.insert]), [["18 g", "18 mg"], ["270 g", "270 mg"]]);
  eq("put back: that one is not spoken of any more", rewriteSays(rewriteOf(old, raw.replace("88", "98"), "将g改成mg"), [2]).warn, "");
  eq("a number that was added and stands in what AI read: fine; one that stands nowhere: orange", [["5 g"], []].map(l => rewriteSays(rewriteOf("味道很好。", "味道很好，加了 5 g 糖。", "写全一点", l), []).warn), ["多了 5 g，你没让它改", ""]);
  eq("the units a request names", ["将g改成mg", "用毫克表示", "改成 m/s 吧", "分析一下", "写得更简短", "把每天去掉", "单位换成千克"].map(x => [...unitsNamed(x)].join()), ["g,mg", "mg", "m/s", "", "", "", "kg"]);
  eq("what AI is told: an amount stays the same amount", rewritePrompt({ request: "将g改成mg", text: old, deep: false, math: false }, "text", []).includes("convert the number too"), true);
}
