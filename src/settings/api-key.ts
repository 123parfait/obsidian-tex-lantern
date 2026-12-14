// The API key of a web AI service (one per address, so DeepSeek and Kimi keep their own). Kept in Obsidian's secret
// storage (Obsidian 1.11.4+), never in data.json; on older Obsidian in the plugin's settings, on this device.
import type { App } from "obsidian";

interface Secrets { getSecret(id: string): string | null; setSecret(id: string, secret: string): void }
interface Holder { aiKeys: Record<string, string> }

/** "https://api.deepseek.com/v1" → "tex-lantern-api-deepseek-com" (secret ids: lowercase letters, digits, dashes). */
export function secretId(base: string): string {
  let host = "";
  try { host = new URL(base.trim()).hostname.toLowerCase(); } catch { /* not an address yet */ }
  return "tex-lantern-" + ((host || "api").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "api");
}

/** Obsidian's secret storage, if this Obsidian has it (newer than the oldest version TeX Lantern supports). */
function secrets(app: App): Secrets | null {
  const st = (app as unknown as { secretStorage?: Partial<Secrets> }).secretStorage;
  return st && typeof st.getSecret === "function" && typeof st.setSecret === "function" ? st as Secrets : null;
}

export function getApiKey(app: App, s: Holder, base: string): string {
  const id = secretId(base), st = secrets(app);
  try { if (st) return st.getSecret(id) ?? s.aiKeys[id] ?? ""; } catch { /* fall back */ }
  return s.aiKeys[id] ?? "";
}

/** Store the key (empty = forget it). Returns true when it went to the secret storage. */
export function setApiKey(app: App, s: Holder, base: string, key: string): boolean {
  const id = secretId(base), st = secrets(app), k = key.trim();
  try {
    if (st) { st.setSecret(id, k); delete s.aiKeys[id]; return true; }
  } catch { /* fall back */ }
  if (k) s.aiKeys[id] = k; else delete s.aiKeys[id];
  return false;
}
