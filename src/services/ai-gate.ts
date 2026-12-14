// The one gate every automatic AI request goes through (formula guesses at $, early guesses after "可得",
// messy-math rewrites, continuing text on a pause). It is checked twice: when the request is scheduled, and again
// right before it is sent, so turning AI off, moving into a code block or pausing the plugin while a timer is
// running stops the request. The AI key (asked by hand) has its own check in ai-service.ts. No Obsidian here.
import { mathContext } from "../core";
import { CoachSettings, aiMayRunByItself } from "../settings/settings";

export type AutoAi = "formula" | "rewrite" | "prose";

/** Inside the properties block at the top of a note (not closed yet before the cursor). */
const inProperties = (textBefore: string) => textBefore.startsWith("---\n") && !/\n---\s*\n/.test(textBefore.slice(3));

/**
 * May TeX Lantern send this automatic AI request now? platformAi = this device can run AI at all (not phones).
 * No: plugin paused, AI not agreed to / not ready / off, the feature's switch off, or the cursor in a quiet place
 * (code block, its ``` line, `inline code`, the properties block) — code and properties are never sent by themselves.
 */
export function autoAiAllowed(s: CoachSettings, kind: AutoAi, textBefore: string, platformAi: boolean): boolean {
  if (!platformAi || !s.enabled || !aiMayRunByItself(s)) return false;
  if (kind === "prose" ? !s.aiAuto : !s.aiFormula) return false;
  if (inProperties(textBefore)) return false;
  const zone = mathContext(textBefore).zone;
  return zone === "text" || zone === "math";
}
