// 「额度」 (user 12-27): what is left at each AI. The bottom lines: asking costs nothing and is never guessed (a number that
// cannot be right is "not found out", not 0 % or 100 %), money keeps the currency the service names, a key goes only to
// its own service, one AI that fails holds up no other. And what had to come first: each AI keeps its own program and
// models, today's use is counted for each AI, and an answer being written stays with the AI it was asked of.
import { createRequire } from "module";
import { eq } from "./harness";
import { AiClient } from "../src/ai/client";
import type { AiProvider } from "../src/ai/provider";
import { aboutAi, getProvider, registerProvider } from "../src/ai/providers";
import { openai, setPost } from "../src/ai/providers/openai";
import { reader } from "../src/ai/quota/ask-program";
import { readClaude, readCodex, readCopilot } from "../src/ai/quota/programs";
import { type Quota, reset } from "../src/ai/quota/quota";
import { emptyUsage, readUsage } from "../src/ai/usage";
import { aiKey, programIn } from "../src/ai/which";
import { setLang } from "../src/i18n";
import { mobile, platform, usePlatform } from "../src/platform";
import { AiService } from "../src/services/ai-service";
import { GAP, FRESH, QuotaService, aisSetUp } from "../src/services/quota-service";
import { type RunnerHost, withOneAi } from "../src/services/task-runner";
import { readKnown, rememberAi } from "../src/settings/known-ai";
import { chooseAi, migrateSettings, switchAi } from "../src/settings/settings";
import { leftText, moneyText, resetText, shortText, tokenText, windowName } from "../src/ui/quota-text";

const fresh = (o: object = {}) => Object.assign(migrateSettings({ version: 6 }), o);
const code = async (f: () => unknown) => { try { return await f(); } catch (e) { return "✗ " + (e as Error).message; } };
const bad = (f: () => unknown) => { try { return f(); } catch (e) { return "✗ " + (e as Error).message; } };

// 1. Which AI
eq("one word for each AI", [
  aiKey({ aiBackend: "claude", aiModel: "opus", aiCommand: "", aiBaseUrl: "" }),
  aiKey({ aiBackend: "acp", aiModel: "copilot", aiCommand: "", aiBaseUrl: "" }),
  aiKey({ aiBackend: "acp", aiModel: "gemini", aiCommand: '"C:\\my tools\\Copilot.cmd" --acp', aiBaseUrl: "" }),
  aiKey({ aiBackend: "openai", aiModel: "x", aiCommand: "", aiBaseUrl: "https://api.deepseek.com/ " }),
], ["claude", "acp|copilot", "acp|copilot", "openai|https://api.deepseek.com"]);
eq("the program a launch line starts", [programIn("gemini --acp"), programIn("/usr/bin/qwen --acp"), programIn("")], ["gemini", "qwen", ""]);
eq("names and pages", ["claude", "codex", "acp|copilot", "acp|my-agent", "openai|https://api.anthropic.com/v1", "openai|http://localhost:11434/v1", "openai|https://ai.example.com/v1", "openai|https://dashscope.aliyuncs.com/compatible-mode/v1"].map(k => aboutAi(k).title),
  ["Claude Code", "Codex", "GitHub Copilot", "my-agent", "Claude API", "Ollama", "ai.example.com", "通义千问"]);
eq("an address of your own has no page we know", aboutAi("openai|https://ai.example.com/v1").page, null);

