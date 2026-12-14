// ";;request" + Tab: the editor as an input box (services/ask.ts).
import { eq } from "./harness";
import { addRule, askItems, askPrompt, askedOn, needsContext, readAskAnswer, refused, ruleIn } from "../src/services/ask";
import { AiMemory } from "../src/learning/ai-memory";
import { fakeApp } from "./fake-app";

eq("asked: request after ;;", askedOn("能量 ;;三阶矩阵", ";;"), { start: 3, request: "三阶矩阵" });
eq("asked: nothing yet after ;;", askedOn(";;", ";;"), null);
eq("asked: ；； from a Chinese input method works too", askedOn("；；三阶矩阵", ";;"), { start: 0, request: "三阶矩阵" });
eq("asked: custom trigger", askedOn("//表格", "//")?.request, "表格");
eq("rule: 以后…", ruleIn("以后电角度用 θ"), "电角度用 θ");
eq("rule: from now on…", ruleIn("from now on write vectors in bold"), "write vectors in bold");
eq("rule: an ordinary request is not a rule", ruleIn("三阶矩阵"), null);
eq("refused: translate / summarize", [refused("翻译成英文"), refused("summarize this"), refused("三阶矩阵")], [true, true, false]);
eq("context: 对上式求导 depends on the text", [needsContext("对上式求导"), needsContext("derivative of the formula above"), needsContext("项目计划表")], [true, true, false]);
eq("rules: newest last, no duplicates", addRule(["a", "b"], "a"), ["b", "a"]);
{
  const p = askPrompt("对上式求导", "前文 $y=x^2$", false, ["电角度用 θ"]);
  eq("prompt: rules and the text before go along when needed", [p.includes("- 电角度用 θ"), p.includes("$y=x^2$"), p.includes("Do not translate")], [true, true, true]);
  eq("prompt: the text before stays home when not needed", askPrompt("项目计划表", "secret text", false, []).includes("secret text"), false);
}
eq("answer: ```markdown wrapper removed", readAskAnswer("```markdown\n| a |\n```"), "| a |");
eq("answer: a mermaid block stays", readAskAnswer("```mermaid\ngraph LR\n```"), "```mermaid\ngraph LR\n```");
{
  const memory = new AiMemory([]);
  const items = (r: string, aiOn = true) => askItems({ start: 0, request: r }, 0, r.length + 2, { words: {}, memory, aiOn });
  eq("local first: ;;三阶矩阵 needs no AI", items("三阶矩阵")[0].id, "intent:matrix");
  eq("local answer replaces the whole ;;request", [items("表格三行五列")[0].from, items("表格三行五列")[0].pos], [0, 8]);
  eq("unknown: Tab asks AI", items("项目计划表")[0].id, "ask");
  eq("a topic wants content: AI first, the empty list next", items("给我一个学习计划").map(x => x.id).slice(0, 2), ["ask", "intent:todo"]);
  eq("a topic, AI off: the empty list", items("给我一个学习计划", false)[0].id, "intent:todo");
  eq("no topic: the structure right away", [items("待办")[0].id, items("3个待办")[0].id, items("3x5表格")[0].id, items("代办清单")[0].id], ["intent:todo", "intent:todo", "intent:table", "intent:todo"]);
  eq("no topic in English either", [items("3x3 matrix")[0].id, items("todo list")[0].id, items("study plan")[0].id], ["intent:matrix", "intent:todo", "ask"]);
  eq("unknown and AI off: says so", items("项目计划表", false)[0].id, "ask-off");
  eq("rule: Tab keeps it", items("以后电角度用 θ")[0].id, "ask-rule");
  eq("translate: says no", items("翻译成英文")[0].id, "ask-no");
  memory.remember("ask", "项目计划表", "| 阶段 | 时间 |\n| --- | --- |", "");
  eq("taken before: from memory, no AI", items("项目计划表")[0].id, "remembered-ask");
  memory.remember("ask", "画出 y=x+1 的图像", "```mermaid\nA\n```", "");
  eq("math in the request: y=x-1 is not y=x+1", items("画出 y=x-1 的图像")[0].id, "ask");
  eq("math in the request: the same one is remembered", items("画出 y=x+1 的图像")[0].id, "remembered-ask");
  memory.remember("ask", "1.5x 的图像", "a", "");
  memory.remember("ask", "x-y 的图像", "b", "");
  memory.remember("ask", "(x+1)^2 展开写", "c", "");
  eq("math in the request: letter for letter", [items("15x 的图像")[0].id, items("xy 的图像")[0].id, items("x+1^2 展开写")[0].id, items("(x+1)^2 展开写")[0].id], ["ask", "ask", "ask", "remembered-ask"]);
  eq("about the text above: never from memory", (memory.remember("ask", "对上式求导", "x", ""), items("对上式求导")[0].id), "ask");
}
{
  const app = fakeApp();
  const t = "能量\n;;三阶矩阵";
  const s = app.service.candidates({ textBefore: t, lineBefore: ";;三阶矩阵", lineAfter: "", nextLine: null, pos: t.length, scene: "" })[0];
  eq("pipeline: ;;三阶矩阵 → matrix in place of the request", [s.id, s.from], ["intent:matrix", 3]);
}
eq("asked: a space after ;; is the same request", askedOn(";; dq方程", ";;")?.request, "dq方程");

