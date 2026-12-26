// The settings page: the same rows on old Obsidian (display) and on 1.13+ (getSettingDefinitions, found by settings search).
import { eq } from "./harness";
import { drawn, setApiVersion, anything } from "./obsidian-stub";
import { CoachSettingTab } from "../src/settings/tab";
import { aiOff, aiShown, migrateSettings } from "../src/settings/settings";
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
  tab.advanced = true; // every row, 高级 included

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

// A web API chosen (0.4.3): its own rows (service, address, key, what is sent) instead of Check / Program path
for (const lang of ["zh", "en"] as const) {
  setLang(lang);
  const p = fakePlugin();
  p.settings.aiBackend = "openai"; p.settings.aiBaseUrl = "https://api.deepseek.com"; p.settings.aiConsent = true;
  const tab = new CoachSettingTab({} as never, p);
  tab.advanced = true;
  drawn.length = 0;
  let err = "";
  try { tab.display(); } catch (e) { err = String(e); }
  const names = drawn.map(r => r.name);
  eq(`web API rows draw (${lang})`, err, "");
  eq(`web API: key row and its own Check, no program path (${lang})`, [names.includes("API key"), names.some(n => /程序路径|Program path/.test(n ?? "")), names.filter(n => /^(检测|Check)$/.test(n ?? "")).length], [true, false, 1]);
  eq(`web API: says what is sent where (${lang})`, drawn.some(r => /发出去的是什么|What is sent/.test(r.name ?? "") && /TeX Lantern/.test(r.desc ?? "")), true);
}
setLang("zh");

// 0.5.2: the first screen is short; the rest waits under 高级 (folded each time the page opens)
for (const lang of ["zh", "en"] as const) {
  setLang(lang);
  const p = fakePlugin();
  Object.assign(p.settings, { aiBackend: "claude", aiConsent: true, aiReady: true });
  const tab = new CoachSettingTab({} as never, p);
  drawn.length = 0;
  tab.display();
  const first = drawn.map(r => r.name ?? "").filter(Boolean);
  eq(`first screen: at most 12 named rows (${lang})`, [first.length <= 12, first.length], [true, first.length]);
  eq(`first screen: which AI, places without AI; no 0.5.1 bubble row any more (${lang})`,
    [/用哪个 AI|Which AI/, /讨论好了怎么告诉你|When a discussion is ready/, /这些地方不用 AI|No AI in these places/, /我的习惯|My habits/].map(re => first.some(n => re.test(n))), [true, false, true, true]);
  eq(`first screen: no pause row, no speed test, no separate yes switch (${lang})`,
    [/停顿多久|Pause before/, /测试速度|Speed test/, /允许 TeX Lantern|Let TeX Lantern/, /程序路径|Program path/].map(re => first.some(n => re.test(n))), [false, false, false, false]);
  tab.advanced = true;
  drawn.length = 0;
  tab.display();
  const all = drawn.map(r => r.name ?? "");
  eq(`高级 open: keys, formulas, discussions kept, program path (${lang})`,
    [/恢复默认按键|Restore default keys/, /Tab 跳出括号|Tab jumps out/, /讨论记录保存多久|Keep discussions for/, /程序路径|Program path/].map(re => all.some(n => re.test(n))), [true, true, true, true]);
}
setLang("zh");

// "Off" keeps the AI chosen before: picking it again needs no setting up
{
  const s = migrateSettings(null);
  Object.assign(s, { aiBackend: "codex", aiModel: "gpt-x", aiConsent: true });
  aiOff(s);
  eq("AI off: nothing is sent, the choice stays", [s.aiConsent, s.aiBackend, s.aiModel, aiShown(s)], [false, "codex", "gpt-x", "off"]);
  eq("settings from before keep a ready-discussion choice", [migrateSettings({ readyTell: "mark" }).readyTell, migrateSettings({ readyTell: "x" }).readyTell, migrateSettings(null).readyTell], ["mark", "panel", "panel"]);
}

// 12-26: the button that opens 高级 was never drawn (a heading with a note under it lost its button), so nothing in
// there could be reached. Both ways of drawing have it, and it opens the rows.
{
  const pressed: Record<string, () => void> = {}, proto = Setting.prototype as unknown as { addButton: (cb: (b: unknown) => void) => unknown }, was = proto.addButton;
  proto.addButton = function (cb) {
    let text = "";
    const b: unknown = new Proxy({}, { get: (_t, k) => (k === "setButtonText" ? (t: string) => { text = t; return b; } : k === "onClick" ? (f: () => void) => { pressed[text] = f; return b; } : k === "buttonEl" ? anything() : () => b) });
    cb(b);
    return this;
  };
  for (const [v, draw] of [["1.8.7", (t: CoachSettingTab) => t.display()], ["1.13.0", (t: CoachSettingTab) => { for (const g of t.getSettingDefinitions() as { items?: { render(s: unknown, g: unknown): void }[] }[]) for (const it of g.items ?? []) it.render(new Setting(anything()), anything()); }]] as const) {
    setApiVersion(v);
    for (const k of Object.keys(pressed)) delete pressed[k];
    const tab = new CoachSettingTab({} as never, fakePlugin());
    draw(tab);
    pressed["展开 ▾"]?.();
    eq(`高级 has its button and it opens (Obsidian ${v})`, [!!pressed["展开 ▾"], tab.advanced], [true, true]);
  }
  proto.addButton = was;
  setApiVersion("1.8.7");
}
