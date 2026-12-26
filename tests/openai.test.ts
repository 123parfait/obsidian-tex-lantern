// A web AI service with the user's own API key (src/ai/providers/openai.ts): DeepSeek, Qwen, Kimi, Zhipu… Asked for in
// 0.4.3 so users without Claude Code / Codex (e.g. in China) get AI too. The first time TeX Lantern itself goes online:
// only to the address the user filled in, with the key only in its Authorization header.
import { eq } from "./harness";
import { API_PRESETS, apiBase, httpError, modelsFor, openai, openAiUsage, presetOf, setPost } from "../src/ai/providers/openai";
import { AiClient } from "../src/ai/client";
import { forgetSessionKeys, getApiKey, moveOldKeys, secretId, setApiKey } from "../src/settings/api-key";
import { checkAi, problemText } from "../src/ai/health";
import { aiErrorText } from "../src/i18n/ai-errors";
import { migrateSettings } from "../src/settings/settings";
import { getProvider } from "../src/ai/providers";
import { setLang } from "../src/i18n";
import type { App } from "obsidian";

// Addresses
eq("address: preset kept", apiBase("https://api.deepseek.com"), "https://api.deepseek.com");
eq("address: trailing slash and /chat/completions dropped", apiBase(" https://api.moonshot.cn/v1/chat/completions/ "), "https://api.moonshot.cn/v1");
eq("address: plain http to the internet refused", apiBase("http://api.example.com/v1"), null);
eq("address: http to this computer allowed (a local model)", apiBase("http://localhost:11434/v1"), "http://localhost:11434/v1");
eq("address: not an address", apiBase("deepseek"), null);
eq("address: empty", apiBase(""), null);
eq("preset found from its address", presetOf("https://dashscope.aliyuncs.com/compatible-mode/v1/")?.id, "qwen");
eq("every preset is https and has a model", API_PRESETS.every(p => apiBase(p.base) === p.base && p.models.length > 0), true);
eq("models follow the address; none for one typed in", [modelsFor(API_PRESETS[0].base)[0]?.id, modelsFor("https://x.example.com/v1").length], [API_PRESETS[0].models[0], 0]);
eq("registered as a provider, marked as web", getProvider("openai")?.http, true);

// Tokens and errors
eq("usage: DeepSeek cache hits", openAiUsage({ prompt_tokens: 100, completion_tokens: 20, prompt_cache_hit_tokens: 60 }), { input: 40, output: 20, cache: 60 });
eq("usage: OpenAI-style cached tokens", openAiUsage({ prompt_tokens: 50, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 10 } }), { input: 40, output: 5, cache: 10 });
eq("usage: none reported", openAiUsage(undefined), null);
eq("401 = wrong key", httpError(401, "").message, "BAD_KEY");
eq("403 = wrong key", httpError(403, "").message, "BAD_KEY");
eq("402 = no credit", httpError(402, "").message, "NO_CREDIT");
eq("429 with balance text = no credit", httpError(429, '{"error":{"message":"Insufficient Balance"}}').message, "NO_CREDIT");
eq("429 = too fast", httpError(429, '{"error":{"message":"rate limit"}}').message, "TOO_FAST");
eq("a request the service does not take keeps the service's message", httpError(400, '{"error":{"message":"unknown field"}}').message, "HTTP 400: unknown field");
eq("error text without JSON", httpError(418, "I am a teapot").message, "HTTP 418: I am a teapot");
eq("the service's own trouble = busy", [httpError(500, '{"error":{"message":"server busy"}}').message, httpError(502, "Bad gateway").message, httpError(503, "").message], ["SERVER_BUSY", "SERVER_BUSY", "SERVER_BUSY"]);
setLang("zh");
eq("notice for a wrong key says where to fix it", aiErrorText("BAD_KEY").includes("设置"), true);
setLang("en");
eq("notice in English too", aiErrorText("NO_CREDIT").includes("balance"), true);
setLang("zh");

