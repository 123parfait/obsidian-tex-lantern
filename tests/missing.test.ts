// What is not there (user 12-29): one order for every request, never a placeholder in the text, named under the answer.
import { eq } from "./harness";
import { MISSING, hideMissing, splitMissing } from "../src/context/missing";
import { deepPrompt, askPrompt, continuePrompt, followPrompt, rewritePrompt } from "../src/context/prompts";
import { CODEX_INSTRUCTIONS } from "../src/ai/cli/codex-server";
import { SYSTEM } from "../src/ai/system-line";
import { readRound, roundOut } from "../src/discuss/round-format";
import { answerWords } from "../src/editor/source-rows";
import { setLang } from "../src/i18n";
import { setup, tick } from "./task-kit";

setLang("zh");
const all = [askPrompt("写", "前文", false, []), deepPrompt("写", "前", "后", false, []), continuePrompt("前", "后", []), followPrompt({ request: "写", deep: true, math: false }, []), rewritePrompt({ request: "改", text: "字", deep: false, math: false }, "text", [])];
eq("one order, the same words in every prompt", all.map(p => p.split(MISSING).length - 1), [1, 1, 1, 1, 1]);
eq("no prompt asks for a placeholder or a check of every step", all.some(p => /\[value\?\]|check every step/.test(p)), false);

eq("split: the last line goes, and is said", splitMissing("用 18 g 粉冲。\n\n<missing>水温</missing>"), { answer: "用 18 g 粉冲。", lacks: "水温" });
eq("split: at the end of a sentence too", splitMissing("用 18 g 粉冲。 <missing> 水温 </missing>"), { answer: "用 18 g 粉冲。", lacks: "水温" });
eq("split: two of them, one twice", splitMissing("a\n<missing>水温</missing>\nb\n<missing>时间</missing>\n<missing>水温</missing>"), { answer: "a\n\nb", lacks: "水温；时间" });
eq("split: nothing said, nothing changed", splitMissing("a\n\n\n\nb  "), { answer: "a\n\n\n\nb  ", lacks: "" });
eq("split: in a code block it is the user's own", splitMissing("```xml\n<missing>x</missing>\n```"), { answer: "```xml\n<missing>x</missing>\n```", lacks: "" });
eq("split: cut off before its end", splitMissing("a\n<missing>水"), { answer: "a", lacks: "水" });
eq("while it is written: none of the tag is seen", ["a\n<", "a\n<mis", "a\n<missing>水", "a\n<missing>水温</missing>", "a < b", "x <mark>"].map(hideMissing), ["a\n<", "a", "a", "a\n", "a < b", "x <mark>"]);

eq("kept with its round, and read back", readRound(JSON.parse(JSON.stringify(roundOut({ request: "q", answer: "a", taken: false, lacks: "水温" }))))?.lacks, "水温");
eq("said beside the answer, not as a fault", answerWords({ answer: "a", lacks: "水温" }), { warn: [], says: ["还缺：水温"] });

eq("every AI starts with the same line, which names no form", [CODEX_INSTRUCTIONS === SYSTEM, /JSON|only the text/.test(SYSTEM), /material/.test(SYSTEM)], [true, false, true]);

await (async () => {
  const { editor, sent, tasks } = setup();
  const e = editor("今天用了 18 g 粉。\n\n;;写成一句实验记录");
  tasks.send(e.view, e.doc.indexOf(";;"), "写成一句实验记录");
  eq(";; takes the text before it along, whatever its words, and says where facts come from", [sent[0].prompt.includes("今天用了 18 g 粉。"), /<src n="1">/.test(sent[0].prompt)], [true, true]);
  sent[0].ok('冲煮用粉 18 g。<src n="1">今天用了 18 g 粉。</src>\n<missing>水温</missing>'); await tick(); await tick();
  eq("only the sentence goes into the note; what is missing is said under it", [e.ghost?.insert, e.ghost?.taskUi?.says], ["冲煮用粉 18 g。", ["还缺：水温"]]);
  eq("Tab: no tag in the note", [e.tab(), e.doc], [true, "今天用了 18 g 粉。\n\n冲煮用粉 18 g。"]);
  const f = editor(";;写记录");
  tasks.send(f.view, 0, "写记录");
  sent[1].ok("<missing>实验数据</missing>"); await tick(); await tick();
  eq("nothing but what is missing: nothing to put into the note", [f.ghost?.insert ?? "", tasks.board.list().slice(-1)[0]?.asked ?? ""], ["", "还缺：实验数据"]);
})();
