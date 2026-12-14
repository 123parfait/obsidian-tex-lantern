// Which suggestion comes first: how sure each one is (src/core/confidence.ts), moved by how often you take it
// (learning/mastery.ts sureNow), your habits only ordering the equally sure ones.
import { eq } from "./harness";
import { fakeApp } from "./fake-app";
import { bySure, baseSure, clearPacks, registerPack, suggest, Suggestion } from "../src/core";
import { sureNow } from "../src/learning/mastery";
import { contextKey } from "../src/learning/habits";
import type { TextAt } from "../src/services/suggestion-service";

const at = (before: string): TextAt => ({ textBefore: before, lineBefore: before.split("\n").pop()!, lineAfter: "", nextLine: null, pos: before.length, scene: "" });
const sug = (id: string, sure?: number): Suggestion => ({ id, from: 0, pos: 0, insert: id, replace: false, hint: "", math: false, sure });

eq("sure: by kind, or what the suggestion says", [baseSure(sug("remembered")), baseSure(sug("formula-guess")), baseSure(sug("close-inline")), baseSure(sug("bold")), baseSure(sug("close-inline", 70))], [98, 90, 20, 50, 70]);
eq("sure: surest first, equal ones keep their order", bySure([sug("close-inline"), sug("a"), sug("formula-guess"), sug("b")]).map(s => s.id), ["formula-guess", "a", "b", "close-inline"]);
{
  const learned: Record<string, number> = { "seen:bold": 20, bold: 19, "seen:heading": 20, heading: 0, "seen:x": 3, x: 0 };
  eq("sure: what you take moves it up to 10 either way, once seen 8 times", [sureNow(sug("bold"), learned), sureNow(sug("heading"), learned), sureNow(sug("x"), learned)], [59, 40, 50]);
}
{
  // a later part of the plugin that is surer than the first answer is not hidden by asking order
  registerPack({ id: "sure-pack", rules: i => i.lineBefore === "**粗体" ? { ...sug("pack-sure", 99), pos: i.pos, from: i.pos } : null });
  eq("engine: a surer answer from a later part comes first", suggest("**粗体", "**粗体", "").map(s => s.id)[0], "pack-sure");
  clearPacks();
  registerPack({ id: "unsure-pack", rules: i => i.lineBefore === "**粗体" ? { ...sug("pack-unsure", 10), pos: i.pos, from: i.pos } : null });
  eq("engine: the first answer stays when the first part asked is surer", suggest("**粗体", "**粗体", "").map(s => s.id)[0] !== "pack-unsure", true);
  clearPacks();
}
{
  const app = fakeApp();
  const ids = (t: string) => app.service.candidates(at(t)).map(s => [s.id, s.insert]);
  eq("named formula before 'write a formula'", ids("三相交流电的有功功率为 $")[0], ["formula-guess", "P = \\sqrt{3}\\, U_L I_L \\cos\\varphi$§"]);
  eq("formula name as the first words of the note", ids("欧姆定律 $")[0], ["formula-guess", "V = IR$§"]);
  // you closed formulas with Tab many times right here: still not above a formula named in the words
  for (let i = 0; i < 30; i++) app.habits.pick(contextKey("三相交流电的有功功率为 $"), "open-inline");
  app.settings.learned["open-inline"] = 40; app.settings.learned["seen:open-inline"] = 40;
  eq("habits cannot lift the $ sign over a named formula", ids("三相交流电的有功功率为 $")[0][0], "formula-guess");
}
{
  const app = fakeApp(["小车甲的路程推导可得 $q=7k$。", "小车甲的路程推导可得 $q=7k$。"]);
  const ids = (t: string) => app.service.candidates(at(t)).map(s => s.id);
  eq("bare $ with a note formula: 'write a formula' first (nothing says which one)", ids("小车甲的路程 $").slice(0, 2), ["open-inline", "learned-guess"]);
  eq("bare $ after 'we get': the formula from your notes first", ids("小车甲的路程推导可得 $")[0], "learned-guess");
}

// A second table typed right under the first one: an empty line between them, or Markdown joins them into one
{
  const app = fakeApp();
  const t = (before: string, nextLine: string | null = null): string => app.service.candidates({ textBefore: before, lineBefore: before.split("\n").pop()!, lineAfter: "", nextLine, pos: before.length, scene: "" })[0]?.insert ?? "";
  const first = "| a | b |\n| --- | --- |\n| 1 | 2 |\n";
  eq("table under a table: an empty line first", t(first + "表格").startsWith("\n| § |"), true);
  eq("table under an empty line: nothing added", t(first + "\n表格").startsWith("| § |"), true);
  eq("table at the top of the note: nothing added", t("表格").startsWith("| § |"), true);
  eq("table above more text: an empty line after it", t("表格", "下面的文字").endsWith("|\n"), true);
  eq("table with a topic under text: the empty line goes before the heading", t("上面一段话\n电机控制表格").startsWith("\n## 电机控制\n\n|"), true);
  eq("not a table: unchanged", t(first + "待办清单").startsWith("- [ ]"), true);
}

// Each formula is learned on its own (0.4.4): two guesses from the same rule, the one you keep taking comes first
{
  const app = fakeApp();
  const t = "三相交流电的有功功率为 $";
  const list = () => app.service.candidates(at(t));
  const [a, b] = list();
  eq("candidates: same rule, different identity", [a.id, b.id, a.cand !== b.cand], ["formula-guess", "formula-guess", true]);
  eq("context after $ is the words before it, not empty", contextKey(t), "流电的有功功率为$");
  for (let i = 0; i < 3; i++) app.habits.pick(contextKey(t), b.cand!);
  eq("the formula you took here comes first next time", list()[0].insert, b.insert);
}
