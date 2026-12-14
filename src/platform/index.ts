// Picks the platform file for this device. The only place that looks at process.platform.
// main.ts calls usePlatform(mobile) on phones/tablets (Obsidian's Platform.isMobile), before anything else runs.
import { linux } from "./linux";
import { mac } from "./mac";
import { mobile } from "./mobile";
import { OsPlatform } from "./types";
import { windows } from "./windows";

const detect = (): OsPlatform => {
  if (typeof process === "undefined" || !process.platform) return mobile; // no Node: Obsidian mobile
  const p = process.platform;
  return p === "win32" ? windows : p === "darwin" ? mac : p === "android" || p === "ios" as string ? mobile : linux;
};

/** This device. A live binding: usePlatform() switches it for every importer. */
export let platform: OsPlatform = detect();
export function usePlatform(p: OsPlatform) { platform = p; }
export { mobile };
export type { OsPlatform } from "./types";
