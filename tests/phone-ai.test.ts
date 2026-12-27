// 0.5.0: AI on phones and tablets. No program can be started there, so only a web service with your own API key.
// A phone and a computer that share one settings file (sync) each keep their own AI choice and their own yes.
import { eq } from "./harness";
import { drawn } from "./obsidian-stub";
import { forDevice, forFile, readDeviceAi } from "../src/settings/device";
import { migrateSettings } from "../src/settings/settings";
import { getProvider, listProviders } from "../src/ai/providers";
import { mobile, platform, usePlatform } from "../src/platform";
import { windows } from "../src/platform/windows";
import { mac } from "../src/platform/mac";
import { linux } from "../src/platform/linux";
import { AiService } from "../src/services/ai-service";
import { CoachSettingTab } from "../src/settings/tab";
import { aiRows } from "../src/settings/ai-rows";
import { registerCommands } from "../src/commands";
import { bareItems, selectionItems } from "../src/services/ask";
import { KEYS, setLang } from "../src/i18n";
import type { Plugin } from "obsidian";
import type { PluginContext } from "../src/plugin-context";

const was = platform;
const onPhone = (id: string) => id === "openai";
const anyAi = () => true;

// One settings file, two kinds of device
{
  // the computer uses Codex; the file has never seen a phone
  const file = { ...migrateSettings(null), aiBackend: "codex", aiModel: "", aiConsent: true, aiReady: true, aiBaseUrl: "" };
  const pc = forDevice(migrateSettings(file), false, anyAi);
  eq("computer: its own choice, untouched", [pc.aiBackend, pc.aiConsent, pc.aiReady, pc.aiPhone], ["codex", true, true, null]);
  eq("computer: written as it is", forFile(pc, false), pc);

  const phone = forDevice(migrateSettings(file), true, onPhone);
  eq("phone, first time: AI off and its own yes still to give", [phone.aiBackend, phone.aiConsent, phone.aiReady, phone.aiModel], ["off", false, null, ""]);
  // the phone picks DeepSeek
  Object.assign(phone, { aiBackend: "openai", aiBaseUrl: "https://api.deepseek.com", aiModel: "deepseek-flash", aiConsent: true, aiReady: true });
  const saved = forFile(phone, true);
  eq("phone saves: the computer's choice is still in the plain fields", [saved.aiBackend, saved.aiModel, saved.aiConsent, saved.aiBaseUrl], ["codex", "", true, ""]);
  eq("phone saves: its own choice goes to its own place", saved.aiPhone, { aiBackend: "openai", aiModel: "deepseek-flash", aiModelDeep: null, aiBaseUrl: "https://api.deepseek.com", aiConsent: true, aiReady: true, aiKnown: [] });
  eq("phone saves: nothing else changes", [saved.askTrigger, saved.fadeAfter, saved.version], [phone.askTrigger, phone.fadeAfter, phone.version]);

  // the file travels: each device reads its own
  const round = JSON.parse(JSON.stringify(saved)) as unknown;
  const pc2 = forDevice(migrateSettings(round), false, anyAi), phone2 = forDevice(migrateSettings(round), true, onPhone);
  eq("the computer still has Codex", [pc2.aiBackend, pc2.aiConsent, pc2.aiPhone?.aiBackend], ["codex", true, "openai"]);
  eq("the phone still has DeepSeek", [phone2.aiBackend, phone2.aiModel, phone2.aiBaseUrl, phone2.aiConsent], ["openai", "deepseek-flash", "https://api.deepseek.com", true]);
  // the computer changes its mind; the phone's choice stays
  pc2.aiBackend = "claude"; pc2.aiModel = "haiku";
  const phone3 = forDevice(migrateSettings(JSON.parse(JSON.stringify(forFile(pc2, false)))), true, onPhone);
  eq("a change on the computer does not reach the phone", [phone3.aiBackend, phone3.aiModel], ["openai", "deepseek-flash"]);
  eq("and the phone writes the computer's new choice back as it found it", [forFile(phone3, true).aiBackend, forFile(phone3, true).aiModel], ["claude", "haiku"]);

  // a computer that already uses a web service: the phone starts from its address (the key is per device)
  const web = forDevice(migrateSettings({ aiBackend: "openai", aiBaseUrl: "https://api.moonshot.cn/v1", aiModel: "kimi-k3", aiConsent: true }), true, onPhone);
  eq("phone, first time, computer on a web service: address filled in, still off until you say yes here", [web.aiBackend, web.aiBaseUrl, web.aiConsent], ["off", "https://api.moonshot.cn/v1", false]);
  // odd saved data
  eq("a program chosen for a phone (odd data) counts as off", forDevice(migrateSettings({ aiPhone: { aiBackend: "codex", aiConsent: true, aiReady: true } }), true, onPhone).aiBackend, "off");
  eq("odd saved phone choices are cleaned", [readDeviceAi(5), readDeviceAi({ aiBackend: 1 }), readDeviceAi({ aiBackend: "openai", aiModel: 3, aiConsent: "yes", aiReady: "x" })], [null, null, { aiBackend: "openai", aiModel: "", aiModelDeep: null, aiBaseUrl: "", aiConsent: false, aiReady: null, aiKnown: [] }]);
  eq("settings from 0.4.x load with no phone choice", migrateSettings({ version: 5, aiBackend: "claude" }).aiPhone, null);
}

