// Interface language (Chinese / English) and key names shown in texts.
// Rules write their Chinese hint; each feature carries its own English (Feature.en, see src/core/feature.ts).
import { platform } from "../platform";

export type Lang = "zh" | "en";
export let LANG: Lang = "zh";
export function setLang(l: Lang) { LANG = l; }
/** Key names as shown in hints and texts: this OS's defaults, updated from the user's key settings. */
export const KEYS = { ...platform.keyLabels, accept: "Tab", dismiss: "Esc" };
export function setKeyLabels(k: { accept: string; word: string; next: string; prev: string; dismiss: string; ai: string }) {
  for (const a of ["accept", "word", "next", "prev", "dismiss", "ai"] as const) KEYS[a] = k[a] ? platform.formatKey(k[a]) : "";
}
/** Texts are written with Tab / Esc; show the keys the user actually chose. */
export const withKeys = (text: string) =>
  KEYS.accept === "Tab" && KEYS.dismiss === "Esc" ? text : text.replace(/\bTab\b/g, KEYS.accept).replace(/\bEsc\b/g, KEYS.dismiss);

/** Pick the string for the current language. */
export const T = (zh: string, en: string) => (LANG === "en" ? en : zh);
