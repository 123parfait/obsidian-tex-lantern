// 0.5.0: the web AI services made solid. Each ready-made service gets its requests the way its own API pages ask
// for them (thinking off for ";;", on for ";;;"), answers are read whatever shape they come in, errors become plain
// codes, and a request that fails for a reason TeX Lantern can get around is sent once more the other way.
// No real service is called here: the service is a function that answers like one.
import { eq } from "./harness";
import { API_PRESETS, PLAIN, apiBase, bodyFor, chatModels, presetOf, streams } from "../src/ai/providers/openai-services";
import { httpError, readModels, readReply, refusedForm } from "../src/ai/providers/openai-read";
import { forgetLearned, listModels, modelsFor, openai, pause, setPost } from "../src/ai/providers/openai";
import { listKey, listedModels, webCheck } from "../src/ai/web-check";
import { aiErrorText, aiHintText } from "../src/i18n/ai-errors";
import { migrateSettings } from "../src/settings/settings";
import { setLang } from "../src/i18n";

const how = (id: string) => API_PRESETS.find(p => p.id === id)!.how;
const quick = { model: "m", prompt: "P", effort: "low" as const, maxTokens: 1200 }, deep = { ...quick, effort: "high" as const, maxTokens: 4000 };

// Addresses: a model in your own network may be reached without https, the internet may not
eq("address: your own network", [apiBase("http://192.168.1.20:11434/v1"), apiBase("http://10.0.0.5:8080"), apiBase("http://172.20.1.1/v1"), apiBase("http://nas.local:1234/v1")], ["http://192.168.1.20:11434/v1", "http://10.0.0.5:8080", "http://172.20.1.1/v1", "http://nas.local:1234/v1"]);
eq("address: plain http elsewhere is still refused", [apiBase("http://172.40.1.1/v1"), apiBase("http://example.com/v1"), apiBase("http://192.168.1.20.example.com/v1")], [null, null, null]);

// What each service is sent
eq("DeepSeek quick: thinking off, a length limit", [bodyFor(how("deepseek"), quick).thinking, bodyFor(how("deepseek"), quick).max_tokens, bodyFor(how("deepseek"), quick).temperature, bodyFor(how("deepseek"), quick).stream], [{ type: "disabled" }, 1200, 0.2, false]);
eq("DeepSeek deep: thinking on, no length limit (the thoughts count into it), no temperature", [bodyFor(how("deepseek"), deep).thinking, bodyFor(how("deepseek"), deep).reasoning_effort, "max_tokens" in bodyFor(how("deepseek"), deep), "temperature" in bodyFor(how("deepseek"), deep)], [{ type: "enabled" }, "high", false, false]);
eq("Qwen quick: says no thinking (it refuses a plain answer otherwise)", [bodyFor(how("qwen"), quick).enable_thinking, bodyFor(how("qwen"), quick).stream], [false, false]);
eq("Qwen deep: thinking only works in a stream, with the tokens reported at its end", [bodyFor(how("qwen"), deep).enable_thinking, bodyFor(how("qwen"), deep).stream, bodyFor(how("qwen"), deep).stream_options, streams(how("qwen"), deep, false)], [true, true, { include_usage: true }, true]);
eq("Qwen refused: still says no thinking, nothing else", [bodyFor(how("qwen"), deep, true).enable_thinking, bodyFor(how("qwen"), deep, true).stream, Object.keys(bodyFor(how("qwen"), deep, true)).sort()], [false, false, ["enable_thinking", "messages", "model", "stream"]]);
eq("Kimi quick: always thinks, so as little as it goes, room left for it, its own name for the limit", [bodyFor(how("kimi"), quick).reasoning_effort, bodyFor(how("kimi"), quick).max_completion_tokens, "max_tokens" in bodyFor(how("kimi"), quick), "temperature" in bodyFor(how("kimi"), quick)], ["low", 5200, false, false]);
eq("Kimi deep: thinks hard, no limit", [bodyFor(how("kimi"), deep).reasoning_effort, "max_completion_tokens" in bodyFor(how("kimi"), deep)], ["high", false]);
eq("Zhipu: thinking off for quick, on for deep", [bodyFor(how("zhipu"), quick).thinking, bodyFor(how("zhipu"), deep).thinking], [{ type: "disabled" }, { type: "enabled" }]);
eq("an address you typed: the plain OpenAI form, limit and all", [Object.keys(bodyFor(PLAIN, quick)).sort(), bodyFor(PLAIN, deep).max_tokens], [["max_tokens", "messages", "model", "stream", "temperature"], 4000]);
eq("every ready-made service has its own way written down", API_PRESETS.every(p => (!!p.how.wire || Object.keys(p.how.quick).length > 0) && (!!p.how.wire || Object.keys(p.how.deep).length > 0) && presetOf(p.base) === p), true);