// Which AI a device can use
eq("computers: programs and web services", [windows, mac, linux].map(p => { usePlatform(p); return listProviders().map(x => x.id); }), [["claude", "codex", "openai", "acp"], ["claude", "codex", "openai", "acp"], ["claude", "codex", "openai", "acp"]]);
usePlatform(mobile);
eq("phone: only web services", [listProviders().map(p => p.id), getProvider("claude"), getProvider("codex"), getProvider("openai")?.http], [["openai"], undefined, undefined, true]);

// The gates on a phone
{
  const s = forDevice(migrateSettings({ aiBackend: "claude", aiConsent: true, aiReady: true }), true, id => !!getProvider(id));
  const ai = new AiService({ settings: s, ghostField: null, saveSoon() {}, saveNow: async () => {}, styleNote: () => "" });
  eq("phone, nothing chosen: AI is not asked", [ai.here(), ai.askOn(), ai.formulaOn()], [false, false, false]);
  Object.assign(s, { aiBackend: "openai", aiBaseUrl: "https://api.deepseek.com", aiConsent: true, aiReady: true });
  eq("phone with a web service and your yes: ;; may ask", [ai.here(), ai.askOn()], [true, true]);
  s.aiConsent = false;
  eq("phone without your yes: not asked", ai.askOn(), false);
}

// The settings page on a phone: the web service rows, nothing about programs
for (const lang of ["zh", "en"] as const) {
  setLang(lang);
  const settings = forDevice(migrateSettings(null), true, id => !!getProvider(id));
  const base: Record<string, unknown> = { settings, app: {}, ai: { usage: { today: () => settings.aiUsage, days: () => [] } } };
  const p = new Proxy(base, { get: (t, k) => (typeof k !== "string" ? undefined : k in t ? t[k] : () => (k === "modelList" ? [] : k === "practiceFolder" ? "TeX Lantern" : k === "apiKey" ? "" : undefined)) }) as unknown as Plugin & PluginContext;
  const draw = () => { drawn.length = 0; let err = ""; try { new CoachSettingTab({} as never, p).display(); } catch (e) { err = String(e); } return err; };
  eq(`phone settings draw, AI off (${lang})`, draw(), "");
  const note = aiRows({ ctx: p, refresh() {} })[0].desc ?? "";
  eq(`phone settings: says what works here and that the choice is this device's own (${lang})`, [/API key/.test(note), /(电脑上的选择不受影响|the computer keeps its own choice)/.test(note), /Alt|⌃/.test(note)], [true, true, false]);
  settings.aiBackend = "openai"; settings.aiBaseUrl = "https://api.deepseek.com"; settings.aiConsent = true;
  eq(`phone settings draw, web service chosen (${lang})`, draw(), "");
  const names = drawn.map(r => r.name ?? "");
  eq(`phone settings: key, check and model rows; no program path (${lang})`, [names.includes("API key"), names.filter(n => /^(检测|Check)$/.test(n)).length, names.some(n => /程序路径|Program path/.test(n))], [true, 1, false]);
  eq(`phone settings: 额度 has a row, as there is no light's menu (${lang})`, names.filter(n => /^(额度|Quota)$/.test(n)).length, 1);
}
setLang("zh");

// Commands: asking AI is there on a phone (for the toolbar above the keyboard), the program setup is not
{
  const menus: string[] = [];
  const ids = (p: typeof was) => { usePlatform(p); const got: string[] = []; registerCommands({ addCommand: (c: { id: string }) => { got.push(c.id); }, registerEvent: () => undefined, app: { workspace: { on: (name: string) => { menus.push(name); return {}; } } } } as unknown as PluginContext); return got; };
  eq("commands on a phone", [ids(mobile).includes("ai-suggest"), ids(mobile).includes("ai-setup")], [true, false]);
  eq("commands on a computer", [ids(windows).includes("ai-suggest"), ids(windows).includes("ai-setup")], [true, true]);
  eq("the lantern is a command too, and the selection actions are in the editor's right-click menu", [ids(windows).includes("open-lantern"), menus.includes("editor-menu")], [true, true]);
}

// Hints on a phone name the buttons, not keys it does not have
{
  usePlatform(mobile);
  const keep = { accept: KEYS.accept, dismiss: KEYS.dismiss };
  KEYS.accept = "✓"; KEYS.dismiss = "✕"; // what main.ts sets on touch devices
  const go = bareItems(false, "prose", 0, 2, true)[0], sel = selectionItems({ request: "", deep: false }, 12, 0, 2, true)[0];
  eq("phone: ;; after text says to tap ✓", [/按 ✓ 续写/.test(go.hint), /Tab/.test(go.hint)], [true, false]);
  eq("phone: a request about selected text says ✕ leaves it", [/✕ 退出/.test(sel.hint), /Esc/.test(sel.hint)], [true, false]);
  KEYS.accept = keep.accept; KEYS.dismiss = keep.dismiss;
  eq("computer: the same hints name the keys", [/按 Tab 续写/.test(bareItems(false, "prose", 0, 2, true)[0].hint), /Esc 退出/.test(selectionItems({ request: "", deep: false }, 12, 0, 2, true)[0].hint)], [true, true]);
}
usePlatform(was);
