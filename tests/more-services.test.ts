// 0.5.0: more ready-made services for your own API key (OpenAI, Claude, Gemini, OpenRouter) and "Other" with an
// address you type (a model on this computer may need no key). Claude goes through its own API. No real service is
// called: setPost answers like one.
import { eq } from "./harness";
import { API_PRESETS, bodyFor, presetsFor } from "../src/ai/providers/openai-services";
import { forgetLearned, listModels, openai, setPost } from "../src/ai/providers/openai";
import { anthropicBody, anthropicReply } from "../src/ai/providers/anthropic-wire";
import { httpError } from "../src/ai/providers/openai-read";

const how = (id: string) => API_PRESETS.find(p => p.id === id)!.how;
const quick = { model: "m", prompt: "P", effort: "low" as const, maxTokens: 1200 }, deep = { ...quick, effort: "high" as const };

eq("list order: Chinese first lists the Chinese services, English the others; the same services", [presetsFor("zh").map(p => p.id), presetsFor("en").map(p => p.id), presetsFor("en").length === API_PRESETS.length],
  [["deepseek", "qwen", "kimi", "zhipu", "openai", "claude", "gemini", "openrouter"], ["openai", "claude", "gemini", "openrouter", "deepseek", "qwen", "kimi", "zhipu"], true]);
eq("every service says where to get a key", API_PRESETS.every(p => p.keys.startsWith("https://")), true);
const o = bodyFor(how("openai"), quick);
eq("OpenAI quick: no thinking, its own name for the limit, no temperature", [o.reasoning_effort, o.max_completion_tokens, "max_tokens" in o, "temperature" in o], ["none", 1200, false, false]);
eq("OpenAI deep: thinks hard", bodyFor(how("openai"), deep).reasoning_effort, "high");
const gq = bodyFor(how("gemini"), quick);
eq("Gemini quick: thinks as little as it can, room left for it, no temperature", [gq.reasoning_effort, gq.max_tokens, "temperature" in gq], ["low", 3200, false]);
eq("OpenRouter: thinking off for quick, hard for deep", [bodyFor(how("openrouter"), quick).reasoning, bodyFor(how("openrouter"), deep).reasoning, "temperature" in bodyFor(how("openrouter"), quick)], [{ enabled: false }, { effort: "high" }, false]);

// Claude's own API
const cq = anthropicBody(quick), cd = anthropicBody(deep);
eq("Claude quick: low effort, room for its thinking, no temperature", [cq.output_config, cq.max_tokens, "temperature" in cq, typeof cq.system], [{ effort: "low" }, 3200, false, "string"]);
eq("Claude deep: high effort, a long limit", [cd.output_config, cd.max_tokens], [{ effort: "high" }, 16000]);
eq("Claude refused the form: no effort", "output_config" in anthropicBody(quick, true), false);
const msg = (content: unknown[], stop = "end_turn") => JSON.stringify({ type: "message", model: "claude-x", content, stop_reason: stop, usage: { input_tokens: 10, output_tokens: 3, cache_read_input_tokens: 4 } });
eq("Claude answer: text blocks only, tokens", anthropicReply(msg([{ type: "thinking", thinking: "" }, { type: "text", text: "$x$" }])), { text: "$x$", usage: { input: 10, output: 3, cache: 4 }, cut: false, model: "claude-x" });
const code = (f: () => unknown) => { try { f(); return "none"; } catch (x) { return (x as Error).message; } };
eq("Claude answer: cut, empty, declined", [anthropicReply(msg([{ type: "text", text: "half" }], "max_tokens")).cut, code(() => anthropicReply(msg([], "max_tokens"))), code(() => anthropicReply(msg([{ type: "text", text: "no" }], "refusal")))], [true, "CUT_EMPTY", "FILTERED"]);
const err = (status: number, type: string, message: string) => httpError(status, JSON.stringify({ type: "error", error: { type, message } })).message;
eq("Claude errors", [err(401, "authentication_error", "invalid x-api-key"), err(400, "invalid_request_error", "Your credit balance is too low to access the Anthropic API."), err(404, "not_found_error", "model: claude-nope"), err(429, "rate_limit_error", "slow down"), err(529, "overloaded_error", "Overloaded"), err(403, "permission_error", "no access")],
  ["BAD_KEY", "NO_CREDIT", "NO_MODEL", "TOO_FAST", "SERVER_BUSY", "BAD_KEY"]);

const g = globalThis as unknown as { window?: unknown };
const oldWindow = g.window;
g.window = { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (id: number) => clearTimeout(id), setInterval: () => 0, clearInterval: () => {} };
await (async () => {
  const sent: { url: string; headers: Record<string, string>; body: string | null }[] = [];
  setPost(async (url, headers, body) => {
    sent.push({ url, headers, body });
    if (url.endsWith("/models?limit=100") || url.endsWith("/models")) return { status: 200, text: '{"data":[{"id":"claude-opus-5-5"},{"id":"llama3"}]}' };
    if (url.endsWith("/messages")) return { status: 200, text: msg([{ type: "text", text: "ok" }]) };
    return { status: 200, text: JSON.stringify({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }) };
  });
  forgetLearned();
  const a = await openai.ask({ command: "https://api.anthropic.com/v1", model: "claude-opus-5-5", prompt: "P", timeoutMs: 5000, apiKey: "sk-ant", effort: "low" });
  eq("Claude request: its own address, key header and version, no Bearer", [a, sent[0].url, sent[0].headers["x-api-key"], !!sent[0].headers["anthropic-version"], "Authorization" in sent[0].headers], ["ok", "https://api.anthropic.com/v1/messages", "sk-ant", true, false]);
  const ids = await listModels("https://api.anthropic.com/v1", "sk-ant"), got = sent.find(x => x.url.includes("anthropic.com/v1/models"));
  eq("Claude model list: with the key header", [ids, got?.url, got?.headers["x-api-key"]], [["claude-opus-5-5", "llama3"], "https://api.anthropic.com/v1/models?limit=100", "sk-ant"]);
  sent.length = 0;
  const local = await openai.ask({ command: "http://localhost:11434/v1", model: "llama3", prompt: "P", timeoutMs: 5000, apiKey: "" });
  eq("a model on this computer: no key needed, none sent", [local, sent[0].url, "Authorization" in sent[0].headers], ["ok", "http://localhost:11434/v1/chat/completions", false]);
  let noKey = "none";
  try { await openai.ask({ command: "https://api.openai.com/v1", model: "m", prompt: "P", timeoutMs: 5000, apiKey: "" }); } catch (x) { noKey = (x as Error).message; }
  eq("a service on the internet still needs a key", noKey, "BAD_KEY");
})();
g.window = oldWindow;
