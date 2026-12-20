// AI budget and usage: the programs' own token reports, today's numbers and the trend, the four modes, AI answers
// kept locally (similar words → same formula, zero tokens), and the settings text (requests first, estimates labeled).
import { eq } from "./harness";
import { UsageBook, acceptRate, claudeJson, claudeUsage, codexEvents, emptyUsage, localDay, localRate, readUsage, weeklyLocal } from "../src/ai/usage";
import { AiClient } from "../src/ai/client";
import { AiMemory, intentOf, similarity } from "../src/learning/ai-memory";
import { BUDGETS, aiAnswersShown, aiMay, capOf, migrateSettings } from "../src/settings/settings";
import { usageLines } from "../src/settings/usage-text";
import { setLang } from "../src/i18n";
import { fakeApp } from "./fake-app";
import type { TextAt } from "../src/services/suggestion-service";

setLang("zh");

// ── What Claude Code and Codex report ──
{
  // Claude Code result (stream-json "result" line, or the whole `--output-format json` reply)
  const result = { type: "result", subtype: "success", is_error: false, result: '{"tex":"x"}', total_cost_usd: 0.001,
    usage: { input_tokens: 12, output_tokens: 30, cache_read_input_tokens: 900, cache_creation_input_tokens: 100 } };
  eq("usage: Claude result tokens (cache read + write kept apart)", claudeUsage(result), { input: 12, output: 30, cache: 1000 });
  eq("usage: Claude json reply → text + tokens", claudeJson(JSON.stringify(result)), { text: '{"tex":"x"}', usage: { input: 12, output: 30, cache: 1000 }, error: false });
  eq("usage: plain text is not Claude json", claudeJson("OK"), null);
  eq("usage: no usage field → null", claudeUsage({ type: "result", result: "x" }), null);
  // Codex `exec --json`: cached input is inside input_tokens; usage comes in turn.completed
  const events = [
    '{"type":"thread.started","thread_id":"t"}',
    '{"type":"item.completed","item":{"id":"i0","type":"agent_message","text":"{\\"tex\\":\\"y\\"}"}}',
    '{"type":"turn.completed","usage":{"input_tokens":1500,"cached_input_tokens":1200,"output_tokens":40,"reasoning_output_tokens":10}}',
  ].join("\n");
  eq("usage: Codex events → text + tokens (cached split out)", codexEvents(events), { text: '{"tex":"y"}', usage: { input: 300, output: 40, cache: 1200 } });
  eq("usage: Codex without events → no report", codexEvents("plain answer").usage, null);
}

