// The API key of a web AI service (one per address, so DeepSeek and Kimi keep their own). Never in data.json
// (design baseline 1.0, user 12-20: a P0 before the community launch):
//   Obsidian 1.11.4+       → Obsidian's secret storage, on this device only (it does not sync with your notes)
//   older Obsidian         → only for this run of Obsidian (kept in memory): type it again after a restart
//   secret storage fails   → said plainly, the key works for this run only; never quietly written to data.json
//   a key saved by 0.5.2 or older in data.json → moved to the secret storage, read back, and only then taken out of
//     data.json. Where that cannot be done (older Obsidian, or the storage failed) the old copy is left as it was
//     (it is yours; nothing new is written there), used for this run, and you are told once: changing or clearing the
//     key in the settings removes it from data.json
import { noteTrouble } from "../platform/trouble";
import type { App } from "obsidian";

interface Secrets { getSecret(id: string): string | null; setSecret(id: string, secret: string): void }
interface Holder { aiKeys: Record<string, string> }

/** Where a key went: the secret storage, this run only (old Obsidian), or this run only because the storage failed. */
export type KeyPlace = "secret" | "session" | "failed";

/** Keys for this run only (old Obsidian, or the secret storage failed): never saved anywhere. */
const session = new Map<string, string>();
/** Test helper: forget the keys of this run. */
export function forgetSessionKeys() { session.clear(); }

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

/** Does this Obsidian keep keys in its secret storage? (Shown next to the key box.) */
export function hasSecretStorage(app: App): boolean { return !!secrets(app); }

export function getApiKey(app: App, _s: Holder, base: string): string {
  const id = secretId(base), st = secrets(app);
  if (session.has(id)) return session.get(id) ?? "";
  try { if (st) return st.getSecret(id) ?? ""; } catch (e) { noteTrouble("secret-read", e); /* unreadable: no key */ }
  return "";
}

/** Put `k` into the secret storage and read it back: true only when it is really there. */
function store(st: Secrets, id: string, k: string): boolean {
  try { st.setSecret(id, k); return (st.getSecret(id) ?? "") === k; } catch { return false; }
}

/** Store the key (empty = forget it). Never written to the settings (data.json). */
export function setApiKey(app: App, s: Holder, base: string, key: string): KeyPlace {
  const id = secretId(base), st = secrets(app), k = key.trim();
  delete s.aiKeys[id];
  if (st && store(st, id, k)) { session.delete(id); return "secret"; }
  if (k) session.set(id, k); else session.delete(id);
  return st ? "failed" : "session";
}

/**
 * Keys an older TeX Lantern left in data.json: into the secret storage (each one read back first), then out of the
 * settings. Returns what happened, for one notice: moved = now in the secret storage and gone from data.json;
 * session = no secret storage here; failed = the storage did not take it. In both of those the old copy stays in
 * data.json untouched and works for this run.
 */
export function moveOldKeys(app: App, s: Holder): { moved: number; session: number; failed: number } {
  const r = { moved: 0, session: 0, failed: 0 };
  const st = secrets(app);
  for (const [id, k] of Object.entries(s.aiKeys)) {
    if (typeof k === "string" && k.trim()) {
      if (st && store(st, id, k.trim())) { r.moved++; delete s.aiKeys[id]; }
      else { session.set(id, k.trim()); if (st) r.failed++; else r.session++; }
    } else delete s.aiKeys[id];
  }
  return r;
}
