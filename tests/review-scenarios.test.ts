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
