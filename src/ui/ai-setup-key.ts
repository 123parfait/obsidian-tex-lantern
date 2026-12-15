// The API key card of the AI setup window (user review, 0.5.0: "a box to type in beats a paragraph that says where
// to go"): pick a service, paste the key, and one button checks it and turns it on. "Other" adds an address and a
// model, for any OpenAI-style service or a model on this computer. When the check fails, the AI you had before stays.
import type { AiCtx, AppCtx } from "../plugin-context";
import { apiBase, listModels, presetsFor } from "../ai/providers/openai";
import { webCheck } from "../services/web-check";
import { platform } from "../platform";
import { LANG, T } from "../i18n";
import { chooseAi } from "../settings/settings";

/** The choice for an address the user types. */
export const OTHER = "other";

/** What the card shows between redraws of the window. */
export interface KeyCard { service: string; key: string; base: string; model: string; lines: string[]; busy: boolean }

export const newKeyCard = (): KeyCard => ({ service: presetsFor(LANG)[0].id, key: "", base: "", model: "", lines: [], busy: false });

/** Enough filled in to try: a key (an address in your own network may need none), and for "Other" an address and a model. */
function ready(c: KeyCard): boolean {
  if (c.service !== OTHER) return !!c.key.trim();
  const base = apiBase(c.base);
  return !!base && !!c.model.trim() && (!!c.key.trim() || base.startsWith("http://"));
}

export function drawKeyCard(el: HTMLElement, p: AiCtx & AppCtx, c: KeyCard, redraw: () => void) {
  const s = p.settings, inUse = s.aiBackend === "openai" && s.aiConsent, list = presetsFor(LANG);
  const row = el.createDiv({ cls: "tl-setup-tool tl-setup-key" + (inUse ? " is-chosen" : "") });
  const info = row.createDiv({ cls: "tl-setup-info" });
  const head = info.createDiv({ cls: "tl-setup-head" });
  head.createSpan({ cls: "tl-setup-sub", text: T("选服务，粘贴 key。按用量从你在那家的余额里扣。", "Pick a service and paste the key. Billed per use from your balance there.") });
  if (inUse) head.createSpan({ cls: "tl-setup-inuse", text: T("正在用", "In use") });

  const form = info.createDiv({ cls: "tl-setup-form" });
  const pick = form.createEl("select", { cls: "dropdown" });
  for (const x of list) pick.createEl("option", { value: x.id, text: LANG === "en" ? x.name.en : x.name.zh });
  pick.createEl("option", { value: OTHER, text: T("其他（兼容 OpenAI）", "Other (OpenAI-compatible)") });
  pick.value = c.service;
  const key = form.createEl("input", { type: "password", placeholder: c.service === OTHER ? T("API key（本机模型可不填）", "API key (none for a local model)") : T("粘贴 API key", "Paste the API key") });
  key.value = c.key;
  const go = form.createEl("button", { cls: "mod-cta", text: c.busy ? T("检测中…", "Checking…") : inUse ? T("换成这个", "Use this one") : T("检测并使用", "Check and use") });
  const can = () => { go.disabled = c.busy || !ready(c); };
  key.oninput = () => { c.key = key.value; can(); };
  pick.onchange = () => { c.service = pick.value; c.lines = []; redraw(); };
  if (c.service === OTHER) {
    const more = info.createDiv({ cls: "tl-setup-form" });
    const base = more.createEl("input", { type: "text", placeholder: T("地址，比如 https://…/v1", "Address, e.g. https://…/v1") });
    base.value = c.base;
    base.oninput = () => { c.base = base.value; can(); };
    const model = more.createEl("input", { type: "text", cls: "tl-setup-model", placeholder: T("模型名", "Model name") });
    model.value = c.model;
    model.oninput = () => { c.model = model.value; can(); };
  }
  can();
  go.onclick = () => { void useKey(p, c, redraw); };

  const preset = list.find(x => x.id === c.service);
  if (c.lines.length) info.createDiv({ cls: "tl-setup-sub tl-setup-lines", text: c.lines.join("\n") });
  else {
    const foot = info.createDiv({ cls: "tl-setup-sub" });
    if (preset) foot.createEl("a", { href: preset.keys, text: T("去拿 key ↗", "Get a key ↗") });
    const note = platform.keyNote;
    if (note) foot.createSpan({ text: (preset ? " · " : "") + (LANG === "en" ? note[1] : note[0]) });
  }
}

export async function useKey(p: AiCtx & AppCtx, c: KeyCard, redraw: () => void) {
  const s = p.settings, other = c.service === OTHER, x = presetsFor(LANG).find(q => q.id === c.service) ?? presetsFor(LANG)[0];
  const base = other ? apiBase(c.base) : x.base;
  if (!base) { c.lines = [T("✗ 地址要以 https 开头（本机或局域网可以用 http）", "✗ The address must start with https (http only on this computer or your own network)")]; redraw(); return; }
  const before = { aiBackend: s.aiBackend, aiModel: s.aiModel, aiModelDeep: s.aiModelDeep, aiConsent: s.aiConsent, aiReady: s.aiReady, aiBaseUrl: s.aiBaseUrl };
  c.busy = true; c.lines = []; redraw();
  p.ai.stop();
  s.aiBaseUrl = base;
  chooseAi(s, "openai", other ? c.model.trim() : x.models[0], null);
  await p.setApiKey(c.key.trim());
  const ok = await webCheck({ settings: s, apiKey: () => p.apiKey(), list: listModels, ask: (q, how) => p.ai.ask(q, how), save: () => { void p.saveNow(); } },
    line => { c.lines.push(line); redraw(); });
  if (!ok) { p.ai.stop(); Object.assign(s, before); c.lines.push(T("没有换：还用原来的设置", "Nothing changed: your earlier choice stays")); }
  await p.saveNow();
  c.busy = false; redraw();
}