// 2. Each AI keeps its own program and models
{
  const s = fresh({ aiBackend: "claude", aiModel: "sonnet", aiModelDeep: "opus", aiCommand: "C:\\tools\\claude.exe", aiConsent: true, aiReady: true });
  chooseAi(s, "codex", "", null);
  eq("another program is not started with the path typed for Claude Code", [s.aiBackend, s.aiCommand], ["codex", ""]);
  s.aiCommand = "D:\\codex.cmd"; s.aiReady = true;
  switchAi(s, s.aiKnown[0]);
  eq("换成它: its path and both models are back, and it is on", [s.aiBackend, s.aiCommand, s.aiModel, s.aiModelDeep, s.aiConsent, s.aiReady], ["claude", "C:\\tools\\claude.exe", "sonnet", "opus", true, true]);
  eq("…and the one left is kept with its own path", s.aiKnown.map(k => [k.aiBackend, k.aiCommand]), [["claude", "C:\\tools\\claude.exe"], ["codex", "D:\\codex.cmd"]]);
  s.aiBaseUrl = "https://api.deepseek.com"; chooseAi(s, "openai", "deepseek-flash", null);
  eq("a web service leaves the program's path alone", s.aiCommand, "C:\\tools\\claude.exe");
  chooseAi(s, "codex", "", null);
  eq("…and going on to Codex takes Codex's", s.aiCommand, "D:\\codex.cmd");
}
{
  // Before this version there was one path for all: whose it was is only seen from its name
  const s = fresh({ aiBackend: "openai", aiCommand: "C:\\x\\claude.cmd", aiBaseUrl: "https://api.deepseek.com", aiConsent: true, aiReady: true });
  const t = fresh({ ...s }); chooseAi(s, "claude", "haiku", null); chooseAi(t, "codex", "", null);
  eq("an old path goes to the program it names, not to another", [s.aiCommand, t.aiCommand], ["C:\\x\\claude.cmd", ""]);
  const u = fresh({ aiBackend: "claude", aiCommand: "C:\\odd\\cc.exe", aiConsent: true, aiReady: null });
  chooseAi(u, "codex", "", null); chooseAi(u, "claude", "haiku", null);
  eq("a path typed but not checked yet is not lost either", [u.aiCommand, u.aiKnown[0].ready], ["C:\\odd\\cc.exe", false]);
}
{
  const s = fresh({ aiBackend: "openai", aiConsent: true, aiReady: true });
  for (const b of ["http://localhost:1", "http://localhost:11", "https://api.deepseek.com"]) { s.aiBaseUrl = b; rememberAi(s); }
  eq("an address half typed is not an AI", s.aiKnown, []);
  rememberAi(s, { ...s, aiModel: "deepseek-v4-pro" }, true);
  eq("one that answered is", s.aiKnown.map(k => [k.aiBaseUrl, k.aiModel, k.ready]), [["https://api.deepseek.com", "deepseek-v4-pro", true]]);
  eq("odd saved entries are left out, a key is never in one", readKnown([5, null, { aiBackend: 1 }, { aiBackend: "codex", aiModel: 3, apiKey: "sk-x", ready: "yes" }]), [{ aiBackend: "codex", aiCommand: "", aiModel: "", aiModelDeep: null, aiBaseUrl: "", ready: false }]);
}

// 3. Today, for each AI
const asks: { model: string; command: string; ok(t: string): void; no(e: Error): void }[] = [];
const stand = (id: string, more: Partial<AiProvider> = {}): AiProvider => ({ ...(getProvider(id) as AiProvider), stop() {}, sweep: () => false,
  ask: o => new Promise<string>((ok, no) => { asks.push({ model: o.model, command: o.command, ok: t => { o.onUsage?.(id === "claude" ? { input: 100, output: 20, cache: 0 } : null); ok(t); }, no }); }), ...more });
