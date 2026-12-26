import { noteTrouble } from "./trouble";
// Small things kept on this device for one vault only (code review 12-22): Obsidian's app.saveLocalStorage /
// loadLocalStorage keep them apart per vault, so two vaults that both have "日记.md" never see each other's unsent
// question or unfinished review. Before the plugin has the app (tests, the first moment of loading) the browser's own
// storage stands in. What an older version kept for all vaults goes to the first vault that reads it, then is gone.

interface LocalApp { loadLocalStorage(key: string): unknown; saveLocalStorage(key: string, data: unknown): void }
let app: LocalApp | null = null;

/** The vault's own storage from now on (the plugin sets it once it has the app). */
export function useVaultStorage(a: Partial<LocalApp> | null) { app = a && typeof a.loadLocalStorage === "function" && typeof a.saveLocalStorage === "function" ? a as LocalApp : null; }

const shared = (): Storage | null => { try { return typeof window !== "undefined" ? window.localStorage ?? null : null; } catch { return null; } };

/** What was kept under this key for this vault (null = nothing). */
export function loadLocal<T>(key: string): T | null {
  const s = shared();
  try {
    if (!app) { const v = s?.getItem(key); return v ? (JSON.parse(v) as T) : null; }
    const mine = app.loadLocalStorage(key) as T | null | undefined;
    if (mine !== null && mine !== undefined) return mine;
    const old = s?.getItem(key); // kept by an older version for every vault: this vault takes it, once
    if (!old) return null;
    s?.removeItem(key);
    const v = JSON.parse(old) as T;
    app.saveLocalStorage(key, v);
    return v;
  } catch { return null; }
}
/** Keep this under the key for this vault (null = nothing kept). */
export function saveLocal(key: string, data: unknown) {
  try {
    if (app) { app.saveLocalStorage(key, data); return; }
    const s = shared();
    if (data === null) s?.removeItem(key); else s?.setItem(key, JSON.stringify(data));
  } catch (e) { noteTrouble("local-storage", e); /* full, or storage off: for this run only */ }
}
