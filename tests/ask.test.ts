// ";;request" + Tab: the editor as an input box (services/ask.ts).
import { eq } from "./harness";
import { addRule, askItems, askPrompt, askedOn, bareItems, bareOn, changeIn, continuePrompt, countChars, followPrompt, lineFormulaItems, lineSpokenItems, placeOf, readAskAnswer, rewritePrompt, ruleIn, selectionItems, startsRequest, tooLongItems, tooLongOn } from "../src/services/ask";
import { AiMemory, basisOf } from "../src/learning/ai-memory";
import { fakeApp } from "./fake-app";
import { migrateSettings, triggerProblem } from "../src/settings/settings";

eq("asked: request after ;;", askedOn("能量 ;;三阶矩阵", ";;"), { start: 3, request: "三阶矩阵", deep: false });
eq("asked: nothing yet after ;;", askedOn(";;", ";;"), null);
eq("asked: ；； from a Chinese input method works too", askedOn("；；三阶矩阵", ";;"), { start: 0, request: "三阶矩阵", deep: false });
eq("asked: custom trigger", askedOn("//表格", "//")?.request, "表格");
eq("rule: 以后…", ruleIn("以后电角度用 θ"), "电角度用 θ");
eq("rule: from now on…", ruleIn("from now on write vectors in bold"), "write vectors in bold");
eq("rule: an ordinary request is not a rule", ruleIn("三阶矩阵"), null);
eq("rules: newest last, no duplicates", addRule(["a", "b"], "a"), ["b", "a"]);
{
  const p = askPrompt("对上式求导", "前文 $y=x^2$", false, ["电角度用 θ"]);
  eq("prompt: rules and the text before go along when needed", [p.includes("- 电角度用 θ"), p.includes("$y=x^2$")], [true, true]);
  eq("prompt: words are allowed now, chat is not", [/translate, polish, a short summary/.test(p), /Do not translate/.test(p), /No greeting/.test(p)], [true, false, true]);
  eq("prompt: only the last lines go along", askPrompt("翻译这段", "远".repeat(5000) + "近处", false, []).split("远").length - 1 < 1500, true);
  // user 12-29: no list of words decides any more whether the note is needed
  for (const r of ["项目计划表", "求三组的平均值", "把这些数据做成表格", "写出它的导数", "make a table of the three runs"]) eq(`prompt: the text before always goes along (${r})`, askPrompt(r, "text before", false, []).includes("text before"), true);
  eq("prompt: AI is told to leave it aside when the request is about something else, and that it is not the whole note", [/something else, leave it aside/.test(askPrompt("a", "b", false, [])), /not the whole note/.test(askPrompt("a", "b", false, [])), /leave it aside/.test(askPrompt("a", " \n", false, []))], [true, true, false]);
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
  const at = (r: string, goesWith: string) => askItems({ start: 0, request: r }, 0, r.length + 2, { words: {}, memory, aiOn: true, goesWith: () => goesWith })[0].id;
  memory.remember("ask", "求三组的平均值", "12.3 g", "", undefined, basisOf("甲：12.1 g、12.3 g、12.5 g"));
  eq("taken before: only where the same text stands before it", [at("求三组的平均值", "甲：12.1 g、12.3 g、12.5 g\n"), at("求三组的平均值", "乙：1 g、2 g、3 g"), at("求三组的平均值", "")], ["remembered-ask", "ask", "ask"]);
  memory.remember("ask", "求三组的平均值", "2 g", "", undefined, basisOf("乙：1 g、2 g、3 g"));
  eq("taken before: one for each text, neither pushes the other out", [memory.find("ask", "求三组的平均值", basisOf("甲：12.1 g、12.3 g、12.5 g"))?.tex, memory.find("ask", "求三组的平均值", basisOf("乙：1 g、2 g、3 g"))?.tex], ["12.3 g", "2 g"]);
  eq("one kept before 12-29 (what it was sent with is not known) comes back only where there is no text", [at("项目计划表", ""), at("项目计划表", "别的笔记")], ["remembered-ask", "ask"]);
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
  eq(";; name: hint says it costs nothing and that ;; is not needed", top(";;克拉克变换")?.hint.startsWith("克拉克变换（本地公式库，不花额度）· 下次不用 ;;"), true);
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
  eq("deep prompt: the note around the place, capped on both sides; the rules go along", [p.includes("⟨HERE⟩后文"), p.includes("前文"), p.length < 15600, p.includes("电角度用 θ"), p.endsWith("Request: 证明它收敛")], [true, false, true, true, true]);
  eq("deep prompt: asks for sentences and paragraphs that can be kept on their own (not inside a formula)", [p.includes("read well on its own"), deepPrompt("化简", "$a", "$", true, []).includes("read well on its own")], [true, false]);
  eq("deep prompt: inside a formula → LaTeX only", deepPrompt("化简", "$a", "$", true, []).includes("no $ signs"), true);
}