// Reading answers
const ok = (content: unknown, more: Record<string, unknown> = {}, finish = "stop") => JSON.stringify({ model: "m-1", choices: [{ message: { content }, finish_reason: finish }], ...more });
eq("answer: plain", readReply(ok("$x$", { usage: { prompt_tokens: 10, completion_tokens: 2 } })), { text: "$x$", usage: { input: 10, output: 2, cache: 0 }, cut: false, model: "m-1" });
eq("answer: the thoughts come apart from the answer and are left out", readReply(JSON.stringify({ choices: [{ message: { content: "$x$", reasoning_content: "let me think" }, finish_reason: "stop" }] })).text, "$x$");
eq("answer: thoughts written into the text itself are dropped (local models)", readReply(ok("<think>\nhm\n</think>\n\n$x$")).text, "$x$");
eq("answer: text sent as a list of parts", readReply(ok([{ type: "text", text: "a" }, { type: "text", text: "b" }])).text, "ab");
eq("answer: stopped at the length limit = cut", readReply(ok("half", {}, "length")).cut, true);
const code = (f: () => unknown) => { try { f(); return "none"; } catch (e) { return (e as Error).message; } };
eq("answer: nothing written", code(() => readReply(ok(""))), "EMPTY");
eq("answer: the thoughts used up the whole limit", code(() => readReply(ok("", {}, "length"))), "CUT_EMPTY");
eq("answer: stopped by the service's content check", [code(() => readReply(ok("", {}, "content_filter"))), code(() => readReply(ok("", {}, "sensitive")))], ["FILTERED", "FILTERED"]);
eq("answer: a web page instead of an answer = wrong address", [code(() => readReply("<html><body>404</body></html>")), code(() => readReply('{"hello":"world"}'))], ["BAD_ADDRESS", "BAD_ADDRESS"]);
eq("answer: an error sent with status 200", code(() => readReply('{"error":{"code":"1113","message":"余额不足"}}')), "NO_CREDIT");
const sse = ['data: {"model":"q-1","choices":[{"delta":{"reasoning_content":"thinking"}}]}', "", 'data: {"choices":[{"delta":{"content":"$a"}}]}', 'data: {"choices":[{"delta":{"content":"=b$"},"finish_reason":"stop"}]}', 'data: {"choices":[],"usage":{"prompt_tokens":50,"completion_tokens":30}}', "data: [DONE]", ""].join("\n");
eq("stream: the pieces put together, thoughts left out, tokens from its last line", readReply(sse), { text: "$a=b$", usage: { input: 50, output: 30, cache: 0 }, cut: false, model: "q-1" });
eq("stream: an error inside it", code(() => readReply('data: {"error":{"code":"Arrearage","message":"Access denied"}}\n\ndata: [DONE]')), "NO_CREDIT");
eq("stream: Windows line ends", readReply('data: {"choices":[{"delta":{"content":"ok"}}]}\r\n\r\ndata: [DONE]\r\n').text, "ok");