const real = ["claude", "codex", "openai", "acp"].map(id => getProvider(id)).filter((p): p is AiProvider => !!p);
registerProvider(stand("claude")); registerProvider(stand("codex"));
{
  // An address of your own (or a model on this computer), set up in an older version and not asked yet since: left from the card, it is still on it
  for (const base of ["http://localhost:11434/v1", "https://ai.my-own.example/v1"]) {
    const s = fresh({ aiBackend: "openai", aiBaseUrl: base, aiModel: "small", aiModelDeep: "big", aiConsent: true, aiReady: null }), key = (b: string) => (b === base ? "k" : "");
    switchAi(s, { aiBackend: "codex", aiCommand: "", aiModel: "", aiModelDeep: null, aiBaseUrl: "" });
    eq(`${base}: stays on the card, with both its models`, aisSetUp(s, key).filter(p => p.aiBackend === "openai").map(p => [p.aiModel, p.aiModelDeep]), [["small", "big"]]);
  }
  const off = fresh({ aiBackend: "openai", aiBaseUrl: "https://half", aiConsent: false });
  switchAi(off, { aiBackend: "codex", aiCommand: "", aiModel: "", aiModelDeep: null, aiBaseUrl: "" });
  eq("one you never said yes to is not kept", off.aiKnown.length, 0);
}
{
  const s = fresh({ aiBackend: "claude", aiModel: "sonnet", aiModelDeep: "opus", aiCommand: "c1", aiConsent: true, aiReady: true });
  const client = new AiClient(() => s, () => {}, () => "", ai => rememberAi(s, ai, true));
  const a = client.ask("one"), b = client.ask("two");
  switchAi(s, { aiBackend: "codex", aiCommand: "x1", aiModel: "", aiModelDeep: null, aiBaseUrl: "" });
  const c = client.ask("three three");
  asks[0].ok("A"); asks[1].no(new Error("busy")); asks[2].ok("C");
  eq("switching stops nothing: both go on with their own program", [await a, await code(() => b), await c, asks.map(x => x.command)], ["A", "✗ busy", "C", ["c1", "c1", "x1"]]);
  eq("today for each AI: its own requests, its own tokens, estimates apart", s.aiUsage.by, { claude: { requests: 1, tokens: 120, rough: 0 }, codex: { requests: 1, tokens: 0, rough: 5 } });
  eq("both are known from now on, with the models they had", s.aiKnown.map(k => [k.aiBackend, k.aiModelDeep, k.ready]), [["claude", "opus", true], ["codex", null, true]]);
  eq("usage from before: nothing is put on any AI", readUsage({ ...emptyUsage("2026-12-27"), by: undefined, requests: 7 }).by, {});

  // All requests of one answer stay with one AI
  switchAi(s, s.aiKnown[0]); asks.length = 0;
  const failed: unknown[] = [], host = { settings: () => s, ask: (p, h) => client.ask(p, h), failure: (x, ai) => { failed.push([x, ai && aiKey(ai)]); }, chosenAi: () => client.chosen(), saveSoon() {}, mayAsk: () => true } as RunnerHost;
  const one = withOneAi(host), first = one.ask("write", {});
  asks[0].ok("x"); await first;
  switchAi(s, s.aiKnown[1]);
  const second = one.ask("fix one place", {}); asks[1].ok("y"); await second;
  one.failure("NOT_SIGNED_IN");
  eq("asked again after the switch: still the AI that wrote it", [asks.map(x => x.command), one.chosenAi?.().aiModelDeep, failed], [["c1", "c1"], "opus", [["NOT_SIGNED_IN", "claude"]]]);
  const svc = new AiService({ settings: s, ghostField: null, saveSoon() {}, saveNow: async () => {}, styleNote: () => "" });
  s.aiReady = true; svc.noteFailure("BAD_KEY", s.aiKnown[0]);
  const kept = s.aiReady; svc.noteFailure("BAD_KEY", s.aiKnown[1]);
  eq("a failure of the AI used before does not mark the one in use now", [kept, s.aiReady], [true, false]);
}