// ---- 0.5.0, part two: ";;" alone, changes to an answer, selected text ----------------------------------------------
eq("bare: ;; alone", [bareOn(";;", ";;"), bareOn("正文;;", ";;"), bareOn("；；", ";;"), bareOn(";; ", ";;")], [{ start: 0, deep: false }, { start: 2, deep: false }, { start: 0, deep: false }, { start: 0, deep: false }]);
eq("bare: ;;; alone is the deep one", [bareOn(";;;", ";;"), bareOn("正文；；；", ";;")], [{ start: 0, deep: true }, { start: 2, deep: true }]);
eq("bare: not once something is asked, not without a trigger", [bareOn(";;表格", ";;"), bareOn("正文", ";;"), bareOn(";", ";;")], [null, null, null]);
eq("place: empty spot / after text / under text / in a formula", [
  placeOf("", "", 0, false), placeOf("# 标题\n\n", "", 0, false), placeOf("圆形的面积", "圆形的面积", 5, false), placeOf("第一段\n", "", 0, false), placeOf("- ", "- ", 2, false), placeOf("$a", "$a", 2, true),
], ["blank", "blank", "prose", "prose", "prose", "math"]);
{
  const ids = (deep: boolean, place: "blank" | "prose" | "math", aiOn = true) => bareItems(deep, place, 0, 2, aiOn).map(s => s.id + ":" + s.hint.slice(0, 4));
  eq("bare hint: empty spot says describe", ids(false, "blank"), ["ask-here:描述你想"]);
  eq("bare hint: after text Tab goes on", ids(false, "prose"), ["ask-go:按 Ta"]);
  eq("bare hint: after text without AI it says AI is off", ids(false, "prose", false), ["ask-off:AI 还"]);
  eq("bare hint: in a formula", ids(false, "math"), ["ask-here:描述你想"]);
  eq("bare hint: in a formula it is about the formula", bareItems(false, "math", 0, 2, true)[0].hint.includes("公式"), true);
  eq("bare hint: ;;; deep, and AI off says so", [ids(true, "blank")[0], ids(true, "prose", false)[0].split(":")[0]], ["ask-here:讨论问题", "ask-off"]);
  eq("bare hints never fade and put nothing in", bareItems(false, "prose", 0, 2, true).map(s => [s.keepHint, s.insert]), [[true, ""]]);
}
eq("starts a request: the trigger or its first sign", [startsRequest(";", ";;"), startsRequest("；", ";;"), startsRequest(";；", ";;"), startsRequest(";;换", ";;"), startsRequest(";;;", ";;"), startsRequest("abc", ";;"), startsRequest(";a", ";;"), startsRequest("", ";;")], [true, true, true, true, true, false, false, false]);
eq("starts a request: custom trigger", [startsRequest("/", "//"), startsRequest("//x", "//"), startsRequest(";;", "//")], [true, true, false]);
eq("change asked: ;;换成标幺值 / ;;;为什么 / only the trigger / not one", [changeIn(";;换成标幺值", ";;"), changeIn("；；；为什么", ";;"), changeIn(";;", ";;"), changeIn(";", ";;"), changeIn("abc", ";;")],
  [{ request: "换成标幺值", deep: false }, { request: "为什么", deep: true }, { request: "", deep: false }, null, null]);
