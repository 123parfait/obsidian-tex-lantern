// Custom keys and how key names are shown per OS.
// Run with: npm test
import { eq } from "./harness";
import { effectiveKeys, keyFromEvent } from "../src/settings/keys";
import { plusFormat } from "../src/platform/shared";
import { mac } from "../src/platform/mac";
import { setKeyLabels, withKeys } from "../src/i18n";
import { aiMayRunByItself, chooseAi, migrateSettings, noteCheck } from "../src/settings/settings";

// Custom keys
eq("keys: defaults with one change", effectiveKeys({ accept: "ArrowRight" }).accept, "ArrowRight");
eq("keys: empty value = default", effectiveKeys({ dismiss: "" }).dismiss, "Escape");
eq("key label Windows", plusFormat("Ctrl-ArrowRight"), "Ctrl+→");
eq("key label Mac", mac.formatKey("Ctrl-]"), "⌃]");
eq("key from keydown", keyFromEvent({ key: "Enter", ctrlKey: true, altKey: false, shiftKey: false, metaKey: false } as KeyboardEvent), "Ctrl-Enter");
setKeyLabels({ ...effectiveKeys({}), accept: "ArrowRight" });
eq("texts follow the chosen key", withKeys("按 Tab 用它"), "按 → 用它");
setKeyLabels(effectiveKeys({}));
eq("default keys leave texts alone", withKeys("按 Tab 用它"), "按 Tab 用它");

// AI: finding a signed-in AI and the user saying yes are separate (review P1: skipping the setup turned AI on)
{
  const off = migrateSettings({ version: 4, aiBackend: "off" });
  noteCheck(off, ["claude"]); // setup checked in the background, user skipped
  eq("AI off stays off after a check finds Claude", [off.aiBackend, off.aiConsent, aiMayRunByItself(off)], ["off", false, false]);
  const fresh = migrateSettings(null);
  noteCheck(fresh, ["claude"]);
  eq("fresh install: Claude found, but nothing runs by itself until the user agrees", [fresh.aiReady, fresh.aiConsent, aiMayRunByItself(fresh)], [true, false, false]);
  chooseAi(fresh, "claude", "haiku", true);
  eq("\"Use this\" is the yes", [fresh.aiConsent, aiMayRunByItself(fresh)], [true, true]);
  chooseAi(fresh, "off", "", null);
  eq("picking AI off takes the yes back", [fresh.aiConsent, aiMayRunByItself(fresh)], [false, false]);
  const old = migrateSettings({ version: 3, aiBackend: "claude", aiReady: true, aiFormula: true });
  eq("data from before the fix: asked again, not assumed", [old.aiConsent, aiMayRunByItself(old)], [false, false]);
  const kept = migrateSettings({ version: 4, aiBackend: "codex", aiReady: true, aiConsent: true });
  eq("a yes given after the fix is kept", aiMayRunByItself(kept), true);
}

// Claude's first model is sonnet from 0.5.5 on (user 12-28); whoever has one keeps it
eq("a new user starts with sonnet; a model you have stays, also one never written down", [migrateSettings(null), migrateSettings({ version: 6, aiConsent: true, aiModel: "haiku" }), migrateSettings({ version: 6, aiConsent: true, aiModel: "opus" }), migrateSettings({ version: 6, aiConsent: true })].map(s => s.aiModel), ["sonnet", "haiku", "opus", "haiku"]);
