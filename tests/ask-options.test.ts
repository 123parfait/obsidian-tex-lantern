// 0.5.5 灯笺 ⑪: AI asks back with a few answers to choose from.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { askedBack } from "../src/context/prompts";
import { askLineOf, optionSaid, splitAsk } from "../src/context/ask-options";
import { talkBlockHost } from "../src/services/task-hosts";

const kept = "多久写一次？\n- 每天写\n- 每周写一次";
eq("a question with answers", askedBack("<ask>多久写一次？<option>每天写</option><option>每周写一次</option></ask>"), kept);
eq("half a tag, line breaks, the same twice, one too long", askedBack(`<ask>Q?\n<option>a\n b</option>\n<option>a b<option>c</option><option>${"x".repeat(61)}</option>`), "Q?\n- a b\n- c");
eq("one answer is no choice; none: as before", [askedBack("<ask>Q?<option>a</option></ask>"), askedBack("<ask>Q?</ask>")], ["Q?", "Q?"]);
eq("answers and no question: its words, no tags", askedBack("<ask><option>a</option><option>b</option></ask>"), "a  b");
eq("split again", [splitAsk(kept), splitAsk("Q?")], [{ q: "多久写一次？", options: ["每天写", "每周写一次"] }, { q: "Q?", options: [] }]);
eq("a number is that answer, only where there is one", ["2", " 1. ", "3", "2 次", "每月"].map(t => optionSaid(kept, t)).concat(optionSaid("Q?", "2")), ["每周写一次", "每天写", "3", "2 次", "每月", "2"]);
eq("on one line", askLineOf(kept), "多久写一次？\u30001 每天写\u30002 每周写一次");

await (async () => {
  const raw = "<ask>多久写一次？<option>每天写</option><option>每周写一次</option></ask>";
  for (const deep of [false, true]) {
    const { tasks, sent, editor } = setup(), src = (deep ? ";;;" : ";;") + "定个计划", e = editor(src);
    tasks.send(e.view, 0, "定个计划", deep);
    const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
    sent[0].ok(raw); await tick();
    eq(`${src}: nothing in the note, nothing to take`, [e.doc, box.insert(e.view, talk), e.doc], [src, false, src]);
    eq(`${src}: "2" sends the second answer`, [box.followUp(e.view, talk, "2"), sent.length, sent[1]?.prompt.includes("Their reply: 每周写一次"), tasks.desk.view(talk).live?.asking], ["sent", 2, true, "每周写一次"]);
    sent[1].ok("每周日写一次。"); await tick();
    eq(`${src}: the answer after it`, tasks.desk.view(talk).rounds.map(r => r.answer), [kept, "每周日写一次。"]);
    eq(`${src}: a number is a number again`, [box.followUp(e.view, talk, "2"), tasks.desk.view(talk).live?.asking], ["sent", "2"]);
  }
})();
