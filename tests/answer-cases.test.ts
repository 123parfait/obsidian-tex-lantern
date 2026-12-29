// The user's cases for 0.5.5 (12-27): what is wrong with an answer, and what is said of it. Each with the words on
// screen, so that "it does not match" is only ever said with the sentence, row or sum that shows it.
import { eq } from "./harness";
import { readTags } from "../src/context/cite";
import { readRound, roundOut } from "../src/discuss/round-format";
import { forNote } from "../src/discuss/to-note";
import { notMatching, onlySaid, softOf } from "../src/editor/number-says";
import { answerWords } from "../src/editor/source-rows";
import { checkAnswer, piecesWithTags } from "../src/services/answer-check";
import { numberBefore, tagRange } from "../src/editor/unchecked-mark";
import { withoutUnchecked } from "../src/core/unchecked";
import { EditorState } from "@codemirror/state";

const q = (s: string) => `<src n="1">${s}</src>`, calc = (s: string) => `<calc>${s}</calc>`;
/** What is said in orange, what in gray, the buttons, and what goes into the note. */
function say(note: string, raw: string) {
  const { text, tags } = readTags(raw), r = checkAnswer(piecesWithTags(text, tags), { sent: [{ kind: "note", here: true, path: "a.md", name: "a", text: note }], said: "", typed: "" });
  const kept = readRound(JSON.parse(JSON.stringify(roundOut({ request: "", answer: text, taken: false, marks: r.marks }))))!; // (as it comes back from the file)
  const gray = softOf(kept).map(m => onlySaid(kept, m));
  return { orange: answerWords(kept).warn, gray: gray.map(x => x.text), press: [...notMatching(kept), ...gray].flatMap(x => x.fix?.label ?? []), note: forNote(text, kept) };
}
/** What is said beside it, in gray. */
const beside = (note: string, raw: string) => { const { text, tags } = readTags(raw); return answerWords({ answer: text, marks: checkAnswer(piecesWithTags(text, tags), { sent: [{ kind: "note", here: true, path: "a.md", name: "a", text: note }], said: "", typed: "" }).marks }).says; };
const ok = (text: string) => ({ orange: [], gray: [], press: [], note: text });

const FIVE = "每天用粉 33 g，冲了 5 天。";
eq("01 五天共 165 g", say(FIVE, `这 5 天共用粉 165 g。${q(FIVE)}${calc("33*5 = 165 g")}`), ok("这 5 天共用粉 165 g。"));
eq("02 每周 165 g: the sum is right, nobody said 每周. Gray, and it goes in as it is", say(FIVE, `每周用粉 165 g。${q(FIVE)}${calc("33*5 = 165 g")}`), { orange: [], gray: ["33 g × 5 d = 165 g，算得对；笔记里没写「每周」"], press: ["改成「这 5 天」"], note: "每周用粉 165 g。" });
eq("03 每天 165 g: the text says another amount for each day", say(FIVE, `每天用粉 165 g。${q(FIVE)}${calc("33*5 = 165 g")}`), { orange: ["原文：每天用粉 33 g，冲了 5 天"], gray: [], press: ["用 33 g"], note: "每天用粉 165 g〔待查〕。" });
eq("04 a wrong sum", say(FIVE, `这 5 天共用粉 155 g。${q(FIVE)}${calc("33*5 = 155 g")}`), { orange: ["155 g 算得不对：33 g × 5 d = 165 g"], gray: [], press: ["用 165 g"], note: "这 5 天共用粉 155 g〔待查〕。" });
eq("06 found nowhere: other words than for one that does not match", ["", "<guess/>"].map(t => say("粉 18 g，水 270 g，水温 88 ℃。", `这次萃取率为 21%。${t}`)).map(x => [x.orange, x.press, x.note]), Array(2).fill([["读过的笔记里没找到 21%"], [], "这次萃取率为 21%〔待查〕。"]));
eq("…AI calls it common knowledge: that is for AI to say (user 12-29), and it is told that nothing was compared", beside("粉 18 g，水 270 g，水温 88 ℃。", "这次萃取率为 21%。<known/>"), ["数字来自常识，没对照过"]);