// Requests
const g = globalThis as unknown as { window?: unknown };
const oldWindow = g.window;
g.window = { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (id: number) => clearTimeout(id), setInterval: () => 0, clearInterval: () => {} };
await (async () => {
  const sent: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  setPost(async (url, headers, body) => {
    sent.push({ url, headers, body: JSON.parse(body ?? "{}") as Record<string, unknown> });
    return { status: 200, text: JSON.stringify({ choices: [{ message: { content: '{"tex":"x^2"}' } }], usage: { prompt_tokens: 30, completion_tokens: 4 } }) };
  });
  const usage: unknown[] = [];
  const reply = await openai.ask({ command: "https://api.deepseek.com/", model: "", prompt: "P", timeoutMs: 1000, apiKey: "sk-test", onUsage: u => usage.push(u) });
  eq("ask: reply text", reply, '{"tex":"x^2"}');
  eq("ask: posts to {address}/chat/completions", sent[0]?.url, "https://api.deepseek.com/chat/completions");
  eq("ask: key only in the Authorization header", [sent[0]?.headers.Authorization, JSON.stringify(sent[0]?.body).includes("sk-test")], ["Bearer sk-test", false]);
  eq("ask: empty model = the service's recommended one", sent[0]?.body.model, API_PRESETS[0].models[0]);
  eq("ask: the prompt is the user message, nothing else added", (sent[0]?.body.messages as { role: string; content: string }[]).map(m => m.role + ":" + (m.role === "user" ? m.content : "")), ["system:", "user:P"]);
  eq("ask: tokens reported", usage, [{ input: 30, output: 4, cache: 0 }]);

  let err = "";
  try { await openai.ask({ command: "https://api.deepseek.com", model: "m", prompt: "P", timeoutMs: 1000, apiKey: "" }); } catch (e) { err = (e as Error).message; }
  eq("ask: no key = BAD_KEY, nothing sent", [err, sent.length], ["BAD_KEY", 1]);
  try { await openai.ask({ command: "", model: "m", prompt: "P", timeoutMs: 1000, apiKey: "k" }); } catch (e) { err = (e as Error).message; }
  eq("ask: no address = NO_ADDRESS, nothing sent", [err, sent.length], ["NO_ADDRESS", 1]);

  setPost(async () => ({ status: 401, text: '{"error":{"message":"invalid api key"}}' }));
  try { await openai.ask({ command: "https://api.deepseek.com", model: "m", prompt: "P", timeoutMs: 1000, apiKey: "bad" }); } catch (e) { err = (e as Error).message; }
  eq("ask: refused key", err, "BAD_KEY");

  setPost(() => new Promise(() => { /* never answers */ }));
  try { await openai.ask({ command: "https://api.deepseek.com", model: "m", prompt: "P", timeoutMs: 20, apiKey: "k" }); } catch (e) { err = (e as Error).message; }
  eq("ask: no answer in time = timeout", err, "timeout");

  // Through the client: the address and the key come from the settings and the key store
  const s = migrateSettings(null);
  s.aiBackend = "openai"; s.aiBaseUrl = "https://api.moonshot.cn/v1"; s.aiModel = "kimi-k3"; s.aiCommand = "/usr/bin/claude";
  const seen: string[] = [];
  setPost(async (url, headers, body) => { seen.push(url, headers.Authorization, (JSON.parse(body ?? "{}") as { model: string }).model); return { status: 200, text: '{"choices":[{"message":{"content":"ok"}}]}' }; });
  const client = new AiClient(() => s, () => {}, () => "sk-kimi");
  eq("client: answer", await client.ask("hi", { kind: "manual" }), "ok");
  eq("client: settings address (not the program path), key, model", seen, ["https://api.moonshot.cn/v1/chat/completions", "Bearer sk-kimi", "kimi-k3"]);
  eq("client: answer time counted, no 'already running / had to start' for a web service", [s.aiUsage.times.length, s.aiUsage.warm, s.aiUsage.cold], [1, 0, 0]);
})();
g.window = oldWindow;