// ── Counting: requests first, failures and retries too, real tokens when reported, rough ones labeled ──
{
  const data = { aiUsage: emptyUsage(), aiDays: [] as { day: string; accepted: number; acceptedAi: number; requests: number }[] };
  let now = new Date(2026, 11, 14, 9, 0);
  const book = new UsageBook(() => data, () => {}, () => now);
  book.sent("formula", true); book.answered({ input: 10, output: 20, cache: 100 }, "p", "r");
  book.sent("manual", false); book.answered(null, "x".repeat(30), "y".repeat(30));
  book.sent("manual", false); book.sent("manual", false, true); book.failed();
  const u = book.today();
  eq("usage: requests incl. retry, auto, failed", [u.requests, u.auto, u.retries, u.failed], [4, 1, 1, 1]);
  eq("usage: real tokens and rough estimate kept apart", [u.measured, u.tokens, u.cacheTokens, u.rough], [1, 130, 100, 20]);
  eq("usage: per kind asked (a retry is not a second ask)", [u.kinds.formula.asked, u.kinds.manual.asked], [1, 2]);
  book.accepted("formula"); book.accepted(null); book.accepted(null); book.accepted(null);
  eq("usage: acceptance and local-solved", [acceptRate(book.today()), localRate(u.accepted, u.acceptedAi)], [1 / 3, 0.75]);
  book.notSent("manual", false);
  eq("usage: busy → count taken back", [book.today().requests, book.today().kinds.manual.asked], [3, 1]);
  // Next day: starts empty, yesterday goes into the trend
  now = new Date(2026, 11, 15, 8, 0);
  eq("usage: new local day starts empty", [book.today().requests, book.today().day], [0, "2026-12-15"]);
  eq("usage: yesterday kept for the trend", data.aiDays.map(d => [d.day, d.accepted, d.acceptedAi]), [["2026-12-14", 4, 1]]);
  eq("usage: local date, not UTC", localDay(new Date(2026, 0, 1, 0, 30)), "2026-01-01");
  // Old saved numbers: "tokens" was the rough estimate
  const old = readUsage({ day: "2026-12-13", requests: 5, tokens: 900 });
  eq("usage: old rough tokens move to the estimate", [old.requests, old.tokens, old.rough], [5, 0, 900]);
}
{
  // Weekly trend of the local-solved share (the design goal: less AI over time)
  const days = [
    { day: "2026-11-20", accepted: 10, acceptedAi: 6, requests: 8 },
    { day: "2026-12-01", accepted: 20, acceptedAi: 4, requests: 5 },
    { day: "2026-12-14", accepted: 50, acceptedAi: 5, requests: 6 },
  ];
  eq("usage: weekly local share, oldest first", weeklyLocal(days, 8, new Date(2026, 11, 14)).map(w => [w.label, Math.round(w.rate * 100)]), [["3", 40], ["1", 80], ["this", 90]]);
}
{
  // The client: counted before sending, tokens from the provider's report, failures counted
  const s = Object.assign(migrateSettings(null), { aiBackend: "claude" });
  const client = new AiClient(() => s);
  (client as unknown as { provider: () => unknown }).provider = () => ({
    ask: async (o: { prompt: string; onUsage?: (u: unknown) => void; onRetry?: () => void }) => {
      if (o.prompt === "fail") throw new Error("timeout");
      if (o.prompt === "retry") o.onRetry?.();
      o.onUsage?.({ input: 5, output: 7, cache: 0 });
      return "ok";
    },
  });
  await client.ask("hi", { kind: "formula", auto: true });
  await client.ask("retry");
  await client.ask("fail").catch(() => {});
  const u = s.aiUsage;
  eq("client: 4 requests (1 retry), 1 auto, 1 failed, real tokens", [u.requests, u.retries, u.auto, u.failed, u.tokens, u.rough], [4, 1, 1, 1, 24, 0]);
}

// ── Modes: what AI may do; consent always needed; the cap only limits automatic requests ──
{
  const s = migrateSettings(null);
  eq("budget: default is save quota", s.aiBudget, "save");
  eq("budget: caps 0/0/50/200", [BUDGETS.local.cap, BUDGETS.save.cap, BUDGETS.balanced.cap, BUDGETS.smart.cap], [0, 0, 50, 200]);
  s.aiBackend = "claude"; s.aiReady = true;
  eq("budget: no consent → nothing, in any mode", (["local", "save", "balanced", "smart"] as const).map(b => { s.aiBudget = b; return aiMay(s, "manual", 0) || aiMay(s, "formula", 0); }), [false, false, false, false]);
  s.aiConsent = true;
  const table = (["local", "save", "balanced", "smart"] as const).map(b => { s.aiBudget = b; return [aiMay(s, "manual", 0), aiMay(s, "formula", 0), aiMay(s, "prose", 0)]; });
  eq("budget: the user's table (manual / formula / prose)", table, [[false, false, false], [true, false, false], [true, true, false], [true, true, false]]);
  s.aiBudget = "balanced";
  eq("budget: the AI key is not limited by the cap", aiMay(s, "manual", 500), true);
  {
    // 0.5.1: the daily cap can be taken off (not the default); modes that send nothing by themselves stay that way
    s.aiBudget = "balanced";
    const capped = [aiMay(s, "formula", 49), aiMay(s, "formula", 50)];
    s.aiNoCap = true;
    const free = [aiMay(s, "formula", 50), aiMay(s, "formula", 5000), capOf(s)];
    s.aiBudget = "save";
    eq("budget: 'no daily cap' lifts the limit only where there is one", [capped, free, aiMay(s, "formula", 0), capOf(s), migrateSettings({ version: 5 }).aiNoCap, migrateSettings({ version: 5, aiNoCap: "yes" }).aiNoCap], [[true, false], [true, true, Infinity], false, 0, false, false]);
    eq("budget: the usage line says so", [usageLines(emptyUsage(), [], Infinity)[0].includes("每天不限"), usageLines(emptyUsage(), [], 50)[0].includes("每天上限 50")], [true, true]);
    s.aiNoCap = false; s.aiBudget = "balanced";
  }
  eq("budget: cached answers shown only in modes that use AI by itself", [aiAnswersShown(s), (s.aiBudget = "save", aiAnswersShown(s))], [true, false]);
  // Older data: "ask on a pause" on → AI first; anything else → save quota (never turned on by the update)
  eq("budget: update from 0.3.0 with pause on → smart", migrateSettings({ version: 4, aiAuto: true, aiConsent: true }).aiBudget, "smart");
  eq("budget: update from 0.3.0 otherwise → save", migrateSettings({ version: 4, aiFormula: true, aiConsent: true }).aiBudget, "save");
  eq("budget: old switches are dropped", "aiFormula" in migrateSettings({ version: 4, aiFormula: true }), false);
  eq("budget: consent kept by the update from 4", migrateSettings({ version: 4, aiConsent: true }).aiConsent, true);
}