// 4. What the programs answer
const NOW = new Date(2026, 11, 27, 22, 17).getTime(), later = (h: number) => new Date(NOW + h * 3_600_000).toISOString();
type W = { minutes: number | null; of: string; left: number };
const windows = (q: unknown): unknown => { const w = (q as { windows?: W[] } | null)?.windows; return w ? w.map(x => [x.minutes, x.of, x.left]) : q; };
{
  const ok = { rate_limits_available: true, rate_limits: { five_hour: { utilization: 32, resets_at: later(1.4) }, seven_day: { utilization: 18, resets_at: later(60) }, seven_day_opus: null, seven_day_sonnet: { utilization: null, resets_at: null }, new_kind: { utilization: 1 } } };
  eq("Claude Code: what is left, not what is used; a window without a number is not there", windows(readClaude(ok, false, NOW)), [[300, "", 68], [10080, "", 82]]);
  const models = { rate_limits: { ...ok.rate_limits, seven_day_opus: { utilization: 50, resets_at: null }, model_scoped: [{ display_name: "Opus", utilization: 40, resets_at: later(60) }] } };
  eq("…the limit of one model, once", windows(readClaude(models, false, NOW)), [[300, "", 68], [10080, "", 82], [10080, "Opus", 60]]);
  eq("…a window that is over is not shown", windows(readClaude({ rate_limits: { ...ok.rate_limits, five_hour: { utilization: 90, resets_at: later(-1) } } }, false, NOW)), [[10080, "", 82]]);
  const odd = (v: unknown, at: unknown = null) => bad(() => readClaude({ rate_limits: { five_hour: { utilization: v, resets_at: at }, seven_day: ok.rate_limits.seven_day } }, false, NOW));
  eq("…a number that cannot be right: nothing is shown, never 0 % or 100 %", [odd(130), odd(-1), odd("32"), odd(NaN), odd(5, "soon"), odd(5, {})], Array(6).fill("✗ ODD"));
  eq("…signed out, or no plan", [bad(() => readClaude({ rate_limits_available: false, rate_limits: null })), bad(() => readClaude(null)), bad(() => readClaude({ rate_limits: {} }))], ["✗ NO_PLAN", "✗ NO_PLAN", "✗ NO_PLAN"]);
  eq("…told not to go online: it is said that the numbers may be old", (readClaude(ok, true, NOW) as { old?: boolean }).old, true);
}
{
  const s = (h: number) => Math.floor((NOW + h * 3_600_000) / 1000), of = (primary: unknown, secondary: unknown = null) => ({ rateLimits: { primary, secondary } });
  eq("Codex: windows by the length it names", windows(readCodex(of({ usedPercent: 88, windowDurationMins: 299, resetsAt: s(0.6) }, { usedPercent: 36, windowDurationMins: 10080, resetsAt: s(100) }), NOW)), [[299, "", 12], [10080, "", 64]]);
  eq("…one window, or a length it does not name", windows(readCodex(of(null, { usedPercent: 1, windowDurationMins: null, resetsAt: null }), NOW)), [[null, "", 99]]);
  eq("…nothing, or something else", [bad(() => readCodex(of(null), NOW)), bad(() => readCodex({}, NOW)), bad(() => readCodex(of({ usedPercent: 5, resetsAt: 12 }), NOW))], ["✗ NO_PLAN", "✗ ODD", "✗ ODD"]);
}
{
  const snap = (o: object) => ({ quotaSnapshots: { chat: { isUnlimitedEntitlement: true, remainingPercentage: 100 }, premium_interactions: { isUnlimitedEntitlement: false, remainingPercentage: 72, resetDate: "2027-01-01T00:00:00Z", ...o } } });
  const q = readCopilot(snap({}), NOW) as { windows: { resets: { at: number; day: boolean } }[] };
  eq("Copilot: the share left of what has a limit; the day it starts over is that day here too", [windows(q), resetText(q.windows[0].resets, NOW)], [[[null, "", 72]], "1 月 1 日重置"]);
  eq("…everything unlimited", readCopilot({ quotaSnapshots: { chat: { isUnlimitedEntitlement: true } } }, NOW), { kind: "unlimited" });
  eq("…below zero, or empty", [bad(() => readCopilot(snap({ remainingPercentage: -4 }), NOW)), bad(() => readCopilot({ quotaSnapshots: {} }, NOW))], ["✗ ODD", "✗ NO_PLAN"]);
}
{
  const heard: unknown[] = [], text = JSON.stringify({ a: "咖啡" }), n = Buffer.byteLength(text), feed = reader(true, m => heard.push(m));
  for (const c of `Content-Length: ${n}\r\n\r\n${text}Content-Length: ${n}\r\n\r\n${text}`) feed(c);
  eq("messages with their length in front, in any pieces, Chinese counted in bytes", heard, [{ a: "咖啡" }, { a: "咖啡" }]);
}

