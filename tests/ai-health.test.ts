// The quiet AI check at start-up (src/services/ai-health.ts): only version / status commands, never a request;
// the user's choice and their yes are never changed; only real problems are reported.
import { eq } from "./harness";
import { checkAi, problemText } from "../src/ai/health";
import { openai } from "../src/ai/providers/openai";
import { readSignIn } from "../src/ai/cli/setup";
import { migrateSettings } from "../src/settings/settings";
import type { AiProvider, ModelChoice } from "../src/ai/provider";

function fake(o: { path?: string | null; version?: string; signed?: boolean | null; fromProgram?: boolean; models?: string[] }) {
  const calls: string[] = [];
  const p: AiProvider = {
    id: "codex", name: "Codex", defaultModel: "", modelHint: { zh: "", en: "" }, installCommand: "install",
    modelsFromProgram: o.fromProgram ?? true,
    models: async () => { calls.push("models"); return (o.models ?? []).map(id => ({ id, label: { zh: id, en: id } })); },
    version: async () => { calls.push("version"); return { path: o.path === undefined ? "/bin/codex" : o.path, version: o.version ?? "1.0.0" }; },
    signedIn: async () => { calls.push("signedIn"); return o.signed === undefined ? true : o.signed; },
    inspect: async () => { calls.push("inspect"); return { path: null, version: null, signedIn: null, onPath: false }; },
    command: a => a,
    ask: async () => { calls.push("ask"); return ""; },
    stop: () => {},
  };
  return { p, calls };
}
const deps = (p: AiProvider, s: ReturnType<typeof migrateSettings>) => ({
  provider: p,
  modelList: (x: AiProvider): ModelChoice[] => s.aiModels[x.id]?.list ?? [],
  refreshModels: async (x: AiProvider, exe: string, version: string | null) => { s.aiModels[x.id] = { version, list: await x.models(exe) }; },
});
const on = () => { const s = migrateSettings(null); s.aiBackend = "codex"; s.aiConsent = true; s.aiReady = true; s.aiModel = ""; return s; };

await (async () => {
  // All fine: nothing reported, nothing sent, choice and yes kept
  { const s = on(); const { p, calls } = fake({}); const r = await checkAi(s, deps(p, s));
    eq("health: all fine → no problem", r, null);
    eq("health: never sends a request, never runs the full check", calls.includes("ask") || calls.includes("inspect"), false);
    eq("health: choice and yes kept", [s.aiBackend, s.aiConsent, s.aiReady], ["codex", true, true]); }
  // AI not in use → nothing is even looked at
  { const s = on(); s.aiConsent = false; const { p, calls } = fake({}); eq("health: no yes → not checked", [await checkAi(s, deps(p, s)), calls.length], [null, 0]); }
  { const s = on(); s.aiBackend = "off"; const { p, calls } = fake({}); eq("health: AI off → not checked", [await checkAi(s, deps(p, s)), calls.length], [null, 0]); }
  // Uninstalled
  { const s = on(); const { p } = fake({ path: null }); const r = await checkAi(s, deps(p, s));
    eq("health: uninstalled → missing", r?.kind, "missing");
    eq("health: uninstalled → not ready, but the yes stays", [s.aiReady, s.aiConsent, s.aiBackend], [false, true, "codex"]); }
  // Signed out
  { const s = on(); const { p } = fake({ signed: false }); const r = await checkAi(s, deps(p, s));
    eq("health: signed out → signed-out", [r?.kind, s.aiReady], ["signed-out", false]); }
  // Unknown sign-in (older program): not a problem
  { const s = on(); const { p } = fake({ signed: null }); eq("health: cannot tell sign-in → no problem", await checkAi(s, deps(p, s)), null); }
  // New version → the model list is read again; same version → not read (start-up stays light)
  { const s = on(); s.aiModels.codex = { version: "1.0.0", list: [{ id: "", label: { zh: "", en: "" } }] }; const { p, calls } = fake({ version: "1.0.0" });
    await checkAi(s, deps(p, s)); eq("health: same version → model list not read again", calls.includes("models"), false); }
  { const s = on(); s.aiModels.codex = { version: "1.0.0", list: [] }; const { p, calls } = fake({ version: "1.1.0", models: ["", "gpt-x"] });
    await checkAi(s, deps(p, s)); eq("health: new version → model list refreshed", [calls.includes("models"), s.aiModels.codex.version], [true, "1.1.0"]); }
  // Chosen model gone after an update
  { const s = on(); s.aiModel = "old-model"; const { p } = fake({ version: "2.0.0", models: ["", "new-model"] }); const r = await checkAi(s, deps(p, s));
    eq("health: chosen model gone → model-gone", [r?.kind, r?.model, s.aiModel], ["model-gone", "old-model", "old-model"]); }
  // Claude's list is built in (aliases): a custom full model id is never called "gone"
  { const s = on(); s.aiModel = "claude-some-full-id"; const { p } = fake({ fromProgram: false, models: ["haiku", "sonnet"] }); eq("health: built-in list → custom model not flagged", await checkAi(s, deps(p, s)), null); }
  // Reinstalled after being missing → ready again
  { const s = on(); s.aiReady = false; const { p } = fake({}); await checkAi(s, deps(p, s)); eq("health: found again → ready again", s.aiReady, true); }
  // The hint says what is wrong and what the click does
  { const { p } = fake({}); const t = problemText({ kind: "missing", provider: p, exe: null }, (zh: string) => zh); eq("health: hint has reason and fix", [t.reason.includes("Codex"), t.fix.includes("安装")], [true, true]); }
})();

// Sign-in status without a request
// A web address needs a key; a model on this computer does not (user test 12-25: ⚠ right after a check that worked)
await (async () => {
  const at = async (base: string, key: string) => { const s = on(); s.aiBackend = "openai"; s.aiBaseUrl = base; const r = await checkAi(s, { ...deps(openai, s), apiKey: () => key }); return [r?.kind ?? "ok", s.aiReady]; };
  eq("health: a local model without a key is ready", [await at("http://localhost:11434/v1", ""), await at("http://192.168.1.5:1234/v1", "")], [["ok", true], ["ok", true]]);
  eq("health: a web service needs its key", [await at("https://api.deepseek.com", ""), await at("https://api.deepseek.com", "sk")], [["no-key", false], ["ok", true]]);
  eq("health: no address", await at("", ""), ["no-key", false]);
})();
eq("sign-in: claude JSON logged in", readSignIn("claude", 0, '{"loggedIn": true, "authMethod": "claude.ai"}'), true);
eq("sign-in: claude JSON logged out", readSignIn("claude", 1, '{"loggedIn": false}'), false);
eq("sign-in: claude old version without the command", readSignIn("claude", 1, "error: unknown command 'auth'"), null);
eq("sign-in: codex logged in", readSignIn("codex", 0, "Logged in using ChatGPT"), true);
eq("sign-in: codex not logged in", readSignIn("codex", 1, "Not logged in"), false);
