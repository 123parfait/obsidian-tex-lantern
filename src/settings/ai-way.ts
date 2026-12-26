// The first question of the AI settings (design baseline 1.0, "AI 设置的第一屏要简单"): one choice in plain words,
// and only then the details of that way (which program, which service, address, model).
//   cli   an AI program already on this computer (Claude Code, Codex, or one through ACP): your own subscription
//   key   your own API key for a web service (DeepSeek, OpenAI, Gemini…)
//   local a model on this computer (Ollama, LM Studio): nothing leaves it
//   off   no AI for now (formulas, tables and the typing help work the same)
import { apiBase, nearby, presetOf, API_PRESETS } from "../ai/providers/openai";
import { getProvider, listProviders } from "../ai/providers";
import { platform } from "../platform";
import { type CoachSettings, aiOff, aiShown, chooseAi } from "./settings";

export type AiWay = "cli" | "key" | "local" | "off";

/** Local model programs and the address each listens on (OpenAI-compatible, plain http on this computer). */
export const LOCAL_MODELS = [
  { id: "ollama", name: "Ollama", base: "http://localhost:11434/v1", site: "https://ollama.com" },
  { id: "lmstudio", name: "LM Studio", base: "http://localhost:1234/v1", site: "https://lmstudio.ai" },
];

/** The ways this device offers: programs and local models only on a computer. */
export const aiWays = (): AiWay[] => (platform.cli ? ["cli", "key", "local", "off"] : ["key", "off"]);

const webId = () => listProviders().find(p => p.http)?.id ?? "openai";
const isLocal = (s: CoachSettings) => { const b = apiBase(s.aiBaseUrl) ?? s.aiBaseUrl; return !!b && nearby(b); };

/** Which way the settings stand at now. */
export function aiWayOf(s: CoachSettings): AiWay {
  const shown = aiShown(s);
  if (shown === "off") return "off";
  const pr = getProvider(shown);
  if (!pr) return "off";
  if (!pr.http) return "cli";
  return isLocal(s) && platform.cli ? "local" : "key";
}

/**
 * Take a way. Picking one is your yes to use it (as picking an AI always was); "off" sends nothing and keeps what was
 * chosen. `webReady` says whether a web service would be ready with the address and key it has.
 */
export function chooseWay(s: CoachSettings, way: AiWay, webReady: () => boolean) {
  if (way === "off") { aiOff(s); return; }
  if (way === "cli") {
    const was = getProvider(s.aiBackend);
    const pr = was && !was.http ? was : listProviders().find(p => !p.http && !p.advanced);
    if (!pr) return;
    chooseAi(s, pr.id, pr.id === s.aiBackend ? s.aiModel : pr.defaultModel ?? "", pr.id === s.aiBackend ? s.aiReady : null);
    return;
  }
  const id = webId(), same = s.aiBackend === id;
  if (way === "key" && (!s.aiBaseUrl || isLocal(s))) { s.aiBaseUrl = API_PRESETS[0].base; chooseAi(s, id, API_PRESETS[0].models[0], null); }
  else if (way === "local" && !isLocal(s)) { s.aiBaseUrl = LOCAL_MODELS[0].base; chooseAi(s, id, "", null); }
  else chooseAi(s, id, same ? s.aiModel : presetOf(s.aiBaseUrl)?.models[0] ?? "", null);
  s.aiReady = webReady();
}
