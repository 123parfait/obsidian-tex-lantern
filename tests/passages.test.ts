// The places in whole papers that have to do with a question (0.5.5, user 12-29): found on this computer, by words.
import { eq } from "./harness";
import { readThings, thingsOf, wordsPrompt } from "../src/context/words-ask";
import { findPlaces } from "../src/papers/passages";

const at = (f: string, n: number) => `[[${f}.pdf#page=${n}|${f}，第 ${n} 页]]`;
const fill = (n: number, w = "The cups were washed and dried before each run, and the room was kept quiet all day.") => Array.from({ length: n }, () => w).join(" ");
const LID = "With a lid the water cooled by up to 9 °C in ten minutes.", COLD = "For cold drinks the lid made no difference to the temper-\nature.", WALL = "Double-wall cups kept the heat for thirty minutes.";
const A = { path: "a.pdf", name: "A", text: `${at("A", 1)}\n${fill(20)}\n\n${at("A", 2)}\n${fill(12)} ${LID} ${fill(12)}\n\n${at("A", 3)}\n${COLD} ${fill(20)}` };
const B = { path: "b.pdf", name: "B", text: `${at("B", 1)}\n${fill(30)} ${WALL}` }, C = { path: "c.pdf", name: "C", text: `${at("C", 1)}\n${fill(30, "Beans were roasted twice.")}` };
const LIDS = [["lid", "cover", "杯盖", "加盖"], ["temperature", "cooled", "heat", "降温"]];
{
  const got = findPlaces([A, B, C], LIDS, 6000), a = got[0].text;
  eq("both sides are found, each after the link to its page; what has nothing on it does not go", [a.includes(`${at("A", 2)}\n[…]\n`), a.includes(LID), a.includes(COLD), a.includes(at("A", 1)), a.endsWith("[…]"), got.map(g => g.places)], [true, true, true, false, true, [2, 1, 0]]);
  eq("a word broken at the end of a line counts, and stays as it is printed", findPlaces([A], [["temperature"]], 6000)[0].text.includes("temper-\nature"), true);
  eq("the places are the document's own words", got.flatMap(g => g.text.split(/\n?\[…\]\n?|\n\n|\[\[[^\]]*\]\]\n?/)).filter(x => x.trim() && ![A, B, C].some(p => p.text.includes(x.trim()))), []);
  eq("no more than there is room for, and one paper does not take it all", (l => [l[0].text.length + l[1].text.length < 1900, l[0].places > 0, l[1].places > 0])(findPlaces([{ ...A, text: Array.from({ length: 9 }, (_, i) => `${at("A", i + 1)}\n${LID} ${fill(12)}`).join("\n\n") }, B], LIDS, 1600)), [true, true, true]);
  const far = Array.from({ length: 30 }, (_, i) => `Cup ${i} was weighed with great care before the run began.`), near = [...far.slice(0, 15), "Only porcelain cups were used here.", "The room was at 20 °C.", LID, "This held for full cups only.", "Half-full cups were not tried.", ...far.slice(15)].join(" ");
  const beside = findPlaces([{ ...A, text: `${at("A", 1)}\n${near}` }], [["lid"]], 6000)[0].text;
  eq("the sentences right before and after go along: the condition is often there", ["Only porcelain", "The room was at 20", "full cups only", "Half-full"].map(w => beside.includes(w)), [true, true, true, true]);
  const over = findPlaces([{ ...A, text: `${at("A", 1)}\n${fill(12)} With a lid the water cooled\n\n${at("A", 2)}\nby 9 °C, but only in porcelain. ${fill(20)}` }], [["lid"]], 6000)[0].text;
  eq("a sentence that runs over the page: with its end, under the link to that page", over.includes(`${at("A", 2)}\nby 9 °C, but only in porcelain.`), true);
  eq("nothing on it anywhere", findPlaces([A, B], [["espresso"]], 6000).map(g => [g.places, g.text]), [[0, ""], [0, ""]]);
  const has = (words: string, term: string) => findPlaces([{ ...A, text: `${at("A", 1)}\n${words}` }], [[term]], 900)[0].places > 0;
  eq("one word, written in other ways", [has("a double-wall cup", "double wall"), has("a doublewall cup", "double wall"), has("two temperatures", "temperature"), has("杯子的\n保温时间", "保温时间")], [true, true, true, true]);
  eq("a short word only as a whole", [has("the lidar of it", "lid"), has("a 12/8 design", "12/8"), has("a 112/80 design", "12/8")], [false, true, false]);
}
{
  eq("AI's words: only what can be looked for", readThings('Sure: {"things": [["lid", "杯盖", "lid", "x", 3], "heat", [], ["' + "a".repeat(80) + '"]]}'), [["lid", "杯盖"], ["heat"]]);
  eq("…a reply that is none", [readThings("I cannot."), readThings('{"things": []}'), readThings('{"a": 1}')], [null, null, null]);
  eq("…with the numbers of the sentence itself", thingsOf([["lid"]], "加盖十分钟降 12.5 ℃，9 次"), [["lid"], ["12.5"]]);
  eq("without them: its own words, in both languages where a card has both", thingsOf(null, "杯盖的保温", "关键词: 杯盖 cup lid; 磨豆 grinding\n关键数据: 9 °C"), [["杯盖", "cup lid"], ["保温"]]);
  eq("only the question goes along", [wordsPrompt({ request: "加上出处", selected: "加盖降温慢" }).includes("加盖降温慢"), wordsPrompt({ request: "哪几篇讲了杯盖" }).includes("哪几篇讲了杯盖")], [true, true]);
}
