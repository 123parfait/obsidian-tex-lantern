import type { AiUsage } from "../ai/client";
import type { KeyMap } from "./keys";
import type { PracticeProgress } from "../features/practice";
import type { ModelChoice } from "../ai/provider";
import { HabitData, emptyHabits } from "../learning/habits";
import type { Lang } from "../i18n";

export interface CoachSettings {
  version: number;                // data format; see migrateSettings()
  enabled: boolean;
  showHints: boolean;
  fadeAfter: number;              // hide a rule's explanation after accepting it this many times (0 = never)
  learnFromVault: boolean;        // longer ghost text from formulas/words already in the notes
  showPreview: boolean;           // render what the text will look like after accepting
  language: "auto" | Lang;
  muteAfter: number;              // Esc on the same hint this many times → stop showing it (0 = never)
  habits: HabitData;
  onboarded: boolean;             // old (0.1.x) practice note shown once — kept so old data still loads
  levelsShown: boolean;           // practice levels opened once on first run
  practiceFolder: string;
  mathTabOut: boolean;            // in a formula, Tab jumps past ) } ] and into the next box
  pairDelete: boolean;            // Backspace removes an empty pair: $|$  {|}  **|**
  mathPreview: boolean;           // small live preview while the cursor is in a formula
  styleRewrite: boolean;          // write local suggestions in your notation (\dfrac, \mathrm{d}x…), learned from your notes
  bracketColors: boolean;         // color brackets by depth in the formula you are in, highlight the pair around the cursor
  keys: Partial<KeyMap>;          // keys chosen by the user (missing = the OS default, see settings/keys.ts)
  practice: PracticeProgress;     // level cards: where you are and which levels are done
  aiSetupDone: boolean;           // first-run AI setup shown (done or skipped)
  aiReady: boolean | null;        // last check of the chosen AI: installed and signed in (null = never checked). Detection only.
  aiConsent: boolean;             // the user turned AI on themselves ("Use this" / a provider picked / the switch). Separate from aiReady:
                                  // finding a signed-in AI never turns it on, and nothing is sent by itself without this
  aiBackend: string;              // an AI provider id (ai/providers), or "off"
  aiCommand: string;              // path to the CLI; empty = find it
  aiModel: string;
  aiModels: Record<string, { version: string | null; list: ModelChoice[] }>; // last model list per provider (refreshed on Check / new version)
  aiFormula: boolean;             // right after $ (and at "…可得："), ask AI to guess the whole formula
  aiUsage: AiUsage;               // today's requests and rough tokens
  aiAuto: boolean;                // ask AI by itself after a pause (costs tokens)
  aiDelay: number;                // ms of pause before asking
  learned: Record<string, number>;
}
/** Fresh default settings (new objects each time, so nothing is shared between two loads). */
export const defaults = (): CoachSettings => ({
  version: 4, enabled: true, showHints: true, fadeAfter: 8, learnFromVault: true, showPreview: true, language: "auto", muteAfter: 3, habits: emptyHabits(), onboarded: false, levelsShown: false, practiceFolder: "TeX Lantern", mathTabOut: true, pairDelete: true, mathPreview: true, bracketColors: true, styleRewrite: true, keys: {}, practice: { level: 0, done: [] }, aiSetupDone: false, aiReady: null, aiConsent: false,
  aiBackend: "claude", aiCommand: "", aiModel: "haiku", aiModels: {}, aiFormula: true, aiUsage: { day: "", requests: 0, tokens: 0 }, aiAuto: false, aiDelay: 1500, learned: {},
});
export const DEFAULTS: CoachSettings = defaults();

/** Settings that older versions saved but no longer exist. */
const OBSOLETE = ["latexSuiteMode", "aiEngine"];

/**
 * Saved data (any older version, or nothing) → current settings.
 * Only the user's own choices and what was learned are stored; built-in rules are never copied into the data,
 * so an update brings new rules to everyone. Learned habits, muted hints and progress are always kept.
 */
export function migrateSettings(raw: unknown): CoachSettings {
  const d = (raw && typeof raw === "object" ? { ...(raw as Record<string, unknown>) } : {}) as Record<string, unknown>;
  for (const k of OBSOLETE) delete d[k];
  const s = Object.assign(defaults(), d) as CoachSettings;
  s.learned = Object.assign({}, s.learned);
  s.habits = Object.assign(emptyHabits(), s.habits);
  s.practice = Object.assign({ level: 0, done: [] }, s.practice);
  s.keys = Object.assign({}, s.keys);
  s.aiModels = Object.assign({}, s.aiModels);
  s.aiUsage = Object.assign({ day: "", requests: 0, tokens: 0 }, s.aiUsage);
  // Before version 4, a check could switch AI on by itself: ask again instead of assuming the user agreed
  if (typeof d.version !== "number" || d.version < 4) s.aiConsent = false;
  s.version = DEFAULTS.version;
  return s;
}

// ── AI: "found and working" (aiReady) and "the user said yes" (aiConsent) are two separate things ──

/** AI may be asked without a key press (formula guesses at $, messy math, asking on a pause). */
export const aiMayRunByItself = (s: CoachSettings) => s.aiConsent && s.aiBackend !== "off" && s.aiReady === true;

/**
 * After checking which AI tools are installed and signed in: only note whether the chosen one works.
 * The choice and the consent stay exactly as the user left them (AI off stays off).
 */
export function noteCheck(s: CoachSettings, readyIds: string[]) {
  if (s.aiBackend !== "off") s.aiReady = readyIds.includes(s.aiBackend);
}

/** The user picked an AI tool ("Use this" in the setup, or the "Use" menu in the settings): that is their yes. */
export function chooseAi(s: CoachSettings, id: string, model: string, ready: boolean | null) {
  s.aiBackend = id;
  s.aiModel = model;
  s.aiConsent = id !== "off";
  s.aiReady = id === "off" ? null : ready;
}