// 5. The web services: one GET, at their own address, with their own key
{
  const got: string[] = [];
  let reply: { status: number; text: string } = { status: 200, text: "" };
  setPost(async (url, headers, body) => { got.push(`${body === null ? "GET" : "POST"} ${url} ${headers.Authorization ?? ""}`); return reply; });
  const ask = (base: string, json: unknown, status = 200) => { reply = { status, text: typeof json === "string" ? json : JSON.stringify(json) }; return code(() => openai.quota?.({ command: base, model: "", apiKey: "sk-1", timeoutMs: 1000 })); };
  eq("DeepSeek: the amount and the currency as it writes them", await ask("https://api.deepseek.com", { is_available: true, balance_infos: [{ currency: "CNY", total_balance: "23.60" }, { currency: "USD", total_balance: "1.05" }] }),
    { kind: "balance", money: [{ amount: "23.60", currency: "CNY" }, { amount: "1.05", currency: "USD" }] });
  eq("…no currency named: none is made up", moneyText((await ask("https://api.deepseek.com", { balance_infos: [{ total_balance: "5" }] }) as { money: { amount: string; currency: string }[] }).money[0]), "5");
  eq("Kimi: yuan in China, dollars abroad, as their pages say", [await ask("https://api.moonshot.cn/v1", { code: 0, data: { available_balance: 49.58894 } }), await ask("https://api.moonshot.ai/v1", { code: 0, data: { available_balance: 3 } })],
    [{ kind: "balance", money: [{ amount: "49.59", currency: "CNY" }] }, { kind: "balance", money: [{ amount: "3.00", currency: "USD" }] }]);
  eq("OpenRouter: the limit of this key", await ask("https://openrouter.ai/api/v1", { data: { limit: 10, limit_remaining: 4.2, limit_reset: "monthly" } }), { kind: "key", left: { amount: "4.20", currency: "USD" }, limit: { amount: "10.00", currency: "USD" }, part: 42, every: "monthly" });
  eq("…no limit set is said, not shown as nothing left", await ask("https://openrouter.ai/api/v1", { data: { limit: null, limit_remaining: null, limit_reset: null } }), { kind: "key", left: null, limit: null, part: null, every: "" });
  eq("asked with GET only, each at its own address", got, ["GET https://api.deepseek.com/user/balance Bearer sk-1", "GET https://api.deepseek.com/user/balance Bearer sk-1", "GET https://api.moonshot.cn/v1/users/me/balance Bearer sk-1", "GET https://api.moonshot.ai/v1/users/me/balance Bearer sk-1", "GET https://openrouter.ai/api/v1/key Bearer sk-1", "GET https://openrouter.ai/api/v1/key Bearer sk-1"]);
  eq("odd answers: not found out", [await ask("https://api.deepseek.com", { balance_infos: [{ currency: "CNY", total_balance: "many" }] }), await ask("https://api.deepseek.com", { balance_infos: [] }), await ask("https://api.moonshot.cn/v1", { code: 5, data: { available_balance: 1 } }), await ask("https://openrouter.ai/api/v1", { data: { limit: 10, limit_remaining: 11 } }), await ask("https://openrouter.ai/api/v1", { data: {} }), await ask("https://api.deepseek.com", "<html>")], Array(6).fill("✗ ODD"));
  eq("a wrong key says so", await ask("https://api.deepseek.com", { error: { message: "no" } }, 401), "✗ BAD_KEY");
  got.length = 0;
  eq("no way to ask, or nothing to ask: no request at all, the key stays here", [await ask("https://api.openai.com/v1", {}), await ask("https://api.deepseek.com.example.org", {}), await ask("https://example.org/api.deepseek.com", {}), await ask("http://localhost:11434/v1", {}), got], [null, null, null, { kind: "local" }, []]);
}

