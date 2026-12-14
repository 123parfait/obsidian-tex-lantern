// The settings page: the same rows on old Obsidian (display) and on 1.13+ (getSettingDefinitions, found by settings search).
import { eq } from "./harness";
import { drawn, setApiVersion, anything } from "./obsidian-stub";
import { CoachSettingTab } from "../src/settings/tab";
import { migrateSettings } from "../src/settings/settings";
import { setLang } from "../src/i18n";
import type { Plugin } from "obsidian";
import type { PluginContext } from "../src/plugin-context";

const fakePlugin = (): Plugin & PluginContext => {
  const settings = migrateSettings(null);
  const base: Record<string, unknown> = { settings, app: {}, ai: { usage: { today: () => settings.aiUsage, days: () => [] } } };
  // Any other method: does nothing (lists come back empty)
  const handler: ProxyHandler<Record<string, unknown>> = {
    get: (t, k) => (typeof k !== "string" ? undefined : k in t ? t[k] : () => (k === "modelList" ? [] : k === "practiceFolder" ? "TeX Lantern" : undefined)),
  };
  return new Proxy(base, handler) as unknown as Plugin & PluginContext;
};

for (const lang of ["zh", "en"] as const) {
  const p = fakePlugin();
  setLang(lang);
  const tab = new CoachSettingTab({} as never, p);

  setApiVersion("1.8.7");
  drawn.length = 0;
  let err = "";
  try { tab.display(); } catch (e) { err = String(e); }
  eq(`settings page draws on old Obsidian (${lang})`, err, "");
  const oldNames = drawn.filter(r => r.name).map(r => r.name);

  setApiVersion("1.13.0");
  const defs = tab.getSettingDefinitions() as { type?: string; heading?: string; items?: { name: string; render: (s: unknown, g: unknown) => void }[] }[];
  eq(`1.13+: every part is a group (${lang})`, defs.every(d => d.type === "group"), true);
  const names: string[] = [];
  drawn.length = 0;
  err = "";
  try {
    for (const g of defs) { if (g.heading) names.push(g.heading); for (const it of g.items ?? []) { if (it.name) names.push(it.name); it.render(new (require_setting())(anything()), anything()); } }
  } catch (e) { err = String(e); }
  eq(`1.13+: every row draws (${lang})`, err, "");
  eq(`1.13+: same rows as the old page (${lang})`, names, oldNames);
  eq(`1.13+: enough rows to search (${lang})`, names.length > 20, true);
  eq(`1.13+: rows have names searchable by words (${lang})`, defs.flatMap(g => g.items ?? []).filter(i => i.name).every(i => i.name.trim().length > 0), true);
  setApiVersion("1.8.7");
}
setLang("zh");

import { Setting } from "./obsidian-stub";
function require_setting() { return Setting; }