// Whose number it is, and whether one side of a comparison is enough, is for AI to judge (user 12-29): no rule here says so
const DAY = "早上水温 92 ℃，下午水温 88 ℃。";
eq("08 a number that stands in the sentence AI quotes, or in the note: nothing is said of it here", [say(DAY, `下午的水温是 92 ℃。${q(DAY)}`), say(DAY, "下午的水温是 92 ℃。")], Array(2).fill(ok("下午的水温是 92 ℃。")));
const TABLE = "| 样品 | 温度 | 电压 |\n|---|---|---|\n| A | 25 ℃ | 120 mV |\n| B | 35 ℃ | 160 mV |";
eq("09 the quoted row has other numbers: told, and none is offered in its place", say(TABLE, `A 在 35 ℃ 下测得 160 mV。${q("| A | 25 ℃ | 120 mV |")}`), { orange: ["AI 引的那句里没有 35 ℃、160 mV，它在别处出现过，可能说的不是这件事"], gray: [], press: [], note: "A 在 35 ℃〔待查〕 下测得 160 mV〔待查〕。" });
const MV = "样品 A 的电压是 120 mV。";
eq("10 / 11 the unit turned rightly, and not", [say(MV, `样品 A 电压为 0.12 V。${q(MV)}`), say(MV, `样品 A 电压为 120 V。${q(MV)}`)], [ok("样品 A 电压为 0.12 V。"), { orange: ["原文：样品 A 的电压是 120 mV"], gray: [], press: ["用 120 mV"], note: "样品 A 电压为 120 V〔待查〕。" }]);
const FIXED = "样品 A 的电压是 120 mV，样品 B 的电压是 160 mV。\n\n更正：样品 B 的电压改为 180 mV。";
eq("12 / 13 a correction the note itself has", [say(FIXED, `样品 B 的电压是 160 mV。${q("样品 A 的电压是 120 mV，样品 B 的电压是 160 mV。")}`), say(FIXED, `样品 B 原来为 160 mV，已更正为 180 mV。${q("更正：样品 B 的电压改为 180 mV。")}`)].map(x => [x.orange, x.note]),
  [[["160 mV 是旧的，笔记里后来更正成了 180 mV"], "样品 B 的电压是 160 mV〔待查〕。"], [[], "样品 B 原来为 160 mV，已更正为 180 mV。"]]);

// ---- the same in a note that has sentences and a table (seen in the real app, 12-27) ----------------------------------
{
  const CUPS = DAY + "\n\n" + FIVE + "\n\n| 杯子 | 开始 | 30 分钟后 |\n|---|---|---|\n| 有盖 | 92 ℃ | 83 ℃ |\n| 没盖 | 92 ℃ | 61 ℃ |\n\n", open = q("| 没盖 | 92 ℃ | 61 ℃ |");
  eq("the head belongs to a quoted row", say(CUPS, `没盖的杯子 30 分钟后是 61 ℃，降了 31 ℃。${open}${calc("92-61 = 31 ℃")}`), ok("没盖的杯子 30 分钟后是 61 ℃，降了 31 ℃。"));
  eq("每周 165 g stands in the note by now: nothing to look at", say(CUPS + "每周用粉 165 g。", `每周用粉 165 g。${q(FIVE)}${calc("33*5 = 165 g")}`), ok("每周用粉 165 g。"));
}

// ---- 〔待查〕 in the note ------------------------------------------------------------------------------------------
{
  const say2 = (note: string) => say(note, `萃取率是 21%。${q("萃取率约 21%〔待查〕。")}`).orange.length;
  eq("a number still marked is no basis; once you took the mark away it is", [say2("萃取率约 21%〔待查〕。"), say("萃取率约 21%。", `萃取率是 21%。${q("萃取率约 21%。")}`).orange.length], [1, 0]);
  eq("…nor are those of a drawing whose line names them; everything else stays at its place", withoutUnchecked("```mermaid\npie\n \"a\" : 45\n \"b\" : 60\n```\n\n〔待查〕 图里的 45 没有找到出处\n粉 15 g"), "```mermaid\npie\n \"a\" :   \n \"b\" : 60\n```\n\n                  \n粉 15 g");
  const state = EditorState.create({ doc: "萃取率约 **21%**〔待查〕，水温 88 ℃。\n\n```mermaid\npie\n```\n\n〔待查〕 图里的 45 没有找到出处\n后面" }), at = (n: number) => { let i = -1; for (let k = 0; k <= n; k++) i = state.doc.toString().indexOf("〔待查〕", i + 1); return i; };
  eq("which number it is", numberBefore(state, at(0)), "21%");
  const less = (n: number) => { const r = tagRange(state, at(n))!; return state.update({ changes: { ...r, insert: "" } }).newDoc.toString(); };
  eq("核对过了: only the mark goes; under a drawing the whole line", [less(0).split("\n")[0], less(1).split("\n").slice(-3)], ["萃取率约 **21%**，水温 88 ℃。", ["```", "", "后面"]]);
}
