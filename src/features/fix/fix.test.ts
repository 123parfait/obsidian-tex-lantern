// Fixing a formula after its closing $.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq, first } from "../../../tests/harness";
import { fixTex } from "./fix";

eq("formula fix on closing $", first("能量 $x^10$"), "$x^{10}$§");
eq("fixTex fullwidth", fixTex("f（x）＝1")?.fixed, "f(x)=1");

// Broken lines in notes from elsewhere (offered only when the cursor rests there, or by "check this note")
import { lineProblem, noteProblems } from "./line-check";
const fixed = (line: string, next: string | null = null) => lineProblem(line, 0, next, null)?.insert ?? null;
eq("##标题 → ## 标题", fixed("##标题"), "## 标题");
eq("#tag stays a tag", fixed("#读书笔记"), null);
eq("＃ full-width hash", fixed("＃ 第一章"), "# 第一章");
eq("1.第一步 → 1. 第一步", fixed("1.第一步"), "1. 第一步");
eq("1.5 stays a number", fixed("1.5 倍"), null);
eq("-[ ] → - [ ]", fixed("-[ ] 买牛奶"), "- [ ] 买牛奶");
eq("- [] → - [ ]", fixed("- [] 买牛奶"), "- [ ] 买牛奶");
eq("good to-do untouched", fixed("- [ ] 买牛奶"), null);
eq("table without --- gets it", fixed("| a | b |", "| 1 | 2 |"), "| a | b |\n| --- | --- |");
eq("table with --- untouched", fixed("| a | b |", "| --- | --- |"), null);
eq("formula ^10 → ^{10}", fixed("能量是 $E=x^10$ 焦耳"), "能量是 $E=x^{10}$ 焦耳");
eq("money stays", fixed("花了 $5 和 $6"), null);
eq("formula inside `inline code` is an example: left alone", fixed("示例：`$x^10$`"), null);
eq("formula outside inline code still fixed", fixed("`代码` 和 $x^10$"), "`代码` 和 $x^{10}$");
eq("fine line: nothing", fixed("今天天气不错"), null);
{
  const note = "---\ntags: a\n---\n##标题\n```\n##代码里不管\n```\n$$\nx^10\n$$\n1.第一步\n正常的一行";
  const all = noteProblems(note);
  eq("note check: skips properties, code and block formulas", all.map(p => p.kind), ["heading", "list"]);
  eq("note check: offsets point at the line", note.slice(all[1].from, all[1].to), "1.第一步");
  // 0.4.3: after a fix only the rest of the note is checked; code blocks before the cursor still count
  const same = [-1, 0, 20, note.indexOf("```"), note.indexOf("$$") + 1, all[1].from, all[1].to, note.length].every(after =>
    JSON.stringify(noteProblems(note, after)) === JSON.stringify(all.filter(p => p.to > after)));
  eq("note check from a position: same as the whole check, minus what is before", same, true);
}
