// Any service that speaks the OpenAI chat API with the user's own API key: DeepSeek, Qwen (通义千问), Kimi, Zhipu (智谱),
// OpenAI, Gemini, OpenRouter, or an address the user typed; and Claude, through its own API (anthropic-wire.ts).
// The only place TeX Lantern itself goes online: one HTTPS request per AI request, only to the address the user filled
// in, with the same short text the Claude Code / Codex requests carry. Nothing is kept open, nothing else is sent.
// Works on phones and tablets too (no program to start). How each service wants its requests: openai-services.ts;
// reading answers and errors: openai-read.ts.
import { requestUrl } from "obsidian";
import { NO_IMAGES } from "../provider";
import type { AiProvider, AskOptions, ModelChoice } from "../provider";
import { LANG } from "../../i18n";
import { LOCAL_MODELS, PLAIN, apiBase, bodyFor, chatModels, presetOf, streams } from "./openai-services";
import { httpError, readModels, readReply, refusedForm, refusedPictures } from "./openai-read";
import { table, trouble } from "../quota/quota";
import { webWay } from "../quota/web";
import { anthropicBody, anthropicHeaders, anthropicReply } from "./anthropic-wire";

export { API_PRESETS, apiBase, presetOf, presetsFor } from "./openai-services";
export type { ApiPreset } from "./openai-services";
export { httpError, openAiUsage } from "./openai-read";

/** One request: status and body text. body null = a GET. Replaced in tests. */
export type Post = (url: string, headers: Record<string, string>, body: string | null) => Promise<{ status: number; text: string }>;
let post: Post = async (url, headers, body) => {
  const r = await requestUrl(body === null ? { url, method: "GET", headers, throw: false } : { url, method: "POST", contentType: "application/json", headers, body, throw: false });
  return { status: r.status, text: r.text };
};
export const setPost = (p: Post) => { post = p; };

/** Could not be reached at all (no network, a wrong host name): told apart from an answer that says no. */
const send: Post = (url, headers, body) => post(url, headers, body).catch(() => { throw new Error("NO_NETWORK"); });

/** How long to wait before the one second try when a service says "too fast" or "busy" (ms). Shorter in tests. */
export const pause = { ms: 1500 };

// Learned from the answers of this session, so the same detour is not taken twice: addresses that wanted "/v1"
// added, and address + model pairs that only took the plain form.
const roots = new Map<string, string>(), plainOnly = new Set<string>();
export const forgetLearned = () => { roots.clear(); plainOnly.clear(); };

const bare = (base: string) => /^https?:\/\/[^/]+$/.test(base);
/** How the key is sent: Anthropic's own API wants it in a header of its own. */
const keyHeaders = (own: boolean, key: string): Record<string, string> => (own ? anthropicHeaders(key) : key ? { Authorization: "Bearer " + key } : {});
/** A model on this computer or in your own network (only those may use http): it may need no key at all. */
export const nearby = (base: string) => base.startsWith("http://");

async function ask(o: AskOptions): Promise<string> {
  const base = apiBase(o.command);
  if (!base) throw new Error("NO_ADDRESS");
  if (!o.apiKey && !nearby(base)) throw new Error("BAD_KEY");
  const preset = presetOf(base), how = preset?.how ?? PLAIN, own = how.wire === "anthropic", headers = keyHeaders(own, o.apiKey ?? "");
  const a = { model: o.model || (preset?.models[0] ?? ""), prompt: o.prompt, effort: o.effort, maxTokens: o.maxTokens, images: o.images };
  const memo = base + "|" + a.model + "|" + (o.effort ?? "low"), until = o.deadline ?? Date.now() + o.timeoutMs;
  let root = roots.get(base) ?? base, plain = plainOnly.has(memo), waited = false, timer = 0;
  // You cancelled: the wait ends now (a request already sent cannot be called back; its answer is dropped)
  const late = new Promise<never>((_, no) => { timer = window.setTimeout(() => no(new Error("timeout")), o.timeoutMs); o.onStop?.(() => no(new Error("cancelled"))); });
  late.catch(() => { /* raced below */ });
  try {
    for (let tries = 0; ; tries++) {
      const stream = streams(how, a, plain);
      const sending = own ? send(root + "/messages", headers, JSON.stringify(anthropicBody(a, plain)))
        : send(root + "/chat/completions", headers, JSON.stringify(bodyFor(how, a, plain)));
      sending.catch(() => { /* raced below; it may still fail after the wait is over */ });
      let r: { status: number; text: string };
      try { r = await Promise.race([sending, late]); } catch (e) {
        // A stream that could not be read at all (some networks and devices cut them): once more as a plain answer
        if ((e as Error).message !== "NO_NETWORK" || !stream) throw e;
        plain = true; o.onRetry?.();
        continue;
      }
      try {
        // It takes words only and says so: the one who asked sends it again without the pictures
        if (a.images?.length && refusedPictures(r.status, r.text)) throw new Error(NO_IMAGES);
        if (r.status >= 400) throw httpError(r.status, r.text);
        const reply = own ? anthropicReply(r.text) : readReply(r.text);
        if (root !== base) roots.set(base, root);
        if (plain) plainOnly.add(memo);
        o.onUsage?.(reply.usage);
        if (o.check && reply.model) o.onModel?.(reply.model);
        if (reply.cut) o.onCut?.();
        return reply.text;
      } catch (e) {
        const code = (e as Error).message;
        // One detour per kind, each a request of its own: the address without "/v1", a form the service refuses
        // (or thoughts that used up the whole length limit, or a stream that came back unreadable), a service
        // that says "too fast" or "busy"
        if (tries < 3 && r.status === 404 && root === base && bare(base)) root = base + "/v1";
        else if (tries < 3 && !plain && (refusedForm(code) || code === "CUT_EMPTY" || (stream && (code === "BAD_ADDRESS" || code === "EMPTY")))) plain = true;
        else if (!waited && (code === "TOO_FAST" || code === "SERVER_BUSY") && until - Date.now() > pause.ms + 4000) {
          waited = true;
          await Promise.race([new Promise(ok => window.setTimeout(ok, pause.ms)), late]);
        } else throw code === "CUT_EMPTY" ? new Error("EMPTY") : e;
        o.onRetry?.();
      }
    }
  } finally { window.clearTimeout(timer); }
}

