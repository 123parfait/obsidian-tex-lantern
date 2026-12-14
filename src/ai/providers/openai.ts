// Any service that speaks the OpenAI chat API with the user's own API key: DeepSeek, Qwen (通义千问), Kimi, Zhipu (智谱)…
// The only place TeX Lantern itself goes online: one HTTPS request per AI request, only to the address the user filled
// in, with the same short text the Claude Code / Codex requests carry. Nothing is kept open, nothing else is sent.
import { requestUrl } from "obsidian";
import type { AiProvider, AskOptions, ModelChoice } from "../provider";
import type { TokenUsage } from "../usage";
import { LANG } from "../../i18n";

/** Ready-made services: picking one fills in the address and a fast, cheap model. */
export interface ApiPreset { id: string; name: { zh: string; en: string }; base: string; models: string[] }
export const API_PRESETS: ApiPreset[] = [
  { id: "deepseek", name: { zh: "DeepSeek", en: "DeepSeek" }, base: "https://api.deepseek.com", models: ["deepseek-flash", "deepseek-v4-pro"] },
  { id: "qwen", name: { zh: "通义千问（阿里云百炼）", en: "Qwen (Alibaba Cloud)" }, base: "https://dashscope.aliyuncs.com/compatible-mode/v1", models: ["qwen-plus", "qwen-flash", "qwen-max"] },
  { id: "kimi", name: { zh: "Kimi（月之暗面）", en: "Kimi (Moonshot)" }, base: "https://api.moonshot.cn/v1", models: ["kimi-k3.1-pro-highspeed", "kimi-k3.1-pro", "kimi-k3"] },
  { id: "zhipu", name: { zh: "智谱 GLM", en: "Zhipu GLM" }, base: "https://open.bigmodel.cn/api/paas/v4", models: ["glm-5.3-flash", "glm-5.4"] },
];

/** The address as typed, if it is a web address (https, or http for a model running on this computer). */
export function apiBase(typed: string): string | null {
  const t = typed.trim().replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
  if (!/^https:\/\/[^\s/]+\.[^\s/]+/.test(t) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(t)) return null;
  return t;
}

/** Which ready-made service an address belongs to (null = one the user filled in). */
export const presetOf = (base: string): ApiPreset | null => API_PRESETS.find(p => apiBase(base) === p.base) ?? null;

/** Tokens as the service reports them (cached input under either name services use). */
export function openAiUsage(u: unknown): TokenUsage | null {
  if (!u || typeof u !== "object") return null;
  const o = u as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" ? v : 0);
  if (typeof o.prompt_tokens !== "number" && typeof o.completion_tokens !== "number") return null;
  const cached = n(o.prompt_cache_hit_tokens) || n((o.prompt_tokens_details as Record<string, unknown> | undefined)?.cached_tokens);
  return { input: n(o.prompt_tokens) - cached, output: n(o.completion_tokens), cache: cached };
}

/** One POST: status and body text. Replaced in tests. */
export type Post = (url: string, headers: Record<string, string>, body: string) => Promise<{ status: number; text: string }>;
let post: Post = async (url, headers, body) => {
  const r = await requestUrl({ url, method: "POST", contentType: "application/json", headers, body, throw: false });
  return { status: r.status, text: r.text };
};
export const setPost = (p: Post) => { post = p; };

const SYSTEM = "You help write notes in Obsidian (Markdown + LaTeX). Follow the instructions in the message exactly and reply with only what they ask for.";

/** Why a request failed, as an error the rest of TeX Lantern understands. */
export function httpError(status: number, text: string): Error {
  if (status === 401 || status === 403) return new Error("BAD_KEY");
  if (status === 402 || /insufficient|balance|quota|欠费|余额/i.test(text) && status === 429) return new Error("NO_CREDIT");
  if (status === 429) return new Error("TOO_FAST");
  if (status === 404) return new Error("NOT_FOUND");
  let msg = "";
  try {
    const j = JSON.parse(text) as { error?: { message?: unknown } | string; message?: unknown };
    const m = typeof j.error === "object" ? j.error?.message : j.error ?? j.message;
    msg = typeof m === "string" ? m : "";
  } catch { msg = text; }
  return new Error(`HTTP ${status}${msg ? ": " + msg.slice(0, 120) : ""}`);
}

async function ask({ command, model, prompt, timeoutMs, onUsage, apiKey }: AskOptions): Promise<string> {
  const base = apiBase(command);
  if (!base) throw new Error("NO_ADDRESS");
  if (!apiKey) throw new Error("BAD_KEY");
  const body = JSON.stringify({ model: model || (presetOf(base)?.models[0] ?? ""), temperature: 0.2, max_tokens: 800, stream: false,
    messages: [{ role: "system", content: SYSTEM }, { role: "user", content: prompt }] });
  let timer = 0;
  const late = new Promise<never>((_, no) => { timer = window.setTimeout(() => no(new Error("timeout")), timeoutMs); });
  try {
    const r = await Promise.race([post(base + "/chat/completions", { Authorization: "Bearer " + apiKey }, body), late]);
    if (r.status >= 400) throw httpError(r.status, r.text);
    const j = JSON.parse(r.text) as { choices?: { message?: { content?: unknown } }[]; usage?: unknown };
    onUsage?.(openAiUsage(j.usage));
    const content = j.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("empty answer");
    return content;
  } finally { window.clearTimeout(timer); }
}

/** The models offered for an address (a ready-made service's own list; none for one the user filled in). */
export const modelsFor = (base: string | null): ModelChoice[] =>
  (presetOf(base ?? "")?.models ?? []).map((id, i) => ({ id, label: { zh: id + (i === 0 ? "（推荐：快、便宜）" : ""), en: id + (i === 0 ? " (recommended: fast, cheap)" : "") } }));

export const openai: AiProvider = {
  id: "openai",
  get name() { return LANG === "en" ? "OpenAI-compatible API (DeepSeek, Qwen, Kimi, Zhipu…)" : "兼容 OpenAI 的接口（DeepSeek、通义千问、Kimi、智谱…）"; },
  http: true,
  defaultModel: "",
  modelHint: { zh: "选快一点的小模型就够用；按次数和字数扣你在那个服务的余额", en: "A small fast model is enough; it is billed per use from your balance with that service" },
  installCommand: "",
  models: async exe => modelsFor(exe),
  modelsFromProgram: false,
  version: async configured => ({ path: apiBase(configured), version: null }),
  signedIn: async () => null,
  inspect: async configured => ({ path: apiBase(configured), version: null, signedIn: null, onPath: false }),
  command: () => "",
  ask,
  stop() { /* nothing kept open */ },
};
