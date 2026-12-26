// The first question of the AI settings: one of four ways, in plain words (design baseline 1.0).
import { eq } from "./harness";
import { defaults } from "../src/settings/settings";
import { aiWayOf, aiWays, chooseWay, LOCAL_MODELS } from "../src/settings/ai-way";

const s = defaults();
eq("ways on a computer: program, key, local model, none", aiWays(), ["cli", "key", "local", "off"]);
eq("fresh settings: no AI yet", aiWayOf(s), "off");
chooseWay(s, "cli", () => false);
eq("program: Claude Code first, your yes given", [aiWayOf(s), s.aiBackend, s.aiConsent], ["cli", "claude", true]);
chooseWay(s, "key", () => true);
eq("key: a web service, starting from the first ready-made one", [aiWayOf(s), s.aiBackend, s.aiBaseUrl.startsWith("https://"), s.aiReady], ["key", "openai", true, true]);
chooseWay(s, "local", () => true);
eq("local: Ollama's address on this computer, no model chosen yet", [aiWayOf(s), s.aiBaseUrl, s.aiModel], ["local", LOCAL_MODELS[0].base, ""]);
chooseWay(s, "key", () => false);
eq("key again after local: back to a web service (never sends to a local address as if it were one)", [aiWayOf(s), s.aiBaseUrl.startsWith("https://")], ["key", true]);
chooseWay(s, "off", () => false);
eq("off: nothing sent, the choice kept", [aiWayOf(s), s.aiConsent, s.aiBackend], ["off", false, "openai"]);
chooseWay(s, "cli", () => false);
eq("program again: the last program comes back (not the web service)", s.aiBackend, "claude");
s.aiBackend = "codex"; chooseWay(s, "off", () => false); chooseWay(s, "cli", () => false);
eq("program again: Codex kept", [aiWayOf(s), s.aiBackend], ["cli", "codex"]);
