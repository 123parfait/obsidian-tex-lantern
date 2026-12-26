// The quiet AI check when Obsidian starts: is the chosen Claude Code / Codex still there (for a web API: address and key filled in), which version, signed in,
// is the chosen model still offered? Only version / status commands, never an AI request, so it costs no quota.
// It never changes the user's choice or their yes, and never updates the programs. A problem is only reported
// (the small ⚠ next to the status light shows it); fixing it is one click there. No Obsidian here (tested directly).
import type { AiProvider, ModelChoice } from "./provider";
import { nearby } from "./providers/openai";
import type { CoachSettings } from "../settings/settings";

export type AiProblemKind = "missing" | "signed-out" | "model-gone" | "no-key" | "too-old";
export interface AiProblem { kind: AiProblemKind; provider: AiProvider; exe: string | null; model?: string }

export interface HealthDeps {
  provider: AiProvider | undefined;
  /** The model list shown in the settings (after a refresh, the one read from the program). */
  modelList(p: AiProvider): ModelChoice[];
  refreshModels(p: AiProvider, exe: string, version: string | null): Promise<void>;
  /** The API key for the web service in the settings (web APIs only). */
  apiKey?(): string;
}

/** Check the chosen AI. Returns the problem to show, or null when all is well (or AI is not in use). */
export async function checkAi(s: CoachSettings, deps: HealthDeps): Promise<AiProblem | null> {
  const provider = deps.provider;
  if (!provider || s.aiBackend === "off" || !s.aiConsent) return null; // AI not in use: nothing to check
  if (provider.http) {
    // A web API: ready when its address and key are filled in (whether the key works shows at the first request). A
    // model on this computer or your own network needs no key
    const base = (await provider.version(s.aiBaseUrl)).path, ok = !!base && (!!deps.apiKey?.() || nearby(base));
    s.aiReady = ok;
    return ok ? null : { kind: "no-key", provider, exe: null };
  }
  const v = await provider.version(s.aiCommand);
  if (!v.path) { s.aiReady = false; return { kind: "missing", provider, exe: null }; }
  // A new version may offer other models: read the list again (only then, so start-up stays light)
  if (v.version !== (s.aiModels[provider.id]?.version ?? null)) await deps.refreshModels(provider, v.path, v.version);
  const signed = await provider.signedIn(v.path);
  if (signed === false) { s.aiReady = false; return { kind: "signed-out", provider, exe: v.path }; }
  if (provider.modelsFromProgram && s.aiModel) {
    const list = deps.modelList(provider);
    if (list.length > 1 && !list.some(m => m.id === s.aiModel)) return { kind: "model-gone", provider, exe: v.path, model: s.aiModel };
  }
  // Found (and not signed out): it works again, e.g. after reinstalling. The yes stays the user's own.
  s.aiReady = true;
  return null;
}

/** One line on what is wrong and what one click does. */
export function problemText(p: AiProblem, T: (zh: string, en: string) => string): { reason: string; fix: string } {
  const n = p.provider.name;
  if (p.provider.http) {
    const fix = T("去设置 → TeX Lantern → AI 补全里填", "Fill it in under Settings → TeX Lantern → AI completion");
    return { reason: p.kind === "no-key" ? T("还没填好 AI 服务的地址或 API key", "The AI service address or API key is missing") : T("AI 服务说 API key 不对或已过期", "The AI service says the API key is wrong or expired"), fix };
  }
  if (p.kind === "missing") return { reason: T(`没找到 ${n}（可能被卸载了）`, `${n} was not found (maybe uninstalled)`), fix: T("点一下打开安装窗口", "Click to open the installer") };
  if (p.kind === "too-old") return { reason: T(`${n} 用不了它的模型，多半是版本太旧`, `${n} cannot use its model, most likely it is out of date`), fix: T("点一下打开更新窗口", "Click to open the update") };
  if (p.kind === "signed-out") return { reason: T(`${n} 退出登录了`, `${n} is signed out`), fix: T("点一下打开登录窗口", "Click to open sign-in") };
  return { reason: T(`${n} 里已经没有你选的模型 ${p.model ?? ""}`, `${n} no longer offers the model you picked (${p.model ?? ""})`), fix: T("点一下换回默认模型", "Click to switch to the default model") };
}
