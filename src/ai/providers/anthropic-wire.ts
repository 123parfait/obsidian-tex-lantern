// Claude with the user's own Anthropic API key, through Anthropic's own Messages API (POST {base}/messages). Same job
// as the OpenAI-style services next to it: one request, one answer, nothing kept open. Written by hand because the
// request must go through Obsidian's own request function (it works on phones too). Current Claude models always
// think; "effort" says how hard: low for ";;", high for ";;;". No Obsidian here.
import type { BodyAsk } from "./openai-services";
import type { TokenUsage } from "../usage";
import { httpError, type Reply } from "./openai-read";

const VERSION = "2026-10-21";
const SYSTEM = "You help write notes in Obsidian (Markdown + LaTeX). Follow the instructions in the message exactly and reply with only what they ask for.";
/** Room for the model's own thinking on top of the answer's length limit (thinking counts into it). */
const THINK_ROOM = 2000, DEEP_MAX = 16000;

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose | null => (v && typeof v === "object" ? v as Loose : null);
const num = (v: unknown) => (typeof v === "number" ? v : 0);

export const anthropicHeaders = (key: string): Record<string, string> => ({ "x-api-key": key, "anthropic-version": VERSION });

/** The request body. plain = the service refused the full form: no effort setting. */
export function anthropicBody(a: BodyAsk, plain = false): Loose {
  const deep = a.effort === "high";
  const body: Loose = { model: a.model, max_tokens: deep ? DEEP_MAX : (a.maxTokens ?? 800) + THINK_ROOM, system: SYSTEM,
    messages: [{ role: "user", content: a.images?.length ? [...a.images.map(i => ({ type: "image", source: { type: "base64", media_type: i.mime, data: i.data } })), { type: "text", text: a.prompt }] : a.prompt }] };
  if (!plain) body.output_config = { effort: deep ? "high" : "low" };
  return body;
}

export function anthropicUsage(u: unknown): TokenUsage | null {
  const o = obj(u);
  if (!o || typeof o.input_tokens !== "number") return null;
  return { input: num(o.input_tokens) + num(o.cache_creation_input_tokens), output: num(o.output_tokens), cache: num(o.cache_read_input_tokens) };
}

/** The answer in a reply's body (status below 400): its text blocks; thinking blocks are left out. */
export function anthropicReply(body: string): Reply {
  let j: Loose | null = null;
  try { j = obj(JSON.parse(body)); } catch { /* not JSON */ }
  if (!j) throw new Error("BAD_ADDRESS");
  if (j.type === "error") throw httpError(400, body);
  if (!Array.isArray(j.content)) throw new Error("BAD_ADDRESS");
  const text = j.content.map(b => { const t = obj(b); return t?.type === "text" && typeof t.text === "string" ? t.text : ""; }).join("");
  const stop = typeof j.stop_reason === "string" ? j.stop_reason : "";
  if (stop === "refusal") throw new Error("FILTERED");
  if (!text.trim()) throw new Error(stop === "max_tokens" ? "CUT_EMPTY" : "EMPTY");
  return { text, usage: anthropicUsage(j.usage), cut: stop === "max_tokens", model: typeof j.model === "string" ? j.model : "" };
}