// User test (0.4.2): after a while a ";;" line showed nothing at all. Its "Tab lets AI write it" hint was counted as a
// tip on every keystroke and faded for good after ~24 keystrokes, and Esc could mute it. It is the box's only answer.
{
  const app = fakeApp();
  (app.service as unknown as { d: { aiAskOn: () => boolean } }).d.aiAskOn = () => true;
  const hintAt = (line: string) => { const s = app.service.candidates({ textBefore: line, lineBefore: line, lineAfter: "", nextLine: null, pos: line.length, scene: "" })[0]; return s ? app.service.shown(s).hint : null; };
  const request = ";;帮我写傅里叶变换 和拉普拉斯变换的对照表";
  let last: (string | null)[] = [];
  for (let round = 0; round < 6; round++) { last = []; for (let i = 3; i <= request.length; i++) last.push(hintAt(request.slice(0, i))); }
  eq(";; hint: still there after many requests, also after a space", last.every(h => !!h), true);
  eq(";; hint: going back (Backspace) shows it again", hintAt(";;帮我写傅里叶"), "按 Tab 让 AI 写（停一下它也会自己写）");
  app.settings.showHints = false;
  eq(";; hint: shown even with tips turned off (it is not a tip)", hintAt(";;帮我写傅里叶"), "按 Tab 让 AI 写（停一下它也会自己写）");
  eq(";; hint: never counted toward fading", app.settings.learned.ask ?? 0, 0);
}

// ";;" + a formula's name → the formula from the local list (no AI): its own line → a $$ block, in a sentence → $…$
{
  const app = fakeApp();
  (app.service as unknown as { d: { aiAskOn: () => boolean } }).d.aiAskOn = () => true;
  const top = (line: string, after = "") => app.service.candidates({ textBefore: line, lineBefore: line, lineAfter: after, nextLine: null, pos: line.length, scene: "" })[0];
  const own = top(";;帕克变换");
  eq(";; name: own line → $$ block from the local list", [own?.id, own?.insert.startsWith("$$\n\\begin{bmatrix} i_d"), own?.insert.endsWith("\n$$")], ["named-formula", true, true]);
  eq(";; name: in a sentence → inline", top("所以 ;;欧姆定律")?.insert, "$V = IR$");
  eq(";; name: hint says it costs nothing", top(";;克拉克变换")?.hint, "克拉克变换（本地公式库，不花额度）");
  eq(";; name: not a known name → AI", top(";;帕克变换和克拉克变换的区别")?.id, "ask");
}
