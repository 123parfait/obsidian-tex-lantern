// 0.5.5, user 12-26: a table changed fifty times does not send fifty requests. What still holds goes, what was done
// once is seen in the table itself, and of two that cannot both hold the later one counts.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { chooseRounds } from "../src/discuss/choose";
import { recallOf } from "../src/discuss/recall";
import { standingAsks } from "../src/discuss/standing-asks";
import { anchorTalk } from "../src/editor/talk-anchors";

const T1 = "| 杯子 | 温度 |\n| --- | --- |\n| 甲 | 73.0 ℃ |\n| 乙 | 71.5 ℃ |";
const said = (request: string, taken = true) => ({ request, answer: T1, taken, id: "r-" + request });
const of = (...l: string[]) => standingAsks(l.map(x => said(x)));

eq("three digits, then two: only the later one", of("做个表", "保留三位有效数字", "还是两位有效数字吧"), ["holds", "replaced", "holds"]);
eq("digits of one column do not replace those of another", of("温度列保留一位小数", "用时列保留两位小数"), ["holds", "holds"]);
eq("…and those of the same column do", of("温度列保留一位小数", "温度列改成两位小数"), ["replaced", "holds"]);
eq("a table has one order", of("按温度从高到低排", "改成按用时从高到低排列"), ["replaced", "holds"]);
eq("done once, and in the note", of("删除第三行", "加一列误差分析", "delete the last row"), ["done", "done", "done"]);
eq("said together with something that lasts: it stays", of("加一列误差，以后都用百分数", "add a column, and keep one decimal"), ["holds", "holds"]);
eq("not in the note yet: not done", standingAsks([said("删除第三行", false)]), ["holds"]);
eq("whatever is not clear stays, in your words", of("这里再清楚一点", "甲那行好像不太对", "备注写短些"), ["holds", "holds", "holds"]);

{
  const l = [said("做个表"), said("温度保留一位小数"), ...["删除第三行", "加一列误差", "加一行丙", "删掉备注列", "插入一列用时"].map(x => said(x)), ...["甲", "乙", "丙", "丁", "戊"].map(x => said(`加一行${x}`))];
  eq("goes: the first, what holds, the last five", chooseRounds(l, "整理一下", true).go, [0, 1, 7, 8, 9, 10, 11]);
  eq("a row taken out long ago is asked about: that round comes along", chooseRounds(l, "备注列为什么删掉了", true).go.includes(5), true);
  eq("to go back to an earlier version: everything", chooseRounds(l, "改回原来的那版", true).go.length, l.length);
  eq("AI is told where rounds are missing", recallOf(l, { ask: "整理一下", all: true }).map(r => r.gap ?? 0), [0, 0, 5, 0, 0, 0, 0]);
}

// How much goes to AI after 10, 30 and 50 changes of one table
await (async () => {
  const once = (i: number) => [`加一行第 ${i} 次测的`, `删掉第 ${i} 行`, `插入一列备注${i}`, `把第 ${i} 行移到最后`][i % 4], size: number[] = [], prompts: string[] = [];
  for (const n of [10, 30, 50]) {
    const { tasks, sent, editor } = setup(), e = editor("记录。\n" + T1 + "\n结束。"), from = e.doc.indexOf("|"), to = e.doc.indexOf("\n结束");
    for (let i = 0; i < n; i++) {
      tasks.talks.answered(77, "a.md", 1000 + i, i === 1 ? "温度保留一位小数" : i === 0 ? "做个表" : once(i), "好了：\n" + T1);
      tasks.talks.taken(77, 1000 + i, "好了：\n" + T1);
    }
    e.view.dispatch({ effects: anchorTalk.of({ talk: 77, from, to }) });
    tasks.followUp(e.view, 77, "按温度从高到低排"); await tick();
    prompts.push(sent[0].prompt); size.push(sent[0].prompt.length);
  }
  eq("fifty changes send no more than ten", size[2] - size[0] < 40, true);
  eq("what still holds is there after fifty", prompts[2].includes("温度保留一位小数"), true);
  eq("AI knows what was left out was done or replaced", prompts[2].includes("were carried out already, or replaced by a later one"), true);
})();
