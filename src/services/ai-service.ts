// The local AI (Claude Code / Codex on this computer): asking it at the cursor (the AI hotkey), the cache of whole-
// formula guesses, and the model lists for the settings. Whether AI may run by itself is decided in settings.ts
// (aiMayRunByItself: the user agreed, AI found and working).
import { Notice } from "obsidian";
import type { StateField } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Suggestion, mathContext } from "../core";
import { AiClient, buildPrompt, parseAnswer } from "../ai/client";
import { FormulaCache } from "../ai/formula-cache";
import type { AiProvider, ModelChoice } from "../ai/provider";
import { listProviders } from "../ai/providers";
import { Ghost, clearEffect, setEffect } from "../editor/state";
import { attachPreview } from "../editor/widget";
import { T } from "../i18n";
import { platform } from "../platform";
import { CoachSettings, aiMayRunByItself } from "../settings/settings";
import { autoAiAllowed } from "./ai-gate";

/** What the AI part needs from the app. */
export interface AiHost {
  settings: CoachSettings;
  ghostField: StateField<Ghost | null> | null;
  saveSoon(): void;
  saveData(data: unknown): Promise<void>;
  styleNote(): string;
}

export class AiService {
  readonly client: AiClient;
  /** AI guesses of the whole formula after $ (and rewrites of messy math), cached by their text. */
  readonly formulaCache: FormulaCache;
  /** Bumped to drop an answer still on its way (Esc, a newer request). */
  seq = 0;
  /** When an AI suggestion was last taken (the AI practice level checks this). */
  acceptedAt = 0;
  private builtInModels: Record<string, ModelChoice[]> = {};

  constructor(private host: AiHost) {
    this.client = new AiClient(() => host.settings, () => host.saveSoon());
    this.formulaCache = new FormulaCache(p => this.client.ask(p, 15000), () => host.styleNote());
  }

  /** Read the built-in model lists once (desktop only). */
  loadModelLists() {
    if (platform.ai) for (const pr of listProviders()) void pr.models(null).then(l => { this.builtInModels[pr.id] = l; });
  }

  /** AI may guess whole formulas by itself: setting on, the user agreed, AI checked as ready. */
  formulaOn(): boolean {
    const s = this.host.settings;
    return platform.ai && s.enabled && s.aiFormula && aiMayRunByItself(s);
  }

  /** Ask the local AI for one suggestion at the cursor and show it as ghost text. */
  async suggest(view: EditorView, auto = false) {
    const host = this.host, field = host.ghostField;
    if (!platform.ai || host.settings.aiBackend === "off" || !field) return;
    // AI stays off until the user turned it on ("Use this" in the setup, or the switch in the settings)
    if (!host.settings.aiConsent) { new Notice(T("AI 还没打开：在设置里打开“允许 TeX Lantern 用 AI”，或在「AI 引导」里点「用这个」", "AI is not on yet: turn on “Let TeX Lantern use AI” in the settings, or click “Use this” in AI setup"), 8000); return; }
    const state = view.state;
    const pos = state.selection.main.head;
    if (!state.selection.main.empty) return;
    // Asked by itself (on a pause): the same gate as every automatic request, checked right before sending
    if (auto && !autoAiAllowed(host.settings, "prose", state.doc.sliceString(0, pos), platform.ai)) return;
    const before = state.doc.sliceString(Math.max(0, pos - 1500), pos);
    const line = state.doc.lineAt(pos);
    const after = line.text.slice(pos - line.from);
    const inMath = mathContext(state.doc.sliceString(0, pos)).mode !== "none";
    const seq = ++this.seq;
    const base = { from: pos, pos, replace: false, math: inMath };
    view.dispatch({ effects: setEffect.of({ items: [{ ...base, id: "ai-wait", insert: "", hint: T("✨ AI 想一下…（Esc 取消）", "✨ AI is thinking… (Esc to cancel)") }], index: 0 }) });
    try {
      const text = await this.client.ask(buildPrompt(before, after, inMath, host.styleNote()));
      if (host.settings.aiReady !== true) { host.settings.aiReady = true; host.saveSoon(); } // it works (whether it may run by itself is the user's choice)
      const a = parseAnswer(text, Math.min(before.length, 200));
      // Only show it if nothing moved while waiting
      if (seq !== this.seq || view.state.doc !== state.doc || view.state.selection.main.head !== pos) return;
      const g = view.state.field(field, false);
      if (g && g.items[0]?.id !== "ai-wait") return; // user dismissed it
      if (!a) { view.dispatch({ effects: clearEffect.of(null) }); if (!auto) new Notice(T("AI 没给出建议", "AI had no suggestion")); return; }
      const items: Suggestion[] = [{ ...base, id: "ai", from: pos - a.replace, insert: a.insert, replace: a.replace > 0, hint: "✨ " + a.hint }];
      if (host.settings.showPreview) attachPreview(view.state, items);
      view.dispatch({ effects: setEffect.of({ items, index: 0 }) });
    } catch (e) {
      if (seq !== this.seq) return;
      view.dispatch({ effects: clearEffect.of(null) });
      const msg = (e as Error).message;
      if (msg === "busy") return;
      new Notice(msg === "NOT_SIGNED_IN" ? T("TeX Lantern：Claude Code / Codex 还没登录，去设置里点「登录」", "TeX Lantern: Claude Code / Codex is not signed in — click Sign in in the settings") : T("TeX Lantern AI 出错：", "TeX Lantern AI error: ") + msg.slice(0, 150), 8000);
    }
  }

  /** Models for the dropdown: the last list read from the program, else the provider's built-in one. */
  modelList(provider: AiProvider): ModelChoice[] {
    return this.host.settings.aiModels[provider.id]?.list ?? this.builtInModels[provider.id] ?? [];
  }

  /** Ask the program for its models again (after Check, or when its version changed) and remember them. */
  async refreshModels(provider: AiProvider, exe: string, version: string | null) {
    try {
      const list = await provider.models(exe);
      if (list.length) { this.host.settings.aiModels[provider.id] = { version, list }; await this.host.saveData(this.host.settings); }
    } catch { /* keep the old list */ }
  }

  stop() { this.client.stop(); }
}
