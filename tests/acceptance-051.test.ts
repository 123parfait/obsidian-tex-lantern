// 0.5.1 acceptance: the four sentences of the final plan, typed one after the other in one note, the way they are
// used for real: a deep request with the pictures nearby, a deep follow-up right below its answer, then two short
// quick ones ("the English version", "a bit more spoken"). Each must reach AI knowing the note it is in and what
// was said before in this discussion, and nothing else. The note is made up (a reading-speed study); no real notes.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";

const NOTE = `---
tags: [周会, 阅读实验]
---
# 阅读速度实验

## 第二轮结果

| 组别 | 人数 | 平均速度（字/分） | 正确率 |
| --- | --- | --- | --- |
| 甲组（纸质） | 24 | 312 | 0.86 |
| 乙组（屏幕） | 25 | 298 | 0.83 |

![[第二轮-速度分布.png]]

![[第二轮-正确率.jpg]]

`;
const S1 = ";;; 我明天要开会，需要找一个 benchmark 做对比", S2 = ";;; 你觉得我怎么跟导师说比较好", S3 = ";; 英文版", S4 = ";; 再口语化一点";
// (a source AI did not have stands in one form: 〔出处待查〕, no "[来源?]", which Obsidian takes for a link)
const RAW1 = "可以拿两类结果做对比：一是公开的成人默读速度常模 [来源?]，二是你们第一轮的结果。甲组 312、乙组 298 的差距要和常模的波动范围放在一起看。", A1 = RAW1.replace(" [来源?]", "〔出处待查〕");
const CALC = "<calc>312-298 = 14</calc>", A2 = "建议这样说：第二轮两组差 14 字/分，正确率接近；我想加一个公开常模做对比，确认这个差距是否有意义，想听听您的建议。";
const A3 = "In round two the two groups differ by 14 characters per minute with similar accuracy. I would like to add a public norm as a benchmark to see whether the gap matters, and I would value your advice.";
const A4 = "Round two: the groups are only 14 characters a minute apart, and accuracy is about the same. I'd like to compare against a public norm to see if that gap means anything. What do you think?";