/**
 * The models this key may use, as the service itself lists them (GET {address}/models: no AI request, costs
 * nothing). Throws the same codes as a request; a service without such a list throws NOT_FOUND or BAD_ADDRESS.
 */
export async function listModels(command: string, apiKey: string): Promise<string[]> {
  const base = apiBase(command);
  if (!base) throw new Error("NO_ADDRESS");
  if (!apiKey && !nearby(base)) throw new Error("BAD_KEY");
  const own = presetOf(base)?.how.wire === "anthropic";
  const get = (root: string) => send(root + "/models" + (own ? "?limit=100" : ""), keyHeaders(own, apiKey), null);
  let r = await get(roots.get(base) ?? base);
  if (r.status === 404 && bare(base) && !roots.has(base)) r = await get(base + "/v1");
  if (r.status >= 400) throw httpError(r.status, r.text);
  const ids = readModels(r.text);
  if (!ids.length) throw new Error("BAD_ADDRESS");
  return chatModels(ids);
}

/**
 * The models offered for an address: a ready-made service's own picks first, then what the service listed for this
 * key at the last Check (listed). None for an address the user filled in and never checked.
 */
export function modelsFor(base: string | null, listed: string[] = []): ModelChoice[] {
  const picks = presetOf(base ?? "")?.models ?? [];
  return [...new Set([...picks, ...listed])].map((id, i) => ({ id, label: { zh: id + (i === 0 && picks.length ? "（推荐：快、便宜）" : ""), en: id + (i === 0 && picks.length ? " (recommended: fast, cheap)" : "") } }));
}

export const openai: AiProvider = {
  id: "openai",
  get name() { return LANG === "en" ? "Your own API key (OpenAI, Claude, Gemini, DeepSeek…)" : "用自己的 API key（DeepSeek、通义千问、OpenAI、Claude…）"; },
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
  about(base) {
    const p = presetOf(base), local = LOCAL_MODELS.find(m => m.base === base);
    if (p) return { title: p.short ?? (LANG === "en" ? p.name.en : p.name.zh).replace(/[（(].*$/, "").trim(), page: p.usage ?? p.keys };
    let host = base;
    try { host = new URL(base).host; } catch { /* as it was typed */ }
    return { title: local?.name ?? host, page: null };
  },
  async quota({ command, apiKey, timeoutMs }) {
    const base = apiBase(command) ?? "", way = webWay(base);
    if (nearby(base)) return { kind: "local" };
    if (!way) return null;
    if (!apiKey) throw new Error("BAD_KEY");
    let timer = 0;
    const late = new Promise<never>((_, no) => { timer = window.setTimeout(() => no(new Error("timeout")), timeoutMs); });
    try {
      const r = await Promise.race([send(way.url, keyHeaders(false, apiKey), null), late]);
      if (r.status >= 400) throw httpError(r.status, r.text);
      let j: unknown;
      try { j = JSON.parse(r.text); } catch { throw trouble("ODD"); }
      const t = table(j);
      if (!t) throw trouble("ODD");
      return way.read(t);
    } finally { window.clearTimeout(timer); }
  },
};
