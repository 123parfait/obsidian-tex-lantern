// 0.5.0: the API key box of the AI setup window. One button checks the key and turns that service on; when the check
// fails, the AI you had before stays exactly as it was. No real service is called: setPost answers like one.
import { eq } from "./harness";
import { setPost } from "../src/ai/providers/openai";
import { newKeyCard, useKey } from "../src/ui/ai-setup-key";
import { migrateSettings } from "../src/settings/settings";

await (async () => {
  const run = async (works: boolean) => {
    const s = migrateSettings(null);
    s.aiBackend = "claude"; s.aiConsent = true; s.aiReady = true; s.aiModel = "sonnet";
    let key = "", stops = 0, saves = 0;
    setPost(async url => url.endsWith("/models")
      ? (works ? { status: 200, text: '{"data":[{"id":"deepseek-flash"}]}' } : { status: 401, text: "" })
      : { status: 200, text: '{"choices":[{"message":{"content":"OK"}}]}' });
    const p = {
      settings: s, apiKey: () => key, setApiKey: async (k: string) => { key = k; }, saveNow: async () => { saves++; },
      ai: { stop: () => { stops++; }, ask: async () => "OK" },
    };
    const c = newKeyCard();
    c.key = "  sk-test  ";
    await useKey(p as unknown as Parameters<typeof useKey>[0], c, () => undefined);
    return { s, c, key, stops, saves };
  };
  let r = await run(true);
  eq("key box: a working key turns the web service on", [r.s.aiBackend, r.s.aiConsent, r.s.aiReady, r.key, r.c.busy, r.c.lines.every(l => l.startsWith("✓")), r.saves > 0], ["openai", true, true, "sk-test", false, true, true]);
  r = await run(false);
  eq("key box: a wrong key changes nothing", [r.s.aiBackend, r.s.aiModel, r.s.aiConsent, r.s.aiReady, r.c.busy, /没有换|Nothing changed/.test(r.c.lines[r.c.lines.length - 1])], ["claude", "sonnet", true, true, false, true]);
})();

await (async () => {
  const { OTHER } = await import("../src/ui/ai-setup-key");
  const s = migrateSettings(null);
  s.aiBackend = "claude"; s.aiConsent = true; s.aiReady = true;
  const seen: { url: string; auth: boolean }[] = [];
  setPost(async (url, h) => { seen.push({ url, auth: "Authorization" in h }); return url.endsWith("/models") ? { status: 200, text: '{"data":[{"id":"qwen3:8b"}]}' } : { status: 200, text: '{"choices":[{"message":{"content":"OK"}}]}' }; });
  const p = { settings: s, apiKey: () => "", setApiKey: async () => undefined, saveNow: async () => undefined, ai: { stop: () => undefined, ask: async () => "OK" } };
  const c = { ...newKeyCard(), service: OTHER, base: "http://localhost:11434/v1", model: "qwen3:8b" };
  await useKey(p as unknown as Parameters<typeof useKey>[0], c, () => undefined);
  eq("key box, Other: a model on this computer, no key, your own model name", [s.aiBackend, s.aiBaseUrl, s.aiModel, seen.some(x => x.url.startsWith("http://localhost:11434/v1/") && !x.auth)], ["openai", "http://localhost:11434/v1", "qwen3:8b", true]);
  const bad = { ...newKeyCard(), service: OTHER, base: "http://example.com/v1", model: "m", key: "k" };
  await useKey(p as unknown as Parameters<typeof useKey>[0], bad, () => undefined);
  eq("key box, Other: plain http on the internet is refused before anything is sent", [bad.lines[0]?.startsWith("✗"), s.aiBaseUrl], [true, "http://localhost:11434/v1"]);
})();