await (async () => {
  const { tasks, sent, editor, s, pic, failures } = setup();
  const e = editor(NOTE, undefined, "实验/阅读速度实验.md");

  // 1. ";;; 我明天要开会，需要找一个 benchmark 做对比"
  e.type(S1);
  const line1 = e.ghost?.sends ?? "";
  eq("1 before sending: the line says what goes along (title › heading, tags, the pictures nearby); folder and other properties do not", [e.ghost?.id, line1.includes("📄 阅读速度实验 › 第二轮结果"), line1.includes("#周会"), line1.includes("🖼 附近 2 张图"), line1.includes("实验/"), line1.includes("接着上面的讨论")], ["ask-deep", true, true, true, false, false]);
  e.tab(); await tick(); await tick();
  const p1 = sent[0].prompt;
  eq("1 sent: a deep request with both pictures", [sent.length, sent[0].how.kind, sent[0].how.effort, sent[0].how.images?.map(i => i.name)], [1, "deep", "high", ["第二轮-正确率.jpg", "第二轮-速度分布.png"]]);
  eq("1 sent: AI knows which note this is and where in it", [p1.includes('title "阅读速度实验"'), p1.includes("第二轮结果"), p1.includes("#周会"), p1.includes("#阅读实验")], [true, true, true, true]);
  eq("1 sent: the numbers it needs are the note's own", [p1.includes("| 甲组（纸质） | 24 | 312 | 0.86 |"), p1.includes("Request: 我明天要开会，需要找一个 benchmark 做对比")], [true, true]);
  eq("1 sent: told to take the subject from the note, to name what is missing apart, and not to claim what was not sent", [p1.includes("Tell the subject and the level from the note"), p1.includes("<missing>") && !p1.includes("[value?]"), p1.includes("never say you saw a picture"), p1.includes("<ask>")], [true, true, true, true]);
  eq("1 sent: nothing from outside the note (no folder, no earlier discussion)", [p1.includes("实验/阅读"), p1.includes("Earlier in this discussion")], [false, false]);
  sent[0].ok(`<seen>\nRead: 速度分布图横轴 200–400 字/分，两条曲线；正确率图两根柱 0.86 / 0.83\nInferred: 甲组分布整体略偏右 [?]\n</seen>\n${RAW1}`); await tick();
  const t1 = tasks.board.list()[0], talk = t1.talk;
  eq("1 answer: only the answer waits at the request; what was read in the pictures is kept apart", [e.answer, tasks.desk.view(talk).seen.includes("正确率图两根柱"), e.doc.includes("Read:")], [A1, true, false]);
  e.tab();
  eq("1 taken: the request is replaced by the answer, in one step", [e.doc.endsWith(A1), e.doc.includes(S1), tasks.board.size, e.anchors.length], [true, false, 0, 1]);

  // 2. ";;; 你觉得我怎么跟导师说比较好" on the line right below the answer
  e.type("\n" + S2);
  const line2 = e.ghost?.sends ?? "";
  eq("2 before sending: it goes on with the discussion above", [line2.includes("↳ 接着上面的讨论（已有 1 轮）"), line2.includes("📄 阅读速度实验")], [true, true]);
  e.tab(); await tick(); await tick();
  const p2 = sent[1].prompt;
  eq("2 sent: deep, in the same discussion", [sent.length, sent[1].how.kind, tasks.board.list()[0].talk === talk], [2, "deep", true]);
  eq("2 sent: AI gets what was asked and answered before, so 'how do I say it' has a subject", [p2.includes("Earlier in this discussion"), p2.includes("Asked: 我明天要开会，需要找一个 benchmark 做对比"), p2.includes("(the user put it into the note)"), p2.includes("公开的成人默读速度常模"), p2.includes("Request: 你觉得我怎么跟导师说比较好")], [true, true, true, true, true]);
  eq("2 sent: what was read in the pictures goes along as text", [p2.includes("正确率图两根柱 0.86 / 0.83"), p2.includes("[?]")], [true, true]);
  eq("2 sent: the earlier rounds stand before the request", p2.indexOf("Earlier in this discussion") < p2.indexOf("Request: 你觉得"), true);
  // Meanwhile another request somewhere else in the note is a discussion of its own, and runs side by side
  s.aiParallelCli = 2;
  const other = editor("# 别的笔记\n\n;;把这句话改短", undefined, "别的.md");
  tasks.send(other.view, other.doc.indexOf(";;"), "把这句话改短");
  eq("2 meanwhile: another request runs next to it and knows nothing of this discussion", [sent.length, tasks.board.load().running, sent[2].prompt.includes("benchmark"), sent[2].prompt.includes("Earlier in this discussion")], [3, 2, false, false]);
  sent[2].ok("短句。"); await tick();
  sent[1].ok(A2.replace("，正确", CALC + "，正确")); await tick();
  eq("2 answer: ready at its request", e.answer, A2);
  e.tab();
  eq("2 taken", [e.doc.endsWith(A2), tasks.talks.get(talk)?.rounds.length], [true, 2]);

  // 3. ";; 英文版" right below
  e.type("\n" + S3);
  eq("3 before sending: a quick request, going on with the discussion (2 rounds so far), no pictures", [e.ghost?.id, e.ghost?.sends?.includes("已有 2 轮"), e.ghost?.sends?.includes("🖼") ?? false], ["ask", true, false]);
  e.tab(); await tick(); await tick();
  const p3 = sent[3].prompt;
  eq("3 sent: quick, no pictures; the two words are a follow-up on the last answer", [sent[3].how.kind, sent[3].how.effort, sent[3].how.images, p3.includes("Request: 英文版"), p3.includes(A2), p3.includes('a short request such as "shorter" or "in English" is about the last answer')], ["quick", "low", undefined, true, true, true]);
  eq("3 sent: the rounds in the order they were asked", p3.indexOf("需要找一个 benchmark") < p3.indexOf("怎么跟导师说") && p3.indexOf("怎么跟导师说") < p3.indexOf("Request: 英文版"), true);
  sent[3].ok(A3.replace(" with s", CALC + " with s")); await tick();
  e.tab();
  eq("3 taken", e.doc.endsWith(A3), true);

  // 4. ";; 再口语化一点" right below
  e.type("\n" + S4);
  eq("4 before sending: 3 rounds so far", e.ghost?.sends?.includes("已有 3 轮"), true);
  e.tab(); await tick(); await tick();
  const p4 = sent[4].prompt;
  eq("4 sent: it is about the English version just written", [sent[4].how.kind, p4.includes("Request: 再口语化一点"), p4.includes(A3), p4.includes("Asked: 英文版")], ["quick", true, true, true]);
  sent[4].ok(A4.replace(", and", CALC + ", and")); await tick();
  e.tab();
  eq("4 taken: the note holds the four answers, in order, and none of the requests", [e.doc.indexOf(A1) < e.doc.indexOf(A2), e.doc.indexOf(A2) < e.doc.indexOf(A3), e.doc.endsWith(A4), /;;/.test(e.doc)], [true, true, true, false]);
  eq("discussion: four rounds remembered, all taken; pictures read once and once more for the second ;;;", [tasks.talks.get(talk)?.rounds.map(r => r.taken), pic.loads.length, failures()], [[true, true, true, true], 2, []]);

  // A request after an empty line is a new discussion: it starts from nothing
  e.type("\n\n;;给这一节起个小标题");
  eq("new discussion: the line does not say it goes on with anything", e.ghost?.sends?.includes("接着上面的讨论") ?? false, false);
  e.tab(); await tick(); await tick();
  eq("new discussion: none of the earlier rounds are sent as rounds", [sent[5].prompt.includes("Earlier in this discussion"), tasks.board.list()[0].talk === talk], [false, false]);

  // The same four sentences typed one right below the other without waiting and without taking anything: they are
  // one discussion, run in the order they were asked, and each one gets the answers before it
  {
    const { tasks, sent, editor, failures } = setup();
    const e = editor(NOTE, undefined, "实验/阅读速度实验.md");
    for (const [i, line] of [S1, S2, S3, S4].entries()) { e.type((i ? "\n" : "") + line); e.tab(); await tick(); await tick(); }
    const list = tasks.board.list();
    eq("in a row: four requests, one discussion, only the first at work", [list.length, new Set(list.map(t => t.talk)).size, list.map(t => t.state[0]).join(""), sent.length], [4, 1, "rqqq", 1]);
    eq("in a row: the note is untouched (four request lines, nothing put in)", [e.doc.endsWith([S1, S2, S3, S4].join("\n")), e.doc.includes(A1)], [true, false]);
    const answers = [A1, A2, A3, A4];
    for (let i = 0; i < 4; i++) { sent[i].ok(answers[i]); await tick(); await tick(); }
    eq("in a row: each went when the one before was back, quick or deep as typed", [sent.length, sent.map(x => x.how.kind)], [4, ["deep", "deep", "quick", "quick"]]);
    eq("in a row: each got the answers before it, though none was put into the note", [sent[1].prompt.includes(A1), sent[2].prompt.includes(A2), sent[3].prompt.includes(A3), sent[3].prompt.includes("Asked: 英文版"), sent[1].prompt.includes("(the user put it into the note)")], [true, true, true, true, false]);
    eq("in a row: all four answers wait at their requests", [list.map(t => t.state), list.map(t => t.versions[0] === answers[list.indexOf(t)]), failures()], [["ready", "ready", "ready", "ready"], [true, true, true, true], []]);
  }

  // An AI that cannot see pictures: said before sending, AI is told they are there, and told not to guess
  {
    const { sent, editor, pic } = setup();
    pic.sees = false;
    const e = editor(NOTE, undefined, "实验/阅读速度实验.md");
    e.type(S1);
    eq("blind: said on the line before anything goes", e.ghost?.sends?.includes("这个 AI 看不了图，只告诉它附近有 2 张"), true);
    e.tab(); await tick(); await tick();
    eq("blind: no picture is read or sent; AI knows two are there and must not guess what they show", [sent[0].how.images, pic.loads.length, sent[0].prompt.includes("2 pictures near the request that could not be sent"), sent[0].prompt.includes("Do not guess what they show"), sent[0].prompt.includes("| 甲组（纸质） | 24 | 312 | 0.86 |")], [undefined, 0, true, true, true]);
  }
})();