eq("count: spaces and line breaks are not counted", countChars("你 好\nab"), 4);
{
  const items = (request: string, deep: boolean, aiOn = true) => selectionItems({ request, deep }, 326, 10, 20, aiOn)[0];
  eq("selection: only the trigger → says what to do, with the count", [items("", false).id, items("", false).hint.includes("326"), items("", true).hint.startsWith("讨论选中")], ["ask-here", true, true]);
  eq("selection: a request → Tab sends (quick may go by itself, deep only by Tab)", [items("翻译成英文", false).id, items("为什么", true).id], ["ask", "ask-deep"]);
  eq("selection: AI off", items("翻译", false, false).id, "ask-off");
}
{
  const c = continuePrompt("远".repeat(5000) + "近处的话", "后面" + "尾".repeat(2000), ["电角度用 θ"]);
  eq("continue: only the last lines, the place marked, rules along", [c.includes("近处的话⟨HERE⟩后面"), c.split("远").length - 1 < 1500, c.includes("- 电角度用 θ")], [true, true, true]);
  const r = followPrompt({ request: "换成标幺值", deep: false, math: false }, ["术语不翻"]);
  eq("follow-up: one prompt for a question and for a change; AI tells which", [/answer only that/.test(r), /new version of that answer in full/.test(r), /not clear which, answer the question/.test(r), r.endsWith("Request: 换成标幺值"), r.includes("- 术语不翻")], [true, true, true, true, true]);
  eq("follow-up (quick): no part of the note unless it is handed over", [r.includes("⟨HERE⟩"), followPrompt({ request: "x", deep: false, math: false, before: "前文", after: "后文" }, []).includes("前文⟨HERE⟩后文")], [false, true]);
  const d = followPrompt({ request: "详细解释", deep: true, math: false, before: "整篇笔记", after: "后文", selected: "选中的字", quote: "指着的那句" }, []);
  eq("follow-up (deep): the note around, the selected text and the part pointed at go along; how hard it thinks is no matter of words", [d.includes("整篇笔记⟨HERE⟩后文"), !/check every step/.test(d), d.includes('"""选中的字"""'), d.includes('"""指着的那句"""')], [true, true, true, true]);
  const w = rewritePrompt({ request: "翻译成英文", text: "今天天气很好", deep: false, math: false, before: "别的段落" }, "text", ["术语不翻"]);
  eq("rewrite: only the selection goes along", [w.includes('"""今天天气很好"""'), w.includes("翻译成英文"), w.includes("别的段落"), w.includes("- 术语不翻")], [true, true, false, true]);
  eq("rewrite: in a formula → LaTeX only; in a table → rows", [/no \$ signs/.test(rewritePrompt({ request: "化简", text: "a+a", deep: false, math: true }, "math", [])), /table rows/.test(rewritePrompt({ request: "x", text: "| a |", deep: false, math: false }, "table", []))], [true, true]);
}

// Your own punctuation is never taken for a request (user review, 0.5.0)
{
  eq("trigger: an address is not a request", [askedOn("见 https://example.com", "@@"), askedOn("http:;;x", ";;")], [null, null]);
  eq("trigger: after words it still is", askedOn("读书笔记;;翻译", ";;")?.request, "翻译");
  for (const t of ["。。", "..", "!!", "--", "//", "……", "，，", "?!"]) eq(`trigger: ${t} is refused (it is ordinary punctuation)`, triggerProblem(t) !== null, true);
  for (const t of [";;", "@@", "；；", "\\ai", "%%", ">>"]) eq(`trigger: ${t} is fine`, triggerProblem(t), null);
  eq("trigger: one sign or a space is refused", [triggerProblem(";") !== null, triggerProblem("; ;") !== null], [true, true]);
  const s = migrateSettings({ askTrigger: ".." });
  eq("trigger: a punctuation trigger saved before goes back to ;;", s.askTrigger, ";;");
}

