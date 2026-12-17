// Reading what a web AI service sent back: the answer (plain JSON, or a stream's lines), the tokens it reports, and
// what went wrong as a short code the rest of TeX Lantern has plain words for (services/ai-errors.ts). The services
// name the same problems differently (a status, a number, a word), so they are told apart here. No Obsidian here.
import type { TokenUsage } from "../usage";

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose | null => (v && typeof v === "object" ? v as Loose : null);
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

/** Tokens as the service reports them (cached input under either name services use). */
export function openAiUsage(u: unknown): TokenUsage | null {
  const o = obj(u);
  if (!o) return null;
  const n = (v: unknown) => (typeof v === "number" ? v : 0);
  if (typeof o.prompt_tokens !== "number" && typeof o.completion_tokens !== "number") return null;
  const cached = n(o.prompt_cache_hit_tokens) || n(obj(o.prompt_tokens_details)?.cached_tokens) || n(o.cached_tokens);
  return { input: Math.max(0, n(o.prompt_tokens) - cached), output: n(o.completion_tokens), cache: cached };
}

/** The service's own code and words for an error, wherever its JSON keeps them. */
function said(text: string): { code: string; msg: string } {
  try {
    const j = obj(JSON.parse(text)) ?? {}, e = obj(j.error);
    const msg = str(e?.message) || (typeof j.error === "string" ? j.error : "") || str(j.message);
    return { code: [str(e?.code), str(e?.type), str(j.code)].filter(Boolean).join(" "), msg };
  } catch { return { code: "", msg: /^\s*</.test(text) ? "" : text.trim() }; }
}

const has = (codes: string, list: string[]) => codes.split(" ").some(c => list.includes(c));
// Zhipu's numbers: sign-in, balance or plan used up, model, rate, content check
const Z_KEY = ["1000", "1001", "1002", "1003", "1004"], Z_CREDIT = ["1113", "1308", "1309", "1310", "1314", "1316", "1317", "1318", "1319", "1320", "1321"];
const Z_MODEL = ["1211", "1212", "1220", "1221", "1222", "1311"], Z_RATE = ["1302", "1305", "1313"], Z_FILTER = ["1301"];

/** Why a request failed, as a code the rest of TeX Lantern understands. */
export function httpError(status: number, text: string): Error {
  const { code, msg } = said(text), all = code + " " + msg;
  const is = (re: RegExp) => re.test(all);
  if (status === 401 || has(code, [...Z_KEY, "permission_error"]) || is(/invalid.?api.?key|incorrect.?api.?key|invalid_authentication|authentication fail/i)) return new Error("BAD_KEY");
  if (status === 402 || has(code, Z_CREDIT) || is(/arrearage|insufficient.?balance|exceeded.{0,6}current.?quota|freetieronly|余额不足|欠费|credit balance is too low/i) || has(code, ["billing_error"])) return new Error("NO_CREDIT");
  if (has(code, Z_FILTER) || is(/content_filter|data.?inspection|sensitive (content|information|word)|敏感/i)) return new Error("FILTERED");
  if (has(code, Z_MODEL) || is(/model.?not.?found|model\.accessdenied|resource_not_found|unknown model|invalid model|model .{0,40}(not exist|not supported|不存在)|模型不存在/i) || (has(code, ["not_found_error"]) && /^model:/i.test(msg))) return new Error("NO_MODEL");
  if (status === 404) return new Error("NOT_FOUND");
  if (status >= 500) return new Error("SERVER_BUSY");
  if (status === 429 || has(code, Z_RATE) || is(/throttl|rate.?limit|limit_requests|overloaded|too many requests/i)) return new Error("TOO_FAST");
  if (status === 403 && !msg) return new Error("BAD_KEY");
  return new Error(`HTTP ${status}${msg ? ": " + msg.replace(/\s+/g, " ").slice(0, 120) : ""}`);
}

/** The service did not take the request as it was written (a field it does not know, a value it refuses). */
/**
 * A request that had pictures was refused because of them: the service says so itself (a model that takes words
 * only). Not guessed from a failure of another kind, and only asked about requests that did send pictures.
 */
export function refusedPictures(status: number, text: string): boolean {
  if (status !== 400 && status !== 422 && status >= 300) return false;
  const { code, msg } = said(text), all = code + " " + msg;
  if (status < 300 && !/"error"/.test(text)) return false;
  return /image|vision|multimodal|multi-modal|多模态|图片|图像/i.test(all) && /support|variant|invalid|not allowed|unknown|expected|unrecognized|cannot|不支持|只支持|无法/i.test(all);
}

export const refusedForm = (code: string) => /^HTTP (400|422)\b/.test(code);

/** What came back. cut = the service stopped at the length limit. */
export interface Reply { text: string; usage: TokenUsage | null; cut: boolean; model: string }

/** A message's text: a string, or a list of parts some services send. Thoughts written into the text are dropped. */
function textOf(content: unknown): string {
  const t = typeof content === "string" ? content
    : Array.isArray(content) ? content.map(p => (typeof p === "string" ? p : str(obj(p)?.text))).join("") : "";
  return t.replace(/^\s*<think>[\s\S]*?<\/think>\s*/, "");
}

/** A stream read after it ended: each "data:" line is one small piece of the answer. */
function readStream(body: string): Reply {
  let text = "", model = "", end = "", usage: TokenUsage | null = null;
  for (const line of body.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    let j: Loose | null = null;
    try { j = obj(JSON.parse(data)); } catch { continue; } // half a line at the very end
    if (!j) continue;
    if (j.error) throw httpError(400, data);
    const c = obj(Array.isArray(j.choices) ? j.choices[0] : null);
    text += str(obj(c?.delta)?.content);
    end = str(c?.finish_reason) || end;
    model = str(j.model) || model;
    usage = openAiUsage(j.usage) ?? usage;
  }
  return settle(text.replace(/^\s*<think>[\s\S]*?<\/think>\s*/, ""), end, usage, model);
}

function settle(text: string, end: string, usage: TokenUsage | null, model: string): Reply {
  const cut = end === "length";
  if (!text.trim()) {
    if (end === "content_filter" || end === "sensitive") throw new Error("FILTERED");
    // Stopped at the length limit before the answer began: the thoughts used it all up
    throw new Error(cut ? "CUT_EMPTY" : "EMPTY");
  }
  return { text, usage, cut, model };
}

/** The answer in a reply's body (status below 400). Throws an Error with a code when there is none. */
export function readReply(body: string): Reply {
  const b = body.trim();
  if (/^data:/m.test(b) && !b.startsWith("{")) return readStream(b);
  let j: Loose | null = null;
  try { j = obj(JSON.parse(b)); } catch { /* not JSON */ }
  // A web page, or anything else that is not an AI service's answer: the address is not the right one
  if (!j) throw new Error("BAD_ADDRESS");
  const c = obj(Array.isArray(j.choices) ? j.choices[0] : null);
  if (!c) throw j.error || j.code ? httpError(400, b) : new Error("BAD_ADDRESS");
  return settle(textOf(obj(c.message)?.content), str(c.finish_reason), openAiUsage(j.usage), str(j.model));
}

/** The model names in a service's list ({"data":[{"id":…}]}). */
export function readModels(body: string): string[] {
  try {
    const j = obj(JSON.parse(body)), data = Array.isArray(j?.data) ? j.data : [];
    return data.map(m => str(obj(m)?.id)).filter(Boolean);
  } catch { return []; }
}