// 6. All of them at once
{
  usePlatform(platform.cli ? platform : (await import("../src/platform/linux")).linux);
  const asked: string[] = [], ends: Record<string, { ok(q: Quota | null): void; no(e: Error): void }> = {};
  const q = (id: string) => () => { asked.push(id); return new Promise<Quota | null>((ok, no) => { ends[id] = { ok, no }; }); };
  registerProvider(stand("claude", { quota: q("claude") })); registerProvider(stand("codex", { quota: q("codex") })); registerProvider({ ...openai, quota: o => q(o.command + " " + o.apiKey)() });
  const s = fresh({ aiBackend: "claude", aiModel: "haiku", aiConsent: true, aiReady: true, aiModels: { codex: { version: "1", list: [] } } });
  const keys: Record<string, string> = { "https://api.deepseek.com": "sk-d" };
  let now = NOW, drawn = 0;
  const svc = new QuotaService({ settings: () => s, apiKey: b => keys[b] ?? "", now: () => now });
  svc.changed = () => { drawn++; };
  eq("the one in use first, then a program that was checked, then a service with a key", svc.rows().map(r => [r.key, r.inUse]), [["claude", true], ["codex", false], ["openai|https://api.deepseek.com", false]]);
  eq("nothing is asked before the card is open", [asked, svc.known()], [[], null]);
  svc.look();
  eq("open: all are asked at once, each once, the key only for its own service", asked, ["claude", "codex", "https://api.deepseek.com sk-d"]);
  svc.look(); svc.look(true);
  eq("still on their way: not asked twice", asked.length, 3);
  const w = (left: number, h = 1): Quota => ({ kind: "windows", windows: [{ minutes: 300, of: "", left, resets: { at: now + h * 3_600_000, day: false } }] });
  ends.codex.no(new Error("exit 1")); await code(() => Promise.resolve());
  ends.claude.ok(w(68)); await new Promise(r => setTimeout(r, 0));
  const row = (k: string) => svc.rows().find(r => r.key === k);
  eq("one failed, one is still out, one is there: each for itself", [row("codex")?.failed, row("codex")?.quota, row("openai|https://api.deepseek.com")?.busy, svc.known()?.key, drawn], ["exit 1", undefined, true, "claude", 3]);
  ends["https://api.deepseek.com sk-d"].ok(null); await new Promise(r => setTimeout(r, 0));
  now += GAP - 1; eq("⟳ too soon: nothing", [svc.look(true), asked.length], [false, 3]);
  now += 1; svc.look(); eq("opened again: only the one that failed", asked.slice(3), ["codex"]);
  ends.codex.no(new Error("NOT_INSTALLED")); await new Promise(r => setTimeout(r, 0));
  eq("a program that is not here any more is not in the list", svc.rows().map(r => r.key), ["claude", "openai|https://api.deepseek.com"]);
  now += FRESH; svc.look(); eq("after five minutes: again, also what could not be asked before (it may have learned to)", asked.slice(4), ["claude", "codex", "https://api.deepseek.com sk-d"].filter(x => x !== "codex"));
  ends.claude.no(new Error("timeout")); await new Promise(r => setTimeout(r, 0));
  eq("a new question that failed: the old number does not stay", [row("claude")?.quota, row("claude")?.failed, svc.known()], [undefined, "timeout", null]);
  keys["https://api.deepseek.com"] = "sk-other"; ends["https://api.deepseek.com sk-d"].ok({ kind: "balance", money: [{ amount: "1", currency: "CNY" }] }); await new Promise(r => setTimeout(r, 0));
  eq("another key since: what the old one was told is not shown", row("openai|https://api.deepseek.com")?.quota, undefined);
  svc.stop(); const n = asked.length; now += FRESH; svc.look(true); eq("the plugin is off: nothing is asked", asked.length, n);
  s.aiConsent = false; eq("no AI in use: the others are still listed", aisSetUp(s, b => keys[b] ?? "").map(aiKey), ["codex", "openai|https://api.deepseek.com"]);
  usePlatform(mobile);
  eq("on a phone: only services with a key", aisSetUp(fresh({ ...s, aiKnown: [{ aiBackend: "claude", aiCommand: "", aiModel: "", aiModelDeep: null, aiBaseUrl: "", ready: true }] }), b => keys[b] ?? "").map(aiKey), ["openai|https://api.deepseek.com"]);
  eq("…but what a computer used today has its name there too", aboutAi("codex").title, "Codex");
}
usePlatform((await import("../src/platform/linux")).linux);
for (const p of real) registerProvider(p);

