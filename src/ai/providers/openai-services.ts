// The ready-made web AI services, and how each one wants a request written. They all speak the OpenAI chat API, but
// they differ exactly where it matters here: most of their models think before they answer unless told not to, and
// each service has its own switch for that. A quick request (";;") turns thinking off (or as low as it goes), so the
// answer is fast and the length limit is not used up by thoughts; a deep one (";;;") turns it on.
// Checked against each service's own API pages in December 2026. No Obsidian here.
import type { AskImage, Effort } from "../provider";

type Extra = Record<string, unknown>;

/** How one service wants its requests. */
export interface Dialect {
  /** Added to a quick request: no thinking (or as little as the service allows). */
  quick: Extra;
  /** Added to a deep request: think first. */
  deep: Extra;
  /** What is still added when the service refused a request written with the fields above. */
  plain?: Extra;
  /** A deep request is sent as a stream: this service only thinks in a stream. */
  deepStream?: boolean;
  /** The service's own name for the longest answer, where it is not "max_tokens". */
  maxKey?: string;
  /** Thinking cannot be turned off: this many tokens are left for it on top of the answer's own limit. */
  thinkRoom?: number;
  /** The models choose their own temperature: never send one. */
  noTemp?: boolean;
  /** Not the OpenAI chat API but the service's own (anthropic-wire.ts). */
  wire?: "anthropic";
}

/** A service nothing is known about (an address the user typed): the plain OpenAI form. */
export const PLAIN: Dialect = { quick: {}, deep: {} };

/** Picking a ready-made service fills in the address and a fast, cheap model. */
export interface ApiPreset { id: string; name: { zh: string; en: string }; base: string; models: string[]; how: Dialect; home?: "zh";
  /** Where you get a key (the service's own console). */
  keys: string;
  /** Its short name on the 「额度」 card, where `name` is too long for a row. */
  short?: string;
  /** Its own page about what you used or have left (not given = `keys`). */
  usage?: string }

export const API_PRESETS: ApiPreset[] = [
  // home "zh": listed first when TeX Lantern speaks Chinese, after the others in English (nothing else differs)
  { id: "deepseek", home: "zh", name: { zh: "DeepSeek", en: "DeepSeek" }, keys: "https://platform.deepseek.com", usage: "https://platform.deepseek.com/usage", base: "https://api.deepseek.com", models: ["deepseek-flash", "deepseek-v4-pro"],
    how: { quick: { thinking: { type: "disabled" } }, deep: { thinking: { type: "enabled" }, reasoning_effort: "high" } } },
  { id: "qwen", home: "zh", name: { zh: "通义千问（阿里云百炼）", en: "Qwen (Alibaba Cloud)" }, keys: "https://bailian.console.aliyun.com", usage: "https://bailian.console.aliyun.com/cn-beijing/costing-balance/free-quota", base: "https://dashscope.aliyuncs.com/compatible-mode/v1", models: ["qwen-flash", "qwen-plus", "qwen3.8-max"],
    // Without a stream this service refuses a request that does not say "no thinking"
    how: { quick: { enable_thinking: false }, deep: { enable_thinking: true }, plain: { enable_thinking: false }, deepStream: true } },
  { id: "kimi", home: "zh", name: { zh: "Kimi（月之暗面）", en: "Kimi (Moonshot)" }, keys: "https://platform.moonshot.cn", base: "https://api.moonshot.cn/v1", models: ["kimi-k3.1-pro-highspeed", "kimi-k3.1-pro", "kimi-k3"],
    // These models always think: only how hard can be chosen
    how: { quick: { reasoning_effort: "low" }, deep: { reasoning_effort: "high" }, maxKey: "max_completion_tokens", thinkRoom: 4000 } },
  { id: "zhipu", home: "zh", name: { zh: "智谱 GLM", en: "Zhipu GLM" }, keys: "https://open.bigmodel.cn", base: "https://open.bigmodel.cn/api/paas/v4", models: ["glm-5.3-flash", "glm-5.4"],
    how: { quick: { thinking: { type: "disabled" } }, deep: { thinking: { type: "enabled" } } } },
  { id: "openai", name: { zh: "OpenAI（GPT）", en: "OpenAI (GPT)" }, keys: "https://platform.openai.com/api-keys", short: "OpenAI", usage: "https://platform.openai.com/usage", base: "https://api.openai.com/v1", models: ["gpt-6-luna"],
    how: { quick: { reasoning_effort: "none" }, deep: { reasoning_effort: "high" }, maxKey: "max_completion_tokens", noTemp: true } },
  // Claude through its own API (the OpenAI-style door Anthropic keeps is only meant for trying things out)
  { id: "claude", name: { zh: "Claude（Anthropic）", en: "Claude (Anthropic)" }, keys: "https://platform.claude.com", short: "Claude API", usage: "https://platform.claude.com/spending/api-usage", base: "https://api.anthropic.com/v1", models: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
    how: { quick: {}, deep: {}, wire: "anthropic" } },
  // Gemini 3 models always think a little: only how much can be chosen
  { id: "gemini", name: { zh: "Gemini（Google）", en: "Gemini (Google)" }, keys: "https://aistudio.google.com/apikey", short: "Gemini API", usage: "https://aistudio.google.com/billing", base: "https://generativelanguage.googleapis.com/v1beta/openai", models: ["gemini-3.8-flash"],
    how: { quick: { reasoning_effort: "low" }, deep: { reasoning_effort: "high" }, thinkRoom: 2000, noTemp: true } },
  // One key for many services' models (names are "maker/model")
  { id: "openrouter", name: { zh: "OpenRouter（一个 key 用多家模型）", en: "OpenRouter (one key, many models)" }, keys: "https://openrouter.ai/settings/keys", short: "OpenRouter", usage: "https://openrouter.ai/settings/credits", base: "https://openrouter.ai/api/v1", models: ["openai/gpt-5.4-mini"],
    how: { quick: { reasoning: { enabled: false } }, deep: { reasoning: { effort: "high" } }, noTemp: true } },
];