// ── AI answers kept locally ──
{
  eq("memory: intent without lead words", [intentOf("由勾股定理可得"), intentOf("所以，三相交流电压公式为："), intentOf("According to Newton's second law, we have")], ["勾股定理", "三相交流电压", "Newton's second law"]);
  eq("memory: same thing said differently", ["三相电压", "三相交流电", "三相正弦电压"].map(q => similarity("三相交流电压公式", q) >= 0.6), [true, true, true]);
  eq("memory: different thing stays apart", ["三相电流", "单相电压有效值", "电压"].map(q => similarity("三相交流电压公式", q) >= 0.6), [false, false, false]);
  eq("memory: English words", [similarity("three-phase AC voltage formula", "three phase voltage") >= 0.6, similarity("three-phase AC voltage", "three phase current") >= 0.6], [true, false]);
  const m = new AiMemory([]);
  const tex = "\\begin{aligned}u_a&=U_m\\sin(\\omega t)\\end{aligned}";
  eq("memory: keeps an accepted answer", m.remember("formula", intentOf("三相交流电压公式"), tex, "三相电压", 1), true);
  eq("memory: similar words later find it", ["下面是三相电压", "三相交流电的", "由三相正弦电压可得"].map(q => m.find("formula", q)?.tex === tex), [true, true, true]);
  eq("memory: other words do not", [m.find("formula", "三相电流"), m.find("formula", "今天天气")], [null, null]);
  m.remember("formula", "三相交流电压", "u=new", "", 2);
  eq("memory: same request again replaces the answer", [m.list.length, m.find("formula", "三相电压")?.tex], [1, "u=new"]);
  eq("memory: too short to mean anything → not kept", m.remember("formula", "a", "x"), false);
  m.remember("rewrite", "三十除以12，除以16乘以300", "30\\div12\\div16\\times300");
  eq("memory: messy math only exact (numbers must match)", [!!m.find("rewrite", "三十除以12, 除以16乘以300"), !!m.find("rewrite", "三十除以12，除以16乘以301")], [true, false]);
  {
    // Math in the words: letter for letter (independent review: 1.5x≠15x, x-y≠xy, (x+1)^2≠x+1^2)
    const k = new AiMemory([]);
    for (const q of ["x+1 的图像", "1.5x 的图像", "x-y 的图像", "(x+1)^2 的展开"]) k.remember("formula", q, "tex:" + q);
    eq("memory: math kept apart", ["x-1 的图像", "15x 的图像", "xy 的图像", "x+1^2 的展开", "X+1 的图像"].map(q => k.find("formula", q)?.tex ?? null), [null, null, null, null, null]);
    eq("memory: the very same math is found", ["x+1 的图像", "1.5x 的图像", "x-y 的图像", "(x+1)^2 的展开"].map(q => k.find("formula", q)?.tex), ["tex:x+1 的图像", "tex:1.5x 的图像", "tex:x-y 的图像", "tex:(x+1)^2 的展开"]);
    eq("memory: words still match loosely", [similarity("three-phase AC voltage formula", "three phase voltage") >= 0.6], [true]);
  }
  for (let i = 0; i < 320; i++) m.remember("formula", "公式编号" + i + "号", "x");
  eq("memory: capped", m.list.length, 300);
}
{
  // Through the real pipeline: a kept answer is offered at $ with AI off, free; accepting the AI guess keeps it
  const at = (before: string): TextAt => ({ textBefore: before, lineBefore: before.split("\n").pop()!, lineAfter: "", nextLine: null, pos: before.length, scene: "" });
  const app = fakeApp();
  app.aiOn = true;
  app.ai.set("三相交流电压公式", { tex: "u_a=U_m\\sin(\\omega t)", name: "三相电压" });
  const guess = app.service.candidates(at("三相交流电压公式 $")).find(s => s.id === "ai-formula");
  eq("pipeline: AI guess carries what to keep", guess?.learnAs, { kind: "formula", intent: "三相交流电压公式", tex: "u_a=U_m\\sin(\\omega t)", name: "三相电压" });
  new AiMemory(app.habits.d.answers).remember("formula", guess!.learnAs!.intent, guess!.learnAs!.tex, guess!.learnAs!.name);
  app.aiOn = false;
  const later = app.service.candidates(at("接着写三相电压 $"));
  eq("pipeline: kept answer offered later, AI off", later[0]?.id, "remembered");
  eq("pipeline: …with the kept formula, free", [later[0]?.insert, /不花额度/.test(later[0]?.hint ?? "")], ["u_a=U_m\\sin(\\omega t)$§", true]);
  eq("pipeline: sure locally → AI need not be asked", [app.service.sureLocally("接着写三相电压"), app.service.sureLocally("由勾股定理可得"), app.service.sureLocally("今天天气")], ["memory", "local", null]);
  // Messy math taken before: offered again without AI
  new AiMemory(app.habits.d.answers).remember("rewrite", "三十除以12，除以16乘以300等于", "30\\div12\\div16\\times300=");
  eq("pipeline: same messy math again → kept rewrite", app.service.candidates(at("结果是三十除以12，除以16乘以300等于"))[0]?.id, "remembered-rewrite");
}

