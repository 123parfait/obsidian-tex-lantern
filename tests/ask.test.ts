// ";;request" + Tab: the editor as an input box (services/ask.ts).
import { eq } from "./harness";
import { addRule, askItems, askPrompt, askedOn, bareItems, bareOn, changeIn, continuePrompt, countChars, followPrompt, needsContext, placeOf, readAskAnswer, rewritePrompt, ruleIn, selectionItems, startsRequest } from "../src/services/ask";
import { AiMemory } from "../src/learning/ai-memory";
import { fakeApp } from "./fake-app";
import { migrateSettings, triggerProblem } from "../src/settings/settings";

eq("asked: request after ;;", askedOn("能量 ;;三阶矩阵", ";;"), { start: 3, request: "三阶矩阵", deep: false });
eq("asked: nothing yet after ;;", askedOn(";;", ";;"), null);
eq("asked: ；； from a Chinese input method works too", askedOn("；；三阶矩阵", ";;"), { start: 0, request: "三阶矩阵", deep: false });
eq("asked: custom trigger", askedOn("//表格", "//")?.request, "表格");
eq("rule: 以后…", ruleIn("以后电角度用 θ"), "电角度用 θ");
eq("rule: from now on…", ruleIn("from now on write vectors in bold"), "write vectors in bold");
eq("rule: an ordinary request is not a rule", ruleIn("三阶矩阵"), null);
eq("context: words about the text need it too (0.5.0: ;; may translate, polish, sum up, go on)", [needsContext("翻译成英文"), needsContext("summarize this"), needsContext("润色这段"), needsContext("续写"), needsContext("三阶矩阵")], [true, true, true, true, false]);
eq("context: 对上式求导 depends on the text", [needsContext("对上式求导"), needsContext("derivative of the formula above"), needsContext("项目计划表")], [true, true, false]);
eq("rules: newest last, no duplicates", addRule(["a", "b"], "a"), ["b", "a"]);
{
  const p = askPrompt("对上式求导", "前文 $y=x^2$", false, ["电角度用 θ"]);
  eq("prompt: rules and the text before go along when needed", [p.includes("- 电角度用 θ"), p.includes("$y=x^2$")], [true, true]);
  eq("prompt: words are allowed now, chat is not", [/translate, polish, a short summary/.test(p), /Do not translate/.test(p), /No greeting/.test(p)], [true, false, true]);
  eq("prompt: only the last lines go along", askPrompt("翻译这段", "远".repeat(5000) + "近处", false, []).length < 3300, true);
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
  eq("translate: AI is asked (no more \"structure only\")", [items("翻译成英文")[0].id, items("翻译成英文", false)[0].id], ["ask", "ask-off"]);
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
  eq(";; hint: going back (Backspace) shows it again", hintAt(";;帮我写傅里叶"), "按 Tab 让 AI 写");
  app.settings.showHints = false;
  eq(";; hint: shown even with tips turned off (it is not a tip)", hintAt(";;帮我写傅里叶"), "按 Tab 让 AI 写");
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

// 0.5.0: three signs = a deep request (AI thinks it through). Same parser, one more sign in front
{
  const { askedOn: on, deepPrompt, askItems: items } = await import("../src/services/ask");
  eq("deep: ;;; and what is asked", on(";;;分析收敛条件", ";;"), { start: 0, request: "分析收敛条件", deep: true });
  eq("deep: after text, with a space", on("见下 ;;; 详细推导", ";;"), { start: 3, request: "详细推导", deep: true });
  eq("deep: full-width signs from a Chinese input method", [on("；；；证明它", ";;")?.deep, on("；；；证明它", ";;")?.start, on("；；证明它", ";;")?.deep], [true, 0, false]);
  eq("deep: a trigger of your own gets its last sign once more", [on("///证明它", "//")?.deep, on("//证明它", "//")?.deep], [true, false]);
  eq("deep: the signs alone ask nothing yet", on(";;;", ";;"), null);
  eq("deep: a long question is fine, a quick request stays short", [on(";;;" + "问".repeat(200), ";;")?.deep, on(";;" + "问".repeat(200), ";;")], [true, null]);
  const mem = { find: () => null } as never;
  const it = items({ start: 0, request: "三阶矩阵", deep: true }, 0, 7, { words: {}, memory: mem, aiOn: true });
  eq("deep: nothing local answers it; the hint says what Tab does and that it costs more", [it.map(x => x.id), /Tab/.test(it[0].hint), /额度/.test(it[0].hint), it[0].keepHint], [["ask-deep"], true, true, true]);
  eq("deep: AI off → says so", items({ start: 0, request: "证明它", deep: true }, 0, 6, { words: {}, memory: mem, aiOn: false }).map(x => x.id), ["ask-off"]);
  const p = deepPrompt("证明它收敛", "前文" + "x".repeat(20000), "后文" + "y".repeat(20000), false, ["电角度用 θ"], "");
  eq("deep prompt: the note around the place, capped on both sides; the rules go along", [p.includes("⟨HERE⟩后文"), p.includes("前文"), p.length < 13800, p.includes("电角度用 θ"), p.endsWith("Request: 证明它收敛")], [true, false, true, true, true]);
  eq("deep prompt: asks for sentences and paragraphs that can be kept on their own (not inside a formula)", [p.includes("read well on its own"), deepPrompt("化简", "$a", "$", true, []).includes("read well on its own")], [true, false]);
  eq("deep prompt: inside a formula → LaTeX only", deepPrompt("化简", "$a", "$", true, []).includes("no $ signs"), true);
}

// ---- 0.5.0, part two: ";;" alone, changes to an answer, selected text ----------------------------------------------
eq("bare: ;; alone", [bareOn(";;", ";;"), bareOn("正文;;", ";;"), bareOn("；；", ";;"), bareOn(";; ", ";;")], [{ start: 0, deep: false }, { start: 2, deep: false }, { start: 0, deep: false }, { start: 0, deep: false }]);
eq("bare: ;;; alone is the deep one", [bareOn(";;;", ";;"), bareOn("正文；；；", ";;")], [{ start: 0, deep: true }, { start: 2, deep: true }]);
eq("bare: not once something is asked, not without a trigger", [bareOn(";;表格", ";;"), bareOn("正文", ";;"), bareOn(";", ";;")], [null, null, null]);
eq("place: empty spot / after text / under text / in a formula", [
  placeOf("", "", 0, false), placeOf("# 标题\n\n", "", 0, false), placeOf("电机的转矩", "电机的转矩", 5, false), placeOf("第一段\n", "", 0, false), placeOf("- ", "- ", 2, false), placeOf("$a", "$a", 2, true),
], ["blank", "blank", "prose", "prose", "prose", "math"]);
{
  const ids = (deep: boolean, place: "blank" | "prose" | "math", aiOn = true) => bareItems(deep, place, 0, 2, aiOn).map(s => s.id + ":" + s.hint.slice(0, 4));
  eq("bare hint: empty spot says describe", ids(false, "blank"), ["ask-here:描述你想"]);
  eq("bare hint: after text Tab goes on", ids(false, "prose"), ["ask-go:按 Ta"]);
  eq("bare hint: after text without AI nothing to send", ids(false, "prose", false), ["ask-here:描述你想"]);
  eq("bare hint: in a formula", ids(false, "math"), ["ask-here:描述你想"]);
  eq("bare hint: in a formula it is about the formula", bareItems(false, "math", 0, 2, true)[0].hint.includes("公式"), true);
  eq("bare hint: ;;; deep, and AI off says so", [ids(true, "blank")[0], ids(true, "prose", false)[0].split(":")[0]], ["ask-here:深度分析", "ask-off"]);
  eq("bare hints never fade and put nothing in", bareItems(false, "prose", 0, 2, true).map(s => [s.keepHint, s.insert]), [[true, ""]]);
}
eq("starts a request: the trigger or its first sign", [startsRequest(";", ";;"), startsRequest("；", ";;"), startsRequest(";；", ";;"), startsRequest(";;换", ";;"), startsRequest(";;;", ";;"), startsRequest("abc", ";;"), startsRequest(";a", ";;"), startsRequest("", ";;")], [true, true, true, true, true, false, false, false]);
eq("starts a request: custom trigger", [startsRequest("/", "//"), startsRequest("//x", "//"), startsRequest(";;", "//")], [true, true, false]);
eq("change asked: ;;换成标幺值 / ;;;为什么 / only the trigger / not one", [changeIn(";;换成标幺值", ";;"), changeIn("；；；为什么", ";;"), changeIn(";;", ";;"), changeIn(";", ";;"), changeIn("abc", ";;")],
  [{ request: "换成标幺值", deep: false }, { request: "为什么", deep: true }, { request: "", deep: false }, null, null]);
eq("count: spaces and line breaks are not counted", countChars("你 好\nab"), 4);
{
  const items = (request: string, deep: boolean, aiOn = true) => selectionItems({ request, deep }, 326, 10, 20, aiOn)[0];
  eq("selection: only the trigger → says what to do, with the count", [items("", false).id, items("", false).hint.includes("326"), items("", true).hint.startsWith("深度分析")], ["ask-here", true, true]);
  eq("selection: a request → Tab sends (quick may go by itself, deep only by Tab)", [items("翻译成英文", false).id, items("为什么", true).id], ["ask", "ask-deep"]);
  eq("selection: AI off", items("翻译", false, false).id, "ask-off");
}
{
  const c = continuePrompt("远".repeat(5000) + "近处的话", "后面" + "尾".repeat(2000), ["电角度用 θ"]);
  eq("continue: only the last lines, the place marked, rules along", [c.includes("近处的话⟨HERE⟩后面"), c.length < 3200, c.includes("- 电角度用 θ")], [true, true, true]);
  const r = followPrompt({ request: "换成标幺值", deep: false, math: false }, ["术语不翻"]);
  eq("follow-up: one prompt for a question and for a change; AI tells which", [/answer only that/.test(r), /new version of that answer in full/.test(r), /not clear which, answer the question/.test(r), r.endsWith("Request: 换成标幺值"), r.includes("- 术语不翻")], [true, true, true, true, true]);
  eq("follow-up (quick): no part of the note unless it is handed over", [r.includes("⟨HERE⟩"), followPrompt({ request: "x", deep: false, math: false, before: "前文", after: "后文" }, []).includes("前文⟨HERE⟩后文")], [false, true]);
  const d = followPrompt({ request: "详细解释", deep: true, math: false, before: "整篇笔记", after: "后文", selected: "选中的字", quote: "指着的那句" }, []);
  eq("follow-up (deep): the note around, the selected text and the part pointed at go along, and it thinks", [d.includes("整篇笔记⟨HERE⟩后文"), /Think it through/.test(d), d.includes('"""选中的字"""'), d.includes('"""指着的那句"""')], [true, true, true, true]);
  const w = rewritePrompt({ request: "翻译成英文", text: "今天天气很好", deep: false, math: false, before: "别的段落" }, "text", ["术语不翻"]);
  eq("rewrite: only the selection goes along", [w.includes('"""今天天气很好"""'), w.includes("翻译成英文"), w.includes("别的段落"), w.includes("- 术语不翻")], [true, true, false, true]);
  eq("rewrite: in a formula → LaTeX only; in a table → rows", [/no \$ signs/.test(rewritePrompt({ request: "化简", text: "a+a", deep: false, math: true }, "math", [])), /table rows/.test(rewritePrompt({ request: "x", text: "| a |", deep: false, math: false }, "table", []))], [true, true]);
}

// Your own punctuation is never taken for a request (user review, 0.5.0)
{
  eq("trigger: an address is not a request", [askedOn("见 https://example.com", "@@"), askedOn("http:;;x", ";;")], [null, null]);
  eq("trigger: after words it still is", askedOn("电机控制;;翻译", ";;")?.request, "翻译");
  for (const t of ["。。", "..", "!!", "--", "//", "……", "，，", "?!"]) eq(`trigger: ${t} is refused (it is ordinary punctuation)`, triggerProblem(t) !== null, true);
  for (const t of [";;", "@@", "；；", "\\ai", "%%", ">>"]) eq(`trigger: ${t} is fine`, triggerProblem(t), null);
  eq("trigger: one sign or a space is refused", [triggerProblem(";") !== null, triggerProblem("; ;") !== null], [true, true]);
  const s = migrateSettings({ askTrigger: ".." });
  eq("trigger: a punctuation trigger saved before goes back to ;;", s.askTrigger, ";;");
}