/** Local model programs and the address each listens on (OpenAI-compatible, plain http on this computer). */
export const LOCAL_MODELS = [
  { id: "ollama", name: "Ollama", base: "http://localhost:11434/v1", site: "https://ollama.com" },
  { id: "lmstudio", name: "LM Studio", base: "http://localhost:1234/v1", site: "https://lmstudio.ai" },
];

/** The ready-made services in the order the setup window lists them: the language you use decides which come first. */
export const presetsFor = (lang: string): ApiPreset[] =>
  lang === "en" ? [...API_PRESETS.filter(p => !p.home), ...API_PRESETS.filter(p => p.home)] : [...API_PRESETS.filter(p => p.home), ...API_PRESETS.filter(p => !p.home)];

/** The address as typed, if it is a web address: https, or http for a model on this computer or in your own network. */
export function apiBase(typed: string): string | null {
  const t = typed.trim().replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
  if (/^https:\/\/[^\s/]+\.[^\s/]+/.test(t)) return t;
  const own = /^http:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[a-z0-9-]+\.local)(:\d+)?(\/\S*)?$/i;
  return own.test(t) ? t : null;
}

/** Which ready-made service an address belongs to (null = one the user filled in). */
export const presetOf = (base: string): ApiPreset | null => API_PRESETS.find(p => apiBase(base) === p.base) ?? null;

const SYSTEM = "You help write notes in Obsidian (Markdown + LaTeX). Follow the instructions in the message exactly and reply with only what they ask for.";

export interface BodyAsk { model: string; prompt: string; effort?: Effort; maxTokens?: number; images?: AskImage[] }

/** The user's message: the words, then the pictures as data addresses (the OpenAI way most services take). */
const userContent = (a: BodyAsk) => (a.images?.length
  ? [{ type: "text", text: a.prompt }, ...a.images.map(i => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.data}` } }))]
  : a.prompt);

/** A deep request to this service goes out as a stream. */
export const streams = (how: Dialect, a: BodyAsk, plain: boolean): boolean => !plain && a.effort === "high" && !!how.deepStream;

/**
 * The request body. plain = the service refused the full form (or cut the answer before it began): only what every
 * OpenAI-style service takes, with no length limit, so thoughts cannot use it up.
 */
export function bodyFor(how: Dialect, a: BodyAsk, plain = false): Extra {
  const deep = a.effort === "high", stream = streams(how, a, plain);
  const body: Extra = { model: a.model, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: userContent(a) }], stream };
  if (plain) return { ...body, ...how.plain };
  Object.assign(body, deep ? how.deep : how.quick);
  const thinks = deep ? Object.keys(how.deep).length > 0 : !!how.thinkRoom;
  // Thinking models choose their own temperature (some refuse one); a deep answer with thinking gets no length
  // limit, because the service counts the thoughts into it
  if (!thinks && !how.noTemp) body.temperature = 0.2;
  if (!(deep && thinks)) body[how.maxKey ?? "max_tokens"] = (a.maxTokens ?? 800) + (how.thinkRoom ?? 0);
  if (stream) body.stream_options = { include_usage: true };
  return body;
}

/** Names in a service's model list that are not for writing text (speech, pictures, search helpers…). */
const NOT_CHAT = /embed|rerank|tts|asr|speech|audio|voice|image|video|ocr|whisper|paraformer|sambert|cosyvoice|wan\d|wanx|cogview|cogvideo|flux|diffusion|moderation|realtime|omni|-mt-|translate|farui|character|autoglm/i;

/** A service's own list of models → the ones worth offering, in its order (at most 40). */
export function chatModels(ids: string[]): string[] {
  return [...new Set(ids.filter(id => id && id.length < 80 && !NOT_CHAT.test(id)))].slice(0, 40);
}