// Errors, as each service words them
const e = (status: number, body: unknown) => httpError(status, typeof body === "string" ? body : JSON.stringify(body)).message;
eq("DeepSeek: key, balance, rate, busy", [e(401, { error: { message: "Authentication Fails" } }), e(402, { error: { message: "Insufficient Balance" } }), e(429, { error: { message: "Rate Limit Reached" } }), e(503, { error: { message: "Server Overloaded" } })], ["BAD_KEY", "NO_CREDIT", "TOO_FAST", "SERVER_BUSY"]);
eq("Qwen: key, arrears, free part used up, rate (requests and tokens), model", [e(401, { error: { code: "invalid_api_key", message: "Incorrect API key provided." } }), e(403, { error: { code: "Arrearage", message: "Access denied, please make sure your account is in good standing." } }), e(403, { error: { code: "AllocationQuota.FreeTierOnly", message: "The free tier of the model has been exhausted." } }), e(429, { error: { code: "Throttling.RateQuota", message: "Requests rate limit exceeded" } }), e(429, { error: { code: "insufficient_quota", type: "Throttling.AllocationQuota", message: "Allocated quota exceeded" } }), e(404, { error: { code: "model_not_found", message: "The model does not exist" } })], ["BAD_KEY", "NO_CREDIT", "NO_CREDIT", "TOO_FAST", "TOO_FAST", "NO_MODEL"]);
eq("Qwen: content check, and a form it refuses", [e(400, { error: { code: "data_inspection_failed", message: "Input data may contain inappropriate content." } }), refusedForm(e(400, { error: { code: "InvalidParameter", message: "parameter.enable_thinking must be set to false for non-streaming calls" } }))], ["FILTERED", true]);
eq("Kimi: key, balance, rate, busy, model, content check", [e(401, { error: { type: "invalid_authentication_error", message: "Invalid Authentication" } }), e(429, { error: { type: "exceeded_current_quota_error", message: "Your account is suspended" } }), e(429, { error: { type: "rate_limit_reached_error", message: "max RPM" } }), e(429, { error: { type: "engine_overloaded_error", message: "busy" } }), e(404, { error: { type: "resource_not_found_error", message: "Not found the model" } }), e(400, { error: { type: "content_filter", message: "high risk" } })], ["BAD_KEY", "NO_CREDIT", "TOO_FAST", "TOO_FAST", "NO_MODEL", "FILTERED"]);
eq("Zhipu: its numbers", [e(401, { error: { code: "1000", message: "身份验证失败" } }), e(429, { error: { code: "1113", message: "余额不足" } }), e(429, { error: { code: "1302", message: "并发数过高" } }), e(400, { error: { code: "1211", message: "模型不存在" } }), e(400, { error: { code: "1301", message: "包含敏感内容" } }), e(429, { error: { code: "1308", message: "已达到使用上限" } })], ["BAD_KEY", "NO_CREDIT", "TOO_FAST", "NO_MODEL", "FILTERED", "NO_CREDIT"]);
eq("OpenAI itself: out of credit is not a rate limit", e(429, { error: { code: "insufficient_quota", message: "You exceeded your current quota, please check your plan and billing details." } }), "NO_CREDIT");
eq("an unknown 404 = the address; 403 with words keeps them; a word like 'case sensitive' is no content check", [e(404, "404 page not found"), e(403, { error: { message: "IP not allowed" } }), e(400, { error: { message: "model names are case sensitive" } })], ["NOT_FOUND", "HTTP 403: IP not allowed", "HTTP 400: model names are case sensitive"]);
for (const lang of ["zh", "en"] as const) {
  setLang(lang);
  eq(`every new code has plain words (${lang})`, ["NO_MODEL", "BAD_ADDRESS", "NO_NETWORK", "SERVER_BUSY", "FILTERED", "EMPTY"].every(c => !aiErrorText(c).includes(c) && aiHintText(c).startsWith("⚠ ") && !aiHintText(c).includes(c)), true);
}
setLang("zh");