// 7. In words
{
  const at = (h: number, day = false) => resetText({ at: NOW + h * 3_600_000, day }, NOW), w = (minutes: number | null, of = "") => windowName({ minutes, of, left: 1, resets: null });
  eq("windows by their length", [w(300), w(299), w(10080), w(10079), w(10080, "Opus"), w(45), w(null), w(null, "premium interactions"), w(null, "new kind")], ["5 小时", "5 小时", "7 天", "7 天", "7 天（Opus）", "45 分钟", "这个周期", "高级请求", "new kind"]);
  eq("when it starts over: clock, day, date, here", [at(1.4), at(2.05), at(58.72), at(24 * 20), resetText(null)], ["23:41 重置", "00:20 重置", "周三 09:00 重置", "1 月 16 日 22:17 重置", ""]);
  eq("a tenth of a second before half past is half past", resetText({ at: Math.ceil(NOW / 3_600_000) * 3_600_000 - 100, day: false }, NOW), "23:00 重置");
  eq("what is left, never better than it is", [68.4, 99.7, 0.4, 0, 100, 12].map(leftText), ["还剩 68%", "还剩 99%", "还剩不到 1%", "还剩 0%", "还剩 100%", "还剩 12%"]);
  const q: Quota = { kind: "windows", windows: [{ minutes: 300, of: "", left: 64, resets: null }, { minutes: 10080, of: "", left: 12, resets: { at: NOW + 1000, day: false } }] };
  eq("in one word: the limit that stops you first", [shortText(q, NOW), shortText(q, NOW + 2000).text], [{ text: "还剩 12%", low: true, part: 12 }, "还剩 64%"]);
  eq("money: a sign for yuan and dollars, else the code", ["CNY", "USD", "EUR"].map(currency => moneyText({ amount: "23.60", currency })), ["¥ 23.60", "$ 23.60", "EUR 23.60"]);
  eq("tokens: an estimate says so", [tokenText({ requests: 1, tokens: 31400, rough: 0 }), tokenText({ requests: 1, tokens: 200, rough: 5000 })], ["31,400 token", "约 5,200 token"]);
  setLang("en"); eq("in English", [w(300), w(10080, "Opus"), at(1.4), leftText(12), at(58.72)], ["5 hours", "7 days (Opus)", "resets 23:41", "12% left", "resets Wed 09:00"]); setLang("zh");
  eq("a day given without a time is that day everywhere", [new Date(reset("2027-01-01")?.at ?? 0).getDate(), reset(null)], [1, null]);
}