// Keys: Obsidian's secret storage when it has one; never data.json (0.5.3, design baseline 1.0)
{
  forgetSessionKeys();
  eq("secret id from the address", secretId("https://api.deepseek.com/v1"), "tex-lantern-api-deepseek-com");
  eq("secret id for no address", secretId(""), "tex-lantern-api");
  const store: Record<string, string> = {};
  const newApp = { secretStorage: { getSecret: (id: string) => store[id] ?? null, setSecret: (id: string, v: string) => { store[id] = v; } } } as unknown as App;
  const s = migrateSettings(null);
  eq("new Obsidian: key goes to the secret storage", [setApiKey(newApp, s, "https://api.deepseek.com", " sk-1 "), store["tex-lantern-api-deepseek-com"], Object.keys(s.aiKeys).length], ["secret", "sk-1", 0]);
  eq("new Obsidian: read back", getApiKey(newApp, s, "https://api.deepseek.com/"), "sk-1");
  eq("each service keeps its own key", getApiKey(newApp, s, "https://api.moonshot.cn/v1"), "");
  const oldApp = {} as App;
  eq("old Obsidian: this run only, nothing in the settings", [setApiKey(oldApp, s, "https://api.moonshot.cn/v1", "sk-2"), s.aiKeys, getApiKey(oldApp, s, "https://api.moonshot.cn/v1")], ["session", {}, "sk-2"]);
  forgetSessionKeys();
  eq("old Obsidian: gone after a restart", getApiKey(oldApp, s, "https://api.moonshot.cn/v1"), "");
  // the secret storage refuses (throws) or does not keep it
  const badApp = { secretStorage: { getSecret: () => null, setSecret: () => { throw new Error("no"); } } } as unknown as App;
  eq("storage fails: said (failed), this run only, never the settings", [setApiKey(badApp, s, "https://api.kimi.com", "sk-3"), s.aiKeys, getApiKey(badApp, s, "https://api.kimi.com")], ["failed", {}, "sk-3"]);
  const lossy = { secretStorage: { getSecret: () => null, setSecret: () => { /* drops it */ } } } as unknown as App;
  eq("storage takes it but cannot give it back: failed too", setApiKey(lossy, s, "https://api.kimi.com", "sk-4"), "failed");
  forgetSessionKeys();
  // old keys from 0.5.2 and older
  const s2 = migrateSettings({ aiKeys: { "tex-lantern-api-deepseek-com": "sk-old", "tex-lantern-x": "" } });
  eq("old keys: moved and read back, then out of the settings", [moveOldKeys(newApp, s2), s2.aiKeys, store["tex-lantern-api-deepseek-com"]], [{ moved: 1, session: 0, failed: 0 }, {}, "sk-old"]);
  const s3 = migrateSettings({ aiKeys: { "tex-lantern-api-deepseek-com": "sk-old" } });
  eq("old keys on old Obsidian: left untouched, used this run", [moveOldKeys(oldApp, s3), s3.aiKeys, getApiKey(oldApp, s3, "https://api.deepseek.com")], [{ moved: 0, session: 1, failed: 0 }, { "tex-lantern-api-deepseek-com": "sk-old" }, "sk-old"]);
  setApiKey(oldApp, s3, "https://api.deepseek.com", "sk-typed");
  eq("…changing the key takes the old copy out of the settings", s3.aiKeys, {});
  forgetSessionKeys();
  const s4 = migrateSettings({ aiKeys: { "tex-lantern-api-deepseek-com": "sk-old" } });
  eq("old keys, storage fails: left untouched, used this run", [moveOldKeys(badApp, s4), s4.aiKeys["tex-lantern-api-deepseek-com"]], [{ moved: 0, session: 0, failed: 1 }, "sk-old"]);
  forgetSessionKeys();
  const raw = migrateSettings({ aiKeys: { a: "x", b: 3 }, aiBaseUrl: 5 });
  eq("settings: odd saved values cleaned", [raw.aiKeys, raw.aiBaseUrl], [{ a: "x" }, ""]);
}

// The start-up check: a web service needs its address and key, nothing is run or sent
await (async () => {
  const s = migrateSettings(null);
  s.aiBackend = "openai"; s.aiConsent = true; s.aiBaseUrl = "https://api.deepseek.com";
  const deps = (key: string) => ({ provider: openai, modelList: () => [], refreshModels: async () => {}, apiKey: () => key });
  const p = await checkAi(s, deps(""));
  eq("check: no key = problem, not ready", [p?.kind, s.aiReady], ["no-key", false]);
  eq("check: says to fill it in the settings", problemText(p!, (zh: string) => zh).fix.includes("设置"), true);
  eq("check: key filled = ready", [await checkAi(s, deps("sk")), s.aiReady], [null, true]);
  s.aiBaseUrl = "not a url";
  eq("check: bad address = problem", (await checkAi(s, deps("sk")))?.kind, "no-key");
})();
