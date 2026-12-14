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
import { CoachSettings, aiAnswersShown, aiMay } from "../settings/settings";
import type { AiKind } from "../ai/usage";
import type { AiMemory } from "../learning/ai-memory";
import { autoAiAllowed } from "./ai-gate";
import { MAX_SELECTION, readSelectionAnswer, selectionPrompt, whereOf } from "./selection-rewrite";
import { askPrompt, askedOn, needsContext, readAskAnswer } from "./ask";

/** What the AI part needs from the app. */
export interface AiHost {
  settings: CoachSettings;
  ghostField: StateField<Ghost | null> | null;
  saveSoon(): void;
  saveData(data: unknown): Promise<void>;
  styleNote(): string;
  /** A request found the AI signed out (shows the small ⚠ next to the status light). */
  reportSignedOut?(): void;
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
    // Formula guesses and messy-math rewrites are always sent by TeX Lantern itself: they count toward the daily cap
    this.formulaCache = new FormulaCache((p, key) => this.client.ask(p, { timeoutMs: 15000, kind: key.startsWith("rewrite:") ? "rewrite" : "formula", auto: true }), () => host.styleNote());
  }

  /** Read the built-in model lists once (desktop only). */
  loadModelLists() {
    if (platform.ai) for (const pr of listProviders()) void pr.models(null).then(l => { this.builtInModels[pr.id] = l; });
  }

  /** Cached AI answers may be shown: the mode lets AI work by itself, the user agreed, AI checked as ready. */
  formulaOn(): boolean {
    const s = this.host.settings;
    return platform.ai && s.enabled && aiAnswersShown(s);
  }

  /**
   * The AI key: AI stays off until the user turned it on ("Use this" in the setup, or the switch in the settings),
   * and the local-only mode never asks. Says why in a notice.
   */
  private manualAllowed(): boolean {
    const s = this.host.settings;
    if (aiMay(s, "manual", 0)) return true;
    new Notice(!s.aiConsent
      ? T("AI 还没打开：在设置里打开“允许 TeX Lantern 用 AI”，或在「AI 引导」里点「用这个」", "AI is not on yet: turn on “Let TeX Lantern use AI” in the settings, or click “Use this” in AI setup")
      : T("现在是「纯本地」模式，不用 AI：可以在设置 → AI 里换一档", "Local-only mode is on, so no AI: pick another mode under Settings → AI"), 8000);
    return false;
  }

  /** Which kind of request the AI suggestion on screen came from (for acceptance per kind). */
  shownKind: AiKind = "manual";

  /** Ask the local AI for one suggestion at the cursor and show it as ghost text. */
  async suggest(view: EditorView, auto = false) {
    const host = this.host, field = host.ghostField;
    if (!platform.ai || host.settings.aiBackend === "off" || !field) return;
    if (!auto && !this.manualAllowed()) return;
    const state = view.state;
    const pos = state.selection.main.head;
    if (!state.selection.main.empty) { if (!auto) await this.rewriteSelection(view); return; }
    // The AI key on ";;request" does what Tab would
    const here = state.doc.lineAt(pos);
    const asked = auto ? null : askedOn(state.doc.sliceString(here.from, pos), host.settings.askTrigger);
    if (asked) { await this.ask(view, here.from + asked.start, asked.request); return; }
    // Asked by itself (on a pause): the same gate as every automatic request, checked right before sending
    if (auto && !autoAiAllowed(host.settings, "prose", state.doc.sliceString(0, pos), platform.ai, this.client.usage.autoToday())) return;
    const before = state.doc.sliceString(Math.max(0, pos - 1500), pos);
    const line = state.doc.lineAt(pos);
    const after = line.text.slice(pos - line.from);
    const inMath = mathContext(state.doc.sliceString(0, pos)).mode !== "none";
    const seq = ++this.seq;
    const base = { from: pos, pos, replace: false, math: inMath };
    view.dispatch({ effects: setEffect.of({ items: [{ ...base, id: "ai-wait", insert: "", hint: T("✨ AI 想一下…（Esc 取消）", "✨ AI is thinking… (Esc to cancel)") }], index: 0 }) });
    try {
      const text = await this.client.ask(buildPrompt(before, after, inMath, host.styleNote()), { kind: auto ? "auto" : "manual", auto });
      if (host.settings.aiReady !== true) { host.settings.aiReady = true; host.saveSoon(); } // it works (whether it may run by itself is the user's choice)
      const a = parseAnswer(text, Math.min(before.length, 200));
      // Only show it if nothing moved while waiting
      if (seq !== this.seq || view.state.doc !== state.doc || view.state.selection.main.head !== pos) return;
      const g = view.state.field(field, false);
      if (g && g.items[0]?.id !== "ai-wait") return; // user dismissed it
      if (!a) { view.dispatch({ effects: clearEffect.of(null) }); if (!auto) new Notice(T("AI 没给出建议", "AI had no suggestion")); return; }
      const items: Suggestion[] = [{ ...base, id: "ai", from: pos - a.replace, insert: a.insert, replace: a.replace > 0, hint: "✨ " + a.hint }];
      if (host.settings.showPreview) attachPreview(view.state, items);
      this.shownKind = auto ? "auto" : "manual";
      view.dispatch({ effects: setEffect.of({ items, index: 0 }) });
    } catch (e) {
      if (seq !== this.seq) return;
      view.dispatch({ effects: clearEffect.of(null) });
      const msg = (e as Error).message;
      if (msg === "busy") return;
      if (msg === "NOT_SIGNED_IN") host.reportSignedOut?.();
      new Notice(msg === "NOT_SIGNED_IN" ? T("TeX Lantern：Claude Code / Codex 还没登录，去设置里点「登录」", "TeX Lantern: Claude Code / Codex is not signed in — click Sign in in the settings") : T("TeX Lantern AI 出错：", "TeX Lantern AI error: ") + msg.slice(0, 150), 8000);
    }
  }

  /** Tab after ";;request" may ask AI: desktop, AI chosen, the user agreed and the mode allows the AI key. */
  askOn(): boolean {
    const s = this.host.settings;
    return platform.ai && s.enabled && s.aiBackend !== "off" && aiMay(s, "manual", 0);
  }

  /** ";;request" + Tab: AI writes the Markdown for it, shown as gray text in place of the request. */
  async ask(view: EditorView, from: number, request: string) {
    const host = this.host, field = host.ghostField;
    if (!platform.ai || !field || !this.manualAllowed()) return;
    const state = view.state, pos = state.selection.main.head;
    const inMath = mathContext(state.doc.sliceString(0, from)).mode !== "none";
    const seq = ++this.seq;
    const base = { from, pos, replace: true, math: inMath };
    view.dispatch({ effects: setEffect.of({ items: [{ ...base, id: "ai-wait", insert: "", hint: T("✨ AI 在写…（Esc 取消）", "✨ AI is writing… (Esc to cancel)") }], index: 0 }) });
    try {
      const raw = await this.client.ask(askPrompt(request, state.doc.sliceString(0, from), inMath, host.settings.aiRules, host.styleNote()), { kind: "manual", timeoutMs: 40000 });
      const a = readAskAnswer(raw);
      if (seq !== this.seq || view.state.doc !== state.doc || view.state.selection.main.head !== pos) return;
      const g = view.state.field(field, false);
      if (g && g.items[0]?.id !== "ai-wait") return;
      if (!a) { view.dispatch({ effects: clearEffect.of(null) }); new Notice(T("AI 没给出答案", "AI had no answer")); return; }
      this.shownKind = "manual";
      const keep = needsContext(request) ? undefined : { kind: "ask" as const, intent: request, tex: a, name: "" }; // about the text around it: never kept
      const items: Suggestion[] = [{ ...base, id: "ai-ask", insert: a, hint: T("✨ AI 写好的", "✨ Written by AI"), learnAs: keep }];
      // How it will look, before Tab (the gray source text itself is cut short when there is a preview)
      if (host.settings.showPreview) attachPreview(view.state, items);
      view.dispatch({ effects: setEffect.of({ items, index: 0 }) });
    } catch (e) {
      if (seq !== this.seq) return;
      view.dispatch({ effects: clearEffect.of(null) });
      const msg = (e as Error).message;
      if (msg === "busy") return;
      if (msg === "NOT_SIGNED_IN") host.reportSignedOut?.();
      new Notice(T("TeX Lantern AI 出错：", "TeX Lantern AI error: ") + msg.slice(0, 150), 8000);
    }
  }

  /** Selected text + the AI key: AI fixes only its formatting, shown as gray text for the selection (Tab applies). */
  private async rewriteSelection(view: EditorView) {
    const host = this.host, field = host.ghostField!;
    const state = view.state, sel = state.selection.main;
    if (state.selection.ranges.length !== 1) return;
    const selected = state.doc.sliceString(sel.from, sel.to);
    if (!selected.trim()) return;
    if (selected.length > MAX_SELECTION) { new Notice(T("选得太多了：一次最多 2000 个字", "Too much selected: at most 2000 characters at a time"), 5000); return; }
    const where = whereOf(state.doc.lineAt(sel.from).text, mathContext(state.doc.sliceString(0, sel.from)).mode !== "none");
    const seq = ++this.seq;
    const base = { from: sel.from, to: sel.to, pos: sel.head, replace: true, math: where === "math" };
    view.dispatch({ effects: setEffect.of({ items: [{ ...base, id: "ai-wait", insert: "", hint: T("✨ AI 在整理选中文字的格式…（Esc 取消）", "✨ AI is fixing the formatting of the selection… (Esc to cancel)") }], index: 0 }) });
    try {
      const raw = await this.client.ask(selectionPrompt(selected, where), { kind: "manual", timeoutMs: 30000 });
      const a = readSelectionAnswer(raw, selected);
      const now = view.state.selection.main;
      if (seq !== this.seq || view.state.doc !== state.doc || now.from !== sel.from || now.to !== sel.to) return;
      const g = view.state.field(field, false);
      if (g && g.items[0]?.id !== "ai-wait") return; // dismissed
      if (!a) { view.dispatch({ effects: clearEffect.of(null) }); new Notice(T("格式没问题，不用改", "The formatting is fine: nothing to change")); return; }
      this.shownKind = "manual";
      view.dispatch({ effects: setEffect.of({ items: [{ ...base, id: "sel:ai", insert: a, hint: T("✨ AI 整理好的格式（意思不变）", "✨ Formatting fixed by AI (same meaning)") }], index: 0 }) });
    } catch (e) {
      if (seq !== this.seq) return;
      view.dispatch({ effects: clearEffect.of(null) });
      const msg = (e as Error).message;
      if (msg === "busy") return;
      if (msg === "NOT_SIGNED_IN") host.reportSignedOut?.();
      new Notice(T("TeX Lantern AI 出错：", "TeX Lantern AI error: ") + msg.slice(0, 150), 8000);
    }
  }

  /**
   * A suggestion was taken with Tab: count it (AI or local, for the acceptance and local-solved numbers), and keep
   * an AI formula you took so similar words get it again without asking AI.
   */
  accepted(s: Suggestion, memory: AiMemory) {
    const kind: AiKind | null = s.id === "ai" || s.id === "sel:ai" || s.id === "ai-ask" ? this.shownKind : s.id === "ai-formula" ? "formula" : s.id === "ai-rewrite" ? "rewrite" : null;
    this.client.usage.accepted(kind);
    const keep = s.learnAs;
    if (!keep) return;
    if (s.id.startsWith("remembered")) {
      const r = memory.list.find(x => x.kind === keep.kind && x.intent === keep.intent);
      if (r) memory.used(r);
    } else memory.remember(keep.kind, keep.intent, keep.tex, keep.name);
    this.host.saveSoon();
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