// 8. Stand-in programs that talk like the real ones
if (process.platform !== "win32") {
  const require = createRequire(import.meta.url), fs = require("fs") as typeof import("fs"), os = require("os") as typeof import("os"), path = require("path") as typeof import("path");
  (globalThis as unknown as { window: { require: unknown } }).window.require = require;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tl-quota-"));
  const make = (name: string, body: string) => { const p = path.join(dir, name); fs.writeFileSync(p, `#!/usr/bin/env node\nconst fs=require("fs");fs.appendFileSync(${JSON.stringify(path.join(dir, "log"))}, JSON.stringify({pid:process.pid,args:process.argv.slice(2)})+"\\n");\n${body}`, { mode: 0o755 }); return p; };
  const lines = `let b="";const out=m=>process.stdout.write(JSON.stringify(m)+"\\n");process.stdin.on("data",d=>{b+=d;let i;while((i=b.indexOf("\\n"))>=0){const l=b.slice(0,i);b=b.slice(i+1);if(l.trim())on(JSON.parse(l));}});`;
  const log = () => fs.readFileSync(path.join(dir, "log"), "utf8").trim().split("\n").map(l => JSON.parse(l) as { pid: number; args: string[] });
  const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const soon = new Date(Date.now() + 3_600_000).toISOString(), ask = (id: string, command: string, model = "", timeoutMs = 8000) => code(() => getProvider(id)?.quota?.({ command, model, timeoutMs }));
  const limits = `{five_hour:{utilization:32,resets_at:${JSON.stringify(soon)}}}`;
  const claude = make("claude", `${lines}out({type:"system"});function on(m){if(m.type==="control_request")out({type:"control_response",response:{subtype:"success",request_id:m.request_id,response:{rate_limits:${limits}}}});else out({type:"BILLED"});}`);
  const old = make("claude-old", `if(process.argv.includes("--safe-mode")){console.error("error: unknown option '--safe-mode'");process.exit(1)}${lines}function on(m){out({type:"control_response",response:{subtype:"success",request_id:m.request_id,response:{rate_limits:${limits}}}});}`);
  const codexOut = make("codex", `${lines}function on(m){if(m.id===1)out({id:1,result:{}});else if(m.id===2)out({id:2,error:{code:-32600,message:"codex account authentication required to read rate limits"}});}`);
  const copilot = make("copilot", `process.stdin.on("data",()=>{const t=JSON.stringify({jsonrpc:"2.0",id:1,result:{quotaSnapshots:{chat:{isUnlimitedEntitlement:false,remainingPercentage:72}}}});process.stdout.write("Content-Length: "+t.length+"\\r\\n\\r\\n"+t)});`);
  const silent = make("claude-silent", "setInterval(()=>{},1000);");
  eq("Claude Code: asked over its control channel, no message to a model", windows(await ask("claude", claude)), [[300, "", 68]]);
  eq("…a version without --safe-mode is asked without it", windows(await ask("claude", old)), [[300, "", 68]]);
  eq("Codex, signed out", await ask("codex", codexOut), "✗ NOT_SIGNED_IN");
  eq("Copilot, through its own channel although it answers over ACP", windows(await ask("acp", copilot + " --acp", "copilot")), [[null, "", 72]]);
  eq("another ACP program: no way, and nothing is started", [await ask("acp", make("qwen", "") + " --acp"), log().length], [null, 5]);
  eq("one that says nothing: given up", await ask("claude", silent, "", 600), "✗ timeout");
  eq("not on this computer", await ask("claude", path.join(dir, "nowhere")), "✗ NOT_INSTALLED");
  await new Promise(r => setTimeout(r, 300));
  eq("none of them is still running", log().map(l => alive(l.pid)), log().map(() => false));
  eq("Claude Code starts with no tools, no servers, nothing kept", log()[0].args.slice(-6), ["--tools", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence", "--safe-mode"]);
  fs.rmSync(dir, { recursive: true, force: true });
}
