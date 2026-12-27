// Which AI to use is a choice per kind of device: a computer can run Claude Code or Codex, a phone or tablet can only
// reach a web service with an API key. When the vault's settings travel between them (sync), each must keep its own
// choice, or picking DeepSeek on the phone would switch off Codex on the computer.
// In the settings file the plain fields are the computer's and "aiPhone" holds the phone's. In memory the plain
// fields are always THIS device's, so the rest of the code never asks which device it is: on a phone the two are
// swapped when the file is read (forDevice) and swapped back when it is written (forFile). No Obsidian here.
import type { CoachSettings } from "./settings";
import { MODEL_NAME } from "../ai/provider";
import { readKnown } from "./known-ai";

/** The AI choices each kind of device keeps for itself (the yes to AI is one of them). */
export const DEVICE_KEYS = ["aiBackend", "aiModel", "aiModelDeep", "aiBaseUrl", "aiConsent", "aiReady", "aiKnown"] as const;
export type DeviceAi = Pick<CoachSettings, typeof DEVICE_KEYS[number]>;

const pick = (s: DeviceAi): DeviceAi => ({ aiBackend: s.aiBackend, aiModel: s.aiModel, aiModelDeep: s.aiModelDeep, aiBaseUrl: s.aiBaseUrl, aiConsent: s.aiConsent, aiReady: s.aiReady, aiKnown: s.aiKnown });

/** Saved choices read back safely (anything odd = never chosen). */
export function readDeviceAi(raw: unknown): DeviceAi | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.aiBackend !== "string") return null;
  return { aiBackend: r.aiBackend, aiModel: typeof r.aiModel === "string" ? r.aiModel : "", aiModelDeep: typeof r.aiModelDeep === "string" ? r.aiModelDeep : null,
    aiBaseUrl: typeof r.aiBaseUrl === "string" ? r.aiBaseUrl : "", aiConsent: r.aiConsent === true, aiReady: typeof r.aiReady === "boolean" ? r.aiReady : null, aiKnown: readKnown(r.aiKnown) };
}

/**
 * Settings as read from the file → as this device uses them. usable = this device can run that AI at all.
 * A phone that never chose starts with AI off (its own yes is needed), with the computer's service address filled
 * in when there is one. An AI this device cannot run counts as off.
 */
export function forDevice(s: CoachSettings, phone: boolean, usable: (backend: string) => boolean): CoachSettings {
  if (phone) {
    const computer = pick(s);
    Object.assign(s, s.aiPhone ?? { aiBackend: "off", aiModel: "", aiModelDeep: null, aiBaseUrl: s.aiBaseUrl, aiConsent: false, aiReady: null, aiKnown: [] });
    s.aiPhone = computer; // held while this phone runs, written back to its own place by forFile
  }
  if (s.aiBackend !== "off" && !usable(s.aiBackend)) { s.aiBackend = "off"; s.aiReady = null; }
  // A model name goes to a program as an argument: one with other characters (a changed settings file) is not used
  if (!MODEL_NAME.test(s.aiModel)) s.aiModel = "";
  if (s.aiModelDeep !== null && !MODEL_NAME.test(s.aiModelDeep)) s.aiModelDeep = null;
  return s;
}

/** Settings as this device uses them → as written to the file (the computer's choices in the plain fields again). */
export function forFile(s: CoachSettings, phone: boolean): CoachSettings {
  if (!phone) return s;
  return { ...s, ...(s.aiPhone ?? {}), aiPhone: pick(s) };
}
