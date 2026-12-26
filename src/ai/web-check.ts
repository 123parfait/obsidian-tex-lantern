// The Check button for a web AI service (your own API key): is the address right, does the key work, which models
// may it use, and does one quick (";;") and one deep (";;;") answer really come back. The list of models is asked
// first because it costs nothing; the two answers use a tiny bit of your balance. No Obsidian here (tested directly).
import type { AskHow } from "./client";
import type { CoachSettings } from "../settings/settings";
import { apiBase } from "./providers/openai-services";
import { T } from "../i18n";
import { aiHintText } from "../i18n/ai-errors";

export interface WebCheckDeps {
  settings: CoachSettings;
  apiKey(): string;
  /** The models the service lists for this key (throws a code when it cannot). */
  list(base: string, key: string): Promise<string[]>;
  ask(prompt: string, how: AskHow): Promise<string>;
  save(): void;
}

/** Where the models a service listed are kept in the settings (one list per address). */
export const listKey = (base: string) => "api:" + (apiBase(base) ?? "");
/** The models the service listed for this address at the last Check. */
export const listedModels = (s: CoachSettings): string[] => (s.aiModels[listKey(s.aiBaseUrl)]?.list ?? []).map(m => m.id);

const why = (e: unknown) => aiHintText(e instanceof Error ? e.message : String(e)).replace(/^⚠\s*/, "");

/** Runs the check, saying one line per step. True when a quick answer came back (the service works). */
export async function webCheck(d: WebCheckDeps, say: (line: string) => void): Promise<boolean> {
  const s = d.settings, base = apiBase(s.aiBaseUrl), key = d.apiKey();
  if (!base) { say(T("✗ 还没填地址（https 开头），或地址写得不对", "✗ No address yet (it starts with https), or it is not a valid one")); return false; }
  if (!key && !base.startsWith("http://")) { say(T("✗ 还没填 API key", "✗ No API key yet")); return false; }
  try {
    const ids = await d.list(base, key);
    s.aiModels[listKey(base)] = { version: null, list: ids.map(id => ({ id, label: { zh: id, en: id } })) };
    if (!key) say(T(`✓ 连上了，它有 ${ids.length} 个模型（已放进下面的模型列表）`, `✓ Connected; it has ${ids.length} models (now in the model list below)`));
    else say(T(`✓ 地址和 key 没问题，这个 key 能用 ${ids.length} 个模型（已放进下面的模型列表）`, `✓ Address and key are fine; this key may use ${ids.length} models (now in the model list below)`));
  } catch (e) {
    const code = (e as Error).message;
    // A wrong key, no network or no credit ends the check; a service that simply has no model list does not
    if (["BAD_KEY", "NO_NETWORK", "NO_CREDIT"].includes(code)) { say("✗ " + why(e)); if (code === "BAD_KEY") { s.aiReady = false; d.save(); } return false; }
  }
  const one = async (label: string, how: AskHow): Promise<boolean> => {
    const t0 = Date.now();
    let model = "";
    try {
      await d.ask("Reply with exactly: OK", { ...how, kind: "test", check: true, onModel: m => { model = m; } });
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      say(T(`✓ ${label}：回答一句用了 ${sec} 秒${model ? `，模型 ${model}` : ""}`, `✓ ${label}: one answer took ${sec} s${model ? `, model ${model}` : ""}`));
      return true;
    } catch (e) { say(`✗ ${label}${T("：", ": ")}${why(e)}`); return false; }
  };
  const quick = await one(T("插入内容（;;）", "Insert (;;)"), { timeoutMs: 40000, effort: "low", maxTokens: 200 });
  if (quick) await one(T("讨论问题（;;;）", "Ask (;;;)"), { timeoutMs: 120000, effort: "high", model: s.aiModelDeep ?? undefined, maxTokens: 200 });
  s.aiReady = quick;
  d.save();
  return quick;
}