// Model lists
eq("model list: only what writes text, in the service's order, no doubles", chatModels(["qwen-plus", "text-embedding-v4", "qwen-flash", "qwen3-tts-flash", "wan2.6-t2v", "qwen-plus", "qwen-vl-ocr", "gte-rerank-v2", "qwen3.8-omni-flash"]), ["qwen-plus", "qwen-flash"]);
eq("model list: read from the service's reply", [readModels('{"object":"list","data":[{"id":"a"},{"id":"b"},{}]}'), readModels("<html>")], [["a", "b"], []]);
eq("model list in the settings: the service's own picks first, then what the key may use", modelsFor("https://api.deepseek.com", ["deepseek-v4-pro", "deepseek-x"]).map(m => m.id), ["deepseek-flash", "deepseek-v4-pro", "deepseek-x"]);
eq("model list for an address you typed: what it listed", modelsFor("https://x.example.com/v1", ["llama"]).map(m => [m.id, m.label.zh]), [["llama", "llama"]]);

// Requests that take a detour
const g = globalThis as unknown as { window?: unknown };
const oldWindow = g.window;
g.window = { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (id: number) => clearTimeout(id), setInterval: () => 0, clearInterval: () => {} };
await (async () => {
  type Sent = { url: string; body: Record<string, unknown> | null };
  const serve = (answer: (s: Sent, n: number) => { status: number; text: string } | Error) => {
    const sent: Sent[] = [];
    setPost(async (url, _h, body) => {
      const s = { url, body: body === null ? null : JSON.parse(body) as Record<string, unknown> };
      sent.push(s);
      const r = answer(s, sent.length);
      if (r instanceof Error) throw r;
      return r;
    });
    return sent;
  };
  const fine = (text = "ok", finish = "stop") => ({ status: 200, text: ok(text, { usage: { prompt_tokens: 5, completion_tokens: 1 } }, finish) });
  const ask = (command: string, more: Partial<Parameters<typeof openai.ask>[0]> = {}) => openai.ask({ command, model: "m", prompt: "P", timeoutMs: 20000, apiKey: "k", ...more });
  const fails = async (p: Promise<string>) => { try { await p; return "none"; } catch (x) { return (x as Error).message; } };
  pause.ms = 5;

  // the address without /v1
  forgetLearned();
  let sent = serve(s => s.url.includes("/v1/") ? fine() : { status: 404, text: "404 page not found" });
  let retries = 0;
  eq("detour: an address without /v1 is tried with it", [await ask("https://api.example.com", { onRetry: () => retries++ }), sent.map(s => s.url), retries], ["ok", ["https://api.example.com/chat/completions", "https://api.example.com/v1/chat/completions"], 1]);
  await ask("https://api.example.com");
  eq("detour: and remembered for this session", sent.length, 3);
  forgetLearned();
  sent = serve(() => ({ status: 404, text: "404 page not found" }));
  eq("detour: an address that already has a path is left alone", [await fails(ask("https://api.example.com/api/v3")), sent.length], ["NOT_FOUND", 1]);

  // a form the service refuses
  forgetLearned();
  sent = serve(s => "temperature" in (s.body ?? {}) ? { status: 400, text: '{"error":{"message":"temperature is not supported"}}' } : fine());
  eq("detour: a refused form is sent again plainly", [await ask("https://api.example.com/v1"), sent.length, Object.keys(sent[1].body ?? {}).sort()], ["ok", 2, ["messages", "model", "stream"]]);
  await ask("https://api.example.com/v1");
  eq("detour: and this model gets the plain form at once from then on", [sent.length, "temperature" in (sent[2].body ?? {})], [3, false]);
  sent = serve(() => ({ status: 400, text: '{"error":{"message":"bad request"}}' }));
  eq("detour: refused both ways = the service's own words", [await fails(ask("https://api.example.com/v1", { model: "other" })), sent.length], ["HTTP 400: bad request", 2]);

  // thoughts that used up the whole limit
  forgetLearned();
  sent = serve(s => "max_tokens" in (s.body ?? {}) ? fine("", "length") : fine("$x$"));
  eq("detour: nothing but thoughts within the limit → once more without a limit", [await ask("https://api.example.com/v1", { maxTokens: 800 }), sent.length], ["$x$", 2]);
  forgetLearned();
  sent = serve(() => fine("", "length"));
  eq("detour: still nothing = no answer", [await fails(ask("https://api.example.com/v1")), sent.length], ["EMPTY", 2]);

  // too fast / busy: one more try after a short wait
  forgetLearned();
  sent = serve((_s, n) => n === 1 ? { status: 429, text: '{"error":{"message":"rate limit"}}' } : fine());
  eq("detour: 'too fast' is tried once more after a moment", [await ask("https://api.deepseek.com"), sent.length], ["ok", 2]);
  sent = serve(() => ({ status: 503, text: "" }));
  eq("detour: busy twice = busy", [await fails(ask("https://api.deepseek.com")), sent.length], ["SERVER_BUSY", 2]);
  sent = serve(() => ({ status: 429, text: "" }));
  eq("detour: no second try when there is no time left for one", [await fails(ask("https://api.deepseek.com", { timeoutMs: 3000 })), sent.length], ["TOO_FAST", 1]);
  sent = serve(() => ({ status: 402, text: "" }));
  eq("no detour for what a second try cannot fix", [await fails(ask("https://api.deepseek.com")), sent.length], ["NO_CREDIT", 1]);

  // no network; a cut answer
  sent = serve(() => new Error("net::ERR_NAME_NOT_RESOLVED"));
  eq("could not be reached at all", [await fails(ask("https://api.deepseek.com")), sent.length], ["NO_NETWORK", 1]);
  let cut = 0;
  serve(() => fine("first part", "length"));
  eq("a cut answer comes back, marked as cut", [await ask("https://api.deepseek.com", { onCut: () => cut++ }), cut], ["first part", 1]);

  // deep on Qwen: a stream
  forgetLearned();
  sent = serve(s => s.body?.stream ? { status: 200, text: sse } : fine("plain"));
  let model = "";
  eq("Qwen deep: sent as a stream and read as one", [await ask("https://dashscope.aliyuncs.com/compatible-mode/v1", { effort: "high", check: true, onModel: m => { model = m; } }), sent[0].body?.enable_thinking, model], ["$a=b$", true, "q-1"]);
  sent = serve(s => s.body?.stream ? { status: 400, text: '{"error":{"code":"InvalidParameter","message":"stream is not supported"}}' } : fine("plain"));
  eq("Qwen deep refused: once more without thinking", [await ask("https://dashscope.aliyuncs.com/compatible-mode/v1", { effort: "high", model: "x" }), sent[1].body?.enable_thinking, sent[1].body?.stream], ["plain", false, false]);

  sent = serve(s => s.body?.stream ? new Error("net::ERR_INCOMPLETE_CHUNKED_ENCODING") : fine("plain"));
  eq("Qwen deep, the stream cannot be read at all: once more as a plain answer", [await ask("https://dashscope.aliyuncs.com/compatible-mode/v1", { effort: "high", model: "y" }), sent.length, sent[1].body?.stream], ["plain", 2, false]);
  sent = serve(s => s.body?.stream ? { status: 200, text: "" } : fine("plain"));
  eq("Qwen deep, the stream comes back empty: once more as a plain answer", [await ask("https://dashscope.aliyuncs.com/compatible-mode/v1", { effort: "high", model: "z" }), sent.length], ["plain", 2]);

  // the model list
  forgetLearned();
  sent = serve(s => s.url.endsWith("/v1/models") ? { status: 200, text: '{"data":[{"id":"kimi-k3"},{"id":"kimi-embed"}]}' } : { status: 404, text: "" });
  eq("model list: asked with a GET, /v1 found by itself", [await listModels("https://api.moonshot.cn", "k"), sent.map(s => [s.url, s.body])], [["kimi-k3"], [["https://api.moonshot.cn/models", null], ["https://api.moonshot.cn/v1/models", null]]]);
  serve(() => ({ status: 401, text: "" }));
  eq("model list: a wrong key says so", await fails(listModels("https://api.deepseek.com", "bad").then(l => l.join())), "BAD_KEY");

  // the Check button
  const check = async (list: () => Promise<string[]>, answers: (string | Error)[]) => {
    const s = migrateSettings(null);
    s.aiBackend = "openai"; s.aiBaseUrl = "https://api.deepseek.com"; s.aiModel = "deepseek-flash"; s.aiModelDeep = "deepseek-v4-pro";
    const lines: string[] = [], asked: { effort?: string; model?: string }[] = [];
    let saved = 0;
    const okNow = await webCheck({ settings: s, apiKey: () => "sk", list, save: () => { saved++; },
      ask: async (_p, h) => { asked.push({ effort: h.effort, model: h.model }); const a = answers.shift(); if (a instanceof Error) throw a; h.onModel?.("deepseek-flash"); return a ?? "OK"; } }, l => lines.push(l));
    return { s, lines, asked, okNow, saved };
  };
  let c = await check(async () => ["deepseek-flash", "deepseek-v4-pro"], ["OK", "OK"]);
  eq("check: list, a quick answer, a deep answer with its own model", [c.okNow, c.lines.length, c.lines.every(l => l.startsWith("✓")), c.asked, c.s.aiReady, listedModels(c.s), Object.keys(c.s.aiModels)], [true, 3, true, [{ effort: "low" }, { effort: "high", model: "deepseek-v4-pro" }], true, ["deepseek-flash", "deepseek-v4-pro"], [listKey("https://api.deepseek.com")]]);
  eq("check: says the time and the model that answered", [/插入内容（;;）：回答一句用了 [\d.]+ 秒，模型 deepseek-flash/.test(c.lines[1]), /讨论问题（;;;）/.test(c.lines[2])], [true, true]);
  {
    const s = migrateSettings(null), lines: string[] = [];
    s.aiBackend = "openai"; s.aiBaseUrl = "http://localhost:11434/v1";
    await webCheck({ settings: s, apiKey: () => "", list: async () => ["qwen3:4b"], save: () => {}, ask: async () => "OK" }, l => lines.push(l));
    eq("check: a model on this computer: no word of a key", [lines.length, /key/i.test(lines.join("\n")), /1 个模型/.test(lines[0])], [3, false, true]);
  }
  c = await check(async () => { throw new Error("BAD_KEY"); }, []);
  eq("check: a wrong key ends it there, nothing is asked", [c.okNow, c.lines.length, /key/.test(c.lines[0]), c.asked.length, c.s.aiReady], [false, 1, true, 0, false]);
  c = await check(async () => { throw new Error("NOT_FOUND"); }, ["OK", new Error("NO_MODEL")]);
  eq("check: a service without a model list is still asked; a deep answer that fails says why", [c.okNow, c.lines.length, c.lines[0].startsWith("✓"), c.lines[1].startsWith("✗") && /模型/.test(c.lines[1]), c.s.aiReady], [true, 2, true, true, true]);
  c = await check(async () => [], [new Error("NO_CREDIT")]);
  eq("check: a quick answer that fails: not ready, deep is not tried", [c.okNow, c.asked.length, c.s.aiReady, /余额/.test(c.lines[c.lines.length - 1])], [false, 1, false, true]);
  pause.ms = 1500;
  forgetLearned();
})();
g.window = oldWindow;
