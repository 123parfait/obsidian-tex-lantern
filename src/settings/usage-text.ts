// Today's AI numbers as plain lines for the settings page. Requests are the main figure; tokens are the programs'
// own numbers, and anything estimated says so. Nothing here predicts how much of a subscription is left.
import { AI_KINDS, AiUsage, DayStat, ModeUse, acceptRate, localRate, weeklyLocal } from "../ai/usage";
import { T } from "../i18n";

const pct = (r: number) => Math.round(r * 100) + "%";
const n = (x: number) => x.toLocaleString("en-US");

const KIND_NAMES: Record<string, () => string> = {
  formula: () => T("猜整条公式", "formula guesses"),
  rewrite: () => T("长算式改写", "long math rewrites"),
  manual: () => T("按快捷键", "AI key"),
  auto: () => T("停顿续写", "on a pause"),
  quick: () => T(";; 快速生成", ";; quick"),
  deep: () => T(";;; 深度分析", ";;; deep"),
};

/** One line for a kind of AI task: how many were sent, how they ended, what they used. */
function modeLine(name: string, m: ModeUse): string {
  const ends = [m.failed ? T(`失败 ${m.failed}`, `${m.failed} failed`) : "", m.cancelled ? T(`你取消 ${m.cancelled}`, `${m.cancelled} cancelled by you`) : ""].filter(Boolean).join(T("，", ", "));
  const tokens = m.tokens ? T(`，Token ${n(m.tokens)}`, `, ${n(m.tokens)} tokens`) : m.rough ? T(`，约 ${n(m.rough)} Token（估算）`, `, about ${n(m.rough)} tokens (estimated)`) : "";
  return T(`${name}：${m.requests} 次，写完 ${m.done}`, `${name}: ${m.requests} sent, ${m.done} answered`) + (ends ? T(`，${ends}`, `, ${ends}`) : "") + tokens;
}

export function usageLines(u: AiUsage, days: DayStat[], cap: number, today = new Date()): string[] {
  const out: string[] = [];
  const extra = [u.failed ? T(`失败 ${u.failed}`, `${u.failed} failed`) : "", u.cancelled ? T(`你取消 ${u.cancelled}`, `${u.cancelled} cancelled by you`) : "", u.retries ? T(`重试 ${u.retries}`, `${u.retries} retried`) : ""].filter(Boolean).join(T("，", ", "));
  out.push(T(`请求：${u.requests} 次（自己发的 ${u.auto}${cap === Infinity ? " / 每天不限" : cap ? ` / 每天上限 ${cap}` : ""}）`, `Requests: ${u.requests} (sent by itself: ${u.auto}${cap === Infinity ? " / no daily cap" : cap ? ` / daily cap ${cap}` : ""})`) + (extra ? T(`，${extra}`, `, ${extra}`) : ""));
  if (u.measured) out.push(T(`Token：${n(u.tokens)}（${u.measured} 次请求由 AI 自己报告的真实数字，其中缓存 ${n(u.cacheTokens)}）`,
    `Tokens: ${n(u.tokens)} (reported by the AI for ${u.measured} requests; ${n(u.cacheTokens)} from the cache)`));
  if (u.rough) out.push(T(`另有约 ${n(u.rough)} Token：程序没报告的请求，按字数粗略估算`, `Plus about ${n(u.rough)} tokens: requests the program did not report, roughly estimated from their length`));
  // AI tasks, the two kinds apart (a deep request costs much more than a quick one)
  if (u.modes.quick.requests) out.push(modeLine(T("快速生成（;;）", "Quick (;;)"), u.modes.quick));
  if (u.modes.deep.requests) out.push(modeLine(T("深度分析（;;;）", "Deep (;;;)"), u.modes.deep));
  if (u.times.length) {
    const avg = u.times.reduce((a, b) => a + b, 0) / u.times.length / 1000, fast = Math.min(...u.times) / 1000, slow = Math.max(...u.times) / 1000;
    const started = u.warm + u.cold ? T(`；今天 ${u.warm} 次是已开着的 AI 直接答，${u.cold} 次要先启动`, `; today ${u.warm} answered by AI already running, ${u.cold} had to start it first`) : "";
    out.push(T(`AI 回答用时：最近 ${u.times.length} 次平均 ${avg.toFixed(1)} 秒（最快 ${fast.toFixed(1)}，最慢 ${slow.toFixed(1)}）`,
      `AI answer time: last ${u.times.length} averaged ${avg.toFixed(1)} s (fastest ${fast.toFixed(1)}, slowest ${slow.toFixed(1)})`) + started);
  }
  const saved = u.saved.cache + u.saved.local + u.saved.memory;
  out.push(T(`省下的请求：${saved} 次（问过的直接用 ${u.saved.cache} · 本地已有答案 ${u.saved.local} · 以前收下的 AI 答案 ${u.saved.memory}）`,
    `Requests saved: ${saved} (asked before ${u.saved.cache} · known locally ${u.saved.local} · AI answers you took before ${u.saved.memory})`));
  const ar = acceptRate(u);
  if (ar !== null) {
    let asked = 0, took = 0;
    for (const k of AI_KINDS) { asked += u.kinds[k]?.asked ?? 0; took += u.kinds[k]?.accepted ?? 0; }
    out.push(T(`AI 接受率：${pct(ar)}（AI 请求 ${asked} 次，你收下 ${took} 次）`, `AI acceptance: ${pct(ar)} (${asked} AI requests, ${took} taken)`));
    const per = AI_KINDS.filter(k => u.kinds[k]?.asked).map(k => `${KIND_NAMES[k]()} ${u.kinds[k].accepted}/${u.kinds[k].asked}`);
    if (per.length) out.push("　" + per.join(" · "));
  }
  const lr = localRate(u.accepted, u.acceptedAi);
  out.push(lr === null ? T("本地解决率：今天还没收下提示", "Solved locally: nothing taken today yet")
    : T(`本地解决率：${pct(lr)}（今天收下的 ${u.accepted} 条提示里，${u.accepted - u.acceptedAi} 条没用 AI）`, `Solved locally: ${pct(lr)} (${u.accepted - u.acceptedAi} of the ${u.accepted} suggestions you took today needed no AI)`));
  const weeks = weeklyLocal(days, 8, today);
  if (weeks.length > 1) out.push(T("每周本地解决率：", "Solved locally by week: ") + weeks.map(w => (w.label === "this" ? T("本周 ", "this week ") : "") + pct(w.rate)).join(" → "));
  out.push(T("这些只算 TeX Lantern 自己发出的请求（AI 引导里的检测不算）。Claude Code / Codex 还会带上它们自己的内容，订阅也有自己的算法，所以不能用来推算订阅还剩多少额度。",
    "These count only the requests TeX Lantern sends (not the checks in AI setup). Claude Code / Codex add their own context and plans count usage their own way, so this cannot tell how much of your subscription is left."));
  return out;
}
