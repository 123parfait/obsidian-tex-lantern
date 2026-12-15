// Scenarios from the user's 0.4.4 review of 1,000 typing cases (2026-12-14): each line here failed before the fix.
import { eq } from "./harness";
import { fakeApp } from "./fake-app";
import { plainMath } from "../src/core";

const app = fakeApp();
const top = (before: string, after = "") => app.service.candidates({ textBefore: before, lineBefore: before.split("\n").pop()!, lineAfter: after, nextLine: null, pos: before.length, scene: "" })
  .map(s => ({ id: s.id, insert: s.insert, sure: s.sure }));
const ids = (before: string, after = "") => top(before, after).map(s => s.id);

// ① spoken math inside $…$ in the middle of a line ("阻尼系数：$根号x│$，单位另列。")
eq("review: $根号x$ mid-line reads as \\sqrt{x}", top("阻尼系数：$根号x", "$，单位另列。")[0]?.insert, "\\sqrt{x}§");
eq("review: $根号x at the end of the line too", top("阻尼系数：$根号x")[0]?.insert, "\\sqrt{x}§");
// ② pinyin with a space
eq("review: x pingfang → x²", top("x pingfang")[0]?.insert, "$x^{2}$§");
eq("review: x de pingfang → x²", top("x de pingfang")[0]?.insert, "$x^{2}$§");
eq("review: a lifang → a³", top("a lifang")[0]?.insert, "$a^{3}$§");
// ③ the command spelled out in full comes first
eq("review: $subset → \\subset first", ids("$subset").slice(0, 2), ["cmd:subset", "cmd:subseteq"]);
eq("review: $left → \\left first", ids("$left")[0], "cmd:left");
// ④ file paths are not formulas
for (const p of ["D:\\notes\\log\\draft.md", "文件在 D:\\notes\\log", "见 ~/notes/a_b.md", "报告 v2_final.docx", "\\\\server\\share"])
  eq(`review: path quiet: ${p}`, ids(p).filter(i => i === "wrap-math" || i.startsWith("close-italic") || i === "italic-u"), []);
eq("review: plainMath sees no path", plainMath("D:\\notes\\log\\draft.md"), null);
eq("review: real math still wraps", top("x^2+1")[0]?.insert, "$x^2+1$§");
// ⑤ quiet while typing ordinary sentences
eq("review: phone numbers are not subtraction", [plainMath("138-0000"), plainMath("电话 1234-5678")], [null, null]);
eq("review: 15-3 still math", plainMath("15-3")?.tex, "15-3");
eq("review: 注意 a is a sentence, not a callout", ids("需要注意 a").filter(i => i.startsWith("intent:")), []);
const callout = top("需要注意").find(s => s.id === "intent:callout");
eq("review: 需要注意 waits for a pause (bare, less sure)", (callout?.sure ?? 0) < 50, true);
eq("review: 做个提示框 is sure", (top("做个提示框").find(s => s.id === "intent:callout")?.sure ?? 50) >= 50, true);

{
  // Changing a number inside a whole formula (user, 2026-12-14): "\frac{3}{2│}\,p…" must not get the rest of a
  // formula you wrote before put in the middle (it showed twice, and its preview turned red)
  const f = "T_e = \\frac{3}{2}\\,p\\left(\\psi_d i_q - \\psi_q i_d\\right)";
  const notes = fakeApp([`转矩\n$$\n${f}\n$$\n`]);
  const at = (before: string, after: string) => notes.service.candidates({ textBefore: before, lineBefore: before.split("\n").pop()!, lineAfter: after, nextLine: "$$", pos: before.length, scene: "" }).map(s => s.id);
  eq("inside a formula: no old formula put in the middle", at("$$\nT_e = \\frac{3}{2", "}\\,p\\left(\\psi_d i_q - \\psi_q i_d\\right)").includes("learned-math"), false);
  eq("at the end of a formula: the old one still comes", at("$$\nT_e = \\frac{3}{2", "").includes("learned-math"), true);
  eq("only closing brackets after: it still comes", at("$T_e = \\frac{3}{2", "}$").includes("learned-math"), true);
}

// Full-width and half-width mixed (user review, 0.5.0): "3平方＋4平方" was wrapped only from 4平方
{
  const at = (s: string) => { const r = plainMath(s); return r ? [s.slice(r.start), r.tex] : null; };
  eq("width: ３平方＋４平方 whole", at("得到３平方＋４平方"), ["３平方＋４平方", "3^{2}+4^{2}"]);
  eq("width: 3平方＋4平方 whole (not only 4平方)", at("得到3平方＋4平方"), ["3平方＋4平方", "3^{2}+4^{2}"]);
  eq("width: x的平方＋2", at("x的平方＋2")?.[1], "x^{2}+2");
  eq("width: 根号２, １／２, 3×4", [at("根号２")?.[1], at("１／２")?.[1], at("3×4")?.[1]], ["\\sqrt{2}", "1/2", "3 \\times 4"]);
  eq("width: a full-width comma still ends the phrase", at("三十除以12，除以16乘以300"), null);
}