// ── The settings text ──
{
  const u = emptyUsage("2026-12-14");
  eq("text: nothing yet", usageLines(u, [], 0)[0], "请求：0 次（自己发的 0）");
  Object.assign(u, { requests: 32, auto: 12, failed: 1, measured: 30, tokens: 21450, cacheTokens: 15000, rough: 300, accepted: 400, acceptedAi: 36 });
  u.saved = { cache: 40, local: 30, memory: 16 };
  u.kinds = { formula: { asked: 12, accepted: 10 }, manual: { asked: 20, accepted: 26 } };
  const lines = usageLines(u, [], 50);
  eq("text: requests first, with the cap and failures", lines[0], "请求：32 次（自己发的 12 / 每天上限 50），失败 1");
  eq("text: real tokens say where they come from", /AI 自己报告的真实数字/.test(lines[1]), true);
  eq("text: estimate labeled as rough", /粗略估算/.test(lines[2]), true);
  eq("text: saved requests", lines[3], "省下的请求：86 次（问过的直接用 40 · 本地已有答案 30 · 以前收下的 AI 答案 16）");
  eq("text: acceptance never above 100%", /AI 接受率：100%/.test(lines.join("\n")), true);
  eq("text: local-solved", lines.some(l => l.startsWith("本地解决率：91%")), true);
  eq("text: says it cannot tell what is left", /不能用来推算订阅还剩多少额度/.test(lines[lines.length - 1]), true);
  eq("text: no answer times yet, no line", lines.some(l => l.startsWith("AI 回答用时")), false);
  const book = new UsageBook(() => ({ aiUsage: u, aiDays: [] }), () => {}, () => new Date(2026, 11, 14, 12));
  book.took(6200, false); book.took(1800, true); book.took(2000, true);
  eq("text: answer times (how long, warm or not)", usageLines(u, [], 50).find(l => l.startsWith("AI 回答用时")), "AI 回答用时：最近 3 次平均 3.3 秒（最快 1.8，最慢 6.2）；今天 2 次是已开着的 AI 直接答，1 次要先启动");
  setLang("en");
  eq("text: English, no Chinese", /[一-鿿]/.test(usageLines(u, [], 50).join("")), false);
  setLang("zh");
}
{
  // Only a $ typed: "write a formula" first; a formula from your notes is not pushed on you (it comes once you type a bit of it)
  const at = (before: string): TextAt => ({ textBefore: before, lineBefore: before.split("\n").pop()!, lineAfter: "", nextLine: null, pos: before.length, scene: "" });
  const app = fakeApp(["实验里的角度\n$\\beta_s,\\beta_r$\n"]);
  const bare = app.service.candidates(at("实验里的角度\n$")).map(x => x.id);
  eq("bare $: write-a-formula first, the old formula after it", [bare[0], bare.includes("learned-guess")], ["open-inline", true]);
  eq("bare $ after a named formula: that formula first", app.service.candidates(at("由勾股定理可得 $"))[0]?.id, "formula-guess");
  eq("typing a bit of an old formula: it comes back", app.service.candidates(at("角度 $\\beta_s"))[0]?.id, "learned-math");
}