// Round 5 (user 12-19): one reading for mixed signs, no trigger in inline code or an address, a too-long request says so
{
  eq("mixed: ;； and ；; are the trigger", [askedOn(";；三阶矩阵", ";;")?.request, askedOn("；;三阶矩阵", ";;")?.request], ["三阶矩阵", "三阶矩阵"]);
  eq("mixed: ;;； is the deep one, nothing of it in the request", [askedOn(";;；为什么", ";;")?.deep, askedOn(";;；为什么", ";;")?.request, askedOn("正文;；;为什么", ";;")?.start], [true, "为什么", 2]);
  eq("mixed: change on an answer reads the same", [changeIn(";；换成表格", ";;"), changeIn(";;；为什么", ";;")], [{ request: "换成表格", deep: false }, { request: "为什么", deep: true }]);
  eq("inline code: no trigger inside", [askedOn("`a;;b` 继续", ";;"), askedOn("看 `x;;y", ";;"), bareOn("`;;", ";;")], [null, null, null]);
  eq("inline code: after a closed one it works", askedOn("`a` 之后 ;;表格", ";;")?.request, "表格");
  eq("address: no trigger inside", [askedOn("https://example.com/a;;b", ";;"), askedOn("见 www.example.com/x;;y", ";;")], [null, null]);
  eq("address: after it, with a space, it works", askedOn("https://example.com ;;总结", ";;")?.request, "总结");
  const long = ";;" + "很长的问题".repeat(500);
  eq("too long: no request, but said", [askedOn(long, ";;"), tooLongOn(long, ";;"), tooLongOn(";" + long, ";;")?.deep], [null, { max: 120, deep: false }, true]);
  eq("too long: a normal one is not", [tooLongOn(";;三阶矩阵", ";;"), tooLongOn(";;", ";;")], [null, null]);
  eq("too long: the hint says what to do, Tab sends nothing", [tooLongItems({ max: 120, deep: false }, 5, 5)[0].hint.includes(";;;"), tooLongItems({ max: 120, deep: false }, 5, 5)[0].insert], [true, ""]);
}
{
  // ";;" means AI: with AI off it says so at once; local results say ;; was not needed
  eq("AI off: bare ;; says so and where", [bareItems(false, "blank", 0, 2, false)[0].id, bareItems(false, "blank", 0, 2, false)[0].hint.includes("Tab")], ["ask-off", true]);
  eq("AI off: bare ;;; too", bareItems(true, "blank", 0, 3, false)[0].id, "ask-off");
  const opts = { words: {}, memory: new AiMemory([]), aiOn: false, ownLine: true, inMath: false };
  eq(";;求根公式: local, with 'no ;; next time'", [askItems({ start: 0, request: "求根公式" }, 0, 6, opts)[0].id, askItems({ start: 0, request: "求根公式" }, 0, 6, opts)[0].hint.includes("不用 ;;")], ["named-formula", true]);
  eq("whole line = a formula name: the formula, no ;;", [lineFormulaItems("求根公式", "", 4)[0]?.insert.includes("\\sqrt"), lineFormulaItems("求根公式", "", 4)[0]?.from], [true, 0]);
  eq("formula name in a sentence / with text after / too short: quiet", [lineFormulaItems("我觉得求根公式", "", 7).length, lineFormulaItems("求根公式", "很好", 4).length], [0, 0]);
}
{
  const { localThisWeek } = await import("../src/ai/usage");
  const d = (day: string, accepted: number, acceptedAi: number) => ({ day, accepted, acceptedAi, requests: 0 });
  eq("local this week: last 7 days, AI ones left out", localThisWeek([d("2026-12-01", 9, 0), d("2026-12-14", 5, 1), d("2026-12-19", 3, 3)], new Date(2026, 11, 19)), 4);
}
{
  // What ;; did locally works without it, on a line of its own (user 12-19: ;; means AI)
  const app = fakeApp();
  const top = (line: string) => app.service.candidates({ textBefore: line, lineBefore: line, lineAfter: "", nextLine: null, pos: line.length, scene: "" })[0];
  eq("plain line: formula name / structure, no ;;", ["求根公式", "三阶矩阵", "3个待办"].map(l => top(l)?.id), ["named-formula", "intent:matrix", "intent:todo"]);
  eq("plain line: math in words becomes a fraction locally", ["x 的平方除以 2", "x squared over 2"].map(l => top(l)?.insert.includes("\\frac{x^{2}}{2}")), [true, true]);
  eq("plain line: a sentence stays quiet", [top("我觉得二分之一的人都来了"), top("三十除以12，")].map(x => x?.id ?? null), [null, null]);
  eq("spoken line: equation on its own line is a block", lineSpokenItems("a plus b equals c", "", 17)[0]?.insert, "$$\na + b = c\n$$");
}

// ---- as much as was said, and the answer first (user 12-29): asked of every AI in one sentence each, never by a list of words
{
  const { rewritePrompt, followPrompt, deepPrompt } = await import("../src/context/prompts"), { citeRules } = await import("../src/context/cite");
  const change = rewritePrompt({ request: "写正式一点", text: "没有那么苦", deep: false, math: false }, "text", []), go = (deep: boolean, selected?: string) => followPrompt({ request: "再短一点", deep, math: false, ...(selected ? { selected } : {}) }, []);
  eq("a change to your words claims just what they claim, also going on with it", [change, go(false, "没有那么苦"), go(false)].map(p => p.includes("claims just what the old one claims")), [true, true, false]);
  eq("what is taken from a text says as much as the text", [true, false].map(quick => citeRules([{ kind: "note", name: "n", path: "n.md", text: "x" }], { quick }).includes("as much as the words copied for it")), [true, true]);
  eq("a question: answered in the first sentence, no heading over a few paragraphs", [deepPrompt("为什么", "", "", false, [], ""), go(true)].map(p => [p.includes("in the first sentence"), p.includes("gets no heading at all")]), [[true, true], [true, true]]);
}
