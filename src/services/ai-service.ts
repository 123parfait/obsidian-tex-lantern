// The AI (Claude Code / Codex on this computer, or a web API with the user's key): asking it at the cursor (the AI hotkey), the cache of whole-
// formula guesses, and the model lists for the settings. Whether AI may run by itself is decided in settings.ts
// (aiMayRunByItself: the user agreed, AI found and working).
import { noteTrouble } from "../platform/trouble";
import { Notice } from "obsidian";
import type { EditorState, StateField } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Suggestion, contextAt } from "../core";
import { AiClient, buildPrompt, parseAnswer } from "../ai/client";
import { FormulaCache } from "../ai/formula-cache";
import type { AiProvider, ModelChoice } from "../ai/provider";
import { getProvider, listProviders } from "../ai/providers";
import { bodyStart } from "../context/identity";
import { textBefore } from "../context/request";
import { Ghost, clearEffect, setEffect } from "../editor/state";
import { attachPreview } from "../editor/widget";
import { T } from "../i18n";
import { CoachSettings, aiAnswersShown, aiMay } from "../settings/settings";
import type { AiKind } from "../ai/usage";
import type { AiMemory } from "../learning/ai-memory";
import { AutoAi, autoAiAllowed } from "../editor/ai-gate";
import { MAX_SELECTION, readSelectionAnswer, selectionPrompt, whereOf } from "./selection-rewrite";
import { askedOn } from "./ask";
import { NEEDS_FIX, aiErrorText, aiHintText } from "../i18n/ai-errors";

/** What the AI part needs from the app. */
export interface AiHost {
  settings: CoachSettings;
  ghostField: StateField<Ghost | null> | null;
  saveSoon(): void;
  saveNow(): Promise<void>;
  styleNote(): string;
  /** A request found the AI signed out, or its API key refused (shows the small ⚠ next to the status light). */
  reportSignedOut?(): void;
  /** A request found that the program cannot use its model (usually: too old): the ⚠ offers the update. */
  reportTooOld?(): void;
  /** The API key for the web AI service in the settings ("" = none). */
  apiKey?(): string;
  /** AI is off for the note this editor shows (settings › AI context): nothing is sent from it. */
  aiOffAt?(state: EditorState): boolean;
  /** ";;request" at the cursor becomes an AI task (services/task-service.ts). */
  sendTask?(view: EditorView, from: number, request: string, deep: boolean): void;
}

/** One editor's AI requests. */
interface AiSession { seq: number }
/** One request: its editor, that editor's session, and its number there. */
interface Ticket { view: EditorView; session: AiSession; seq: number }

export class AiService {
  readonly client: AiClient;
  /** AI guesses of the whole formula after $ (and rewrites of messy math), cached by their text. */
  readonly formulaCache: FormulaCache;
  /** Each editor's own requests (split panes, pop-out windows): a request in one never drops or clears another's. */
  private sessions = new WeakMap<EditorView, AiSession>();
  /** When an AI suggestion was last taken (the AI practice level checks this). */
  acceptedAt = 0;
  private builtInModels: Record<string, ModelChoice[]> = {};

  constructor(private host: AiHost) {
    this.client = new AiClient(() => host.settings, () => host.saveSoon(), () => host.apiKey?.() ?? "");
    // Formula guesses and messy-math rewrites are always sent by TeX Lantern itself: they count toward the daily cap
    this.formulaCache = new FormulaCache((p, key) => this.client.ask(p, { timeoutMs: 15000, kind: key.startsWith("rewrite:") ? "rewrite" : "formula", auto: true }), () => host.styleNote());
  }

  /** Read the built-in model lists once. */
  loadModelLists() {
    for (const pr of listProviders()) void pr.models(null).then(l => { this.builtInModels[pr.id] = l; });
  }

  /** The AI chosen in the settings can work on this device (on a phone: only a web service with an API key). */
  here(): boolean { return !!getProvider(this.host.settings.aiBackend); }

  /** Cached AI answers may be shown: the mode lets AI work by itself, the user agreed, AI checked as ready. */
  formulaOn(): boolean {
    const s = this.host.settings;
    return this.here() && s.enabled && aiAnswersShown(s);
  }

  /**
   * The AI key: AI stays off until the user turned it on ("Use this" in the setup, or the switch in the settings),
   * and the local-only mode never asks. Says why in a notice.
   */
  manualAllowed(): boolean {
    const s = this.host.settings;
    if (aiMay(s, "manual", 0)) return true;
    new Notice(!s.aiConsent
      ? T("AI 还没打开：在设置 → AI 补全 →「用哪个 AI」里选一个，或在「AI 引导」里点「用这个」", "AI is not on yet: pick one under Settings → AI completion → “Which AI”, or click “Use this” in AI setup")
      : T("现在是「纯本地」模式，不用 AI：可以在设置 → AI 补全 →「AI 用多少」里换一档", "Local-only mode is on, so no AI: pick another mode under Settings → AI completion → “How much AI”"), 8000);
    return false;
  }

  private session(view: EditorView): AiSession {
    let s = this.sessions.get(view);
    if (!s) { s = { seq: 0 }; this.sessions.set(view, s); }
    return s;
  }

  /** Drop the AI answer still on its way in this editor (Esc). Other editors keep theirs. */
  cancel(view: EditorView) { this.session(view).seq++; }

  /** Start a request in this editor: shows "AI is thinking" there, and drops an older request of the same editor. */
  private begin(view: EditorView, wait: Suggestion): Ticket {
    const session = this.session(view);
    const t = { view, session, seq: ++session.seq };
    view.dispatch({ effects: setEffect.of({ items: [wait], index: 0 }) });
    return t;
  }

  /** Still the newest request of its editor (not cancelled, not replaced) and the editor is still open. */
  private current(t: Ticket): boolean { return !this.stopped && t.session.seq === t.seq && t.view.dom.isConnected; }

  /** Its "AI is thinking" is still what the editor shows (no ghost at all counts too: nothing to overwrite). */
  private stillWaiting(t: Ticket): boolean {
    const g = t.view.state.field(this.host.ghostField!, false);
    return !g || g.items[0]?.id === "ai-wait";
  }

  /** Show the answer of a request, only when it is current and the editor still shows its own "AI is thinking". */
  private show(t: Ticket, items: Suggestion[]) {
    if (this.current(t) && this.stillWaiting(t)) t.view.dispatch({ effects: setEffect.of({ items, index: 0 }) });
  }

  /** A request ended with nothing to show: take away its own "AI is thinking", never other gray text. */
  private settle(t: Ticket) {
    if (!this.current(t)) return;
    const g = t.view.state.field(this.host.ghostField!, false);
    if (g?.items[0]?.id === "ai-wait") t.view.dispatch({ effects: clearEffect.of(null) });
  }

  /** A request failed in a way the settings can fix: show the small ⚠ (and stop asking by itself with a wrong key). */
  noteFailure(msg: string) {
    noteTrouble("ai", msg);
    if (NEEDS_FIX.includes(msg)) {
      this.host.reportSignedOut?.();
      // A wrong key stays wrong: no more requests by itself until it is changed in the settings
      if (msg !== "NOT_SIGNED_IN") { this.host.settings.aiReady = false; this.host.saveSoon(); }
    }
    if (msg === "MODEL_UNAVAILABLE") this.host.reportTooOld?.(); // waiting longer would not help: the ⚠ offers the update
  }

  /**
   * A request failed or timed out. What went wrong is said right where you were writing, in place of its own
   * "AI is writing…" (typing on makes it go), not in a corner notice that is easy to miss; a notice only when that
   * place is gone. A request sent by itself stays quiet unless waiting cannot fix it.
   */
  private failed(t: Ticket, e: unknown, auto: boolean, sayAll = false) {
    if (!this.current(t)) return;
    const msg = (e as Error).message;
    this.noteFailure(msg);
    const quiet = auto && !sayAll && !NEEDS_FIX.includes(msg) && msg !== "MODEL_UNAVAILABLE";
    if (quiet || (msg === "busy" && auto)) { this.settle(t); return; }
    this.say(t, aiHintText(msg), aiErrorText(msg));
  }

  /** End a request with a word at the cursor, in place of its own "AI is writing…"; a notice when that is gone. */
  private say(t: Ticket, hint: string, notice = hint) {
    if (!this.current(t)) return;
    const g = t.view.state.field(this.host.ghostField!, false), wait = g?.items[0]?.id === "ai-wait" ? g.items[0] : null;
    if (wait) t.view.dispatch({ effects: setEffect.of({ items: [{ ...wait, id: "ai-error", insert: "", hint, keepHint: true }], index: 0 }) });
    else new Notice(notice, 8000);
  }

  /** One AI suggestion at the cursor as ghost text. gate: which kind of automatic request this is (a pause anywhere = "prose"; words that ask for math = "formula"). */
  async suggest(view: EditorView, auto = false, gate: AutoAi = "prose") {
    const host = this.host, field = host.ghostField;
    if (!this.here() || !field) return;
    if (!auto && !this.manualAllowed()) return;
    const state = view.state, pos = state.selection.main.head;
    // AI is off in this place, or the cursor is in the properties block: nothing leaves
    if (host.aiOffAt?.(state) || pos < bodyStart(state.doc)) return;
    if (!state.selection.main.empty) { if (!auto) await this.rewriteSelection(view); return; }
    // The AI key on ";;request" does what Tab would
    const here = state.doc.lineAt(pos);
    const asked = auto ? null : askedOn(state.doc.sliceString(here.from, pos), host.settings.askTrigger);
    if (asked) { host.sendTask?.(view, here.from + asked.start, asked.request, !!asked.deep); return; }
    // Asked by itself (on a pause): the same gate as every automatic request, checked right before sending
    if (auto && !autoAiAllowed(host.settings, gate, state.doc.sliceString(0, pos), this.here(), this.client.usage.autoToday(), contextAt(state.doc, pos))) return;
    const before = textBefore(state.doc, pos, 1500); // never the properties block at the top of the note
    const after = here.text.slice(pos - here.from);
    const inMath = contextAt(state.doc, pos).mode !== "none";
    const base = { from: pos, pos, replace: false, math: inMath };
    const t = this.begin(view, { ...base, id: "ai-wait", insert: "", hint: T("✨ AI 想一下…（Esc 取消）", "✨ AI is thinking… (Esc to cancel)") });
    try {
      const text = await this.client.ask(buildPrompt(before, after, inMath, host.styleNote()), { kind: auto ? "auto" : "manual", auto });
      if (this.stopped) return; // the plugin turned off meanwhile: touch nothing
      if (host.settings.aiReady !== true) { host.settings.aiReady = true; host.saveSoon(); } // it works (whether it may run by itself is the user's choice)
      const a = parseAnswer(text, Math.min(before.length, 200));
      // Only show it if nothing moved while waiting
      if (!this.current(t) || view.state.doc !== state.doc || view.state.selection.main.head !== pos) { this.settle(t); return; }
      if (!a) { if (auto) this.settle(t); else this.say(t, T("AI 这次没给出建议", "AI had no suggestion this time")); return; }
      const items: Suggestion[] = [{ ...base, id: "ai", from: pos - a.replace, insert: a.insert, replace: a.replace > 0, hint: "✨ " + a.hint, aiKind: auto ? "auto" : "manual" }];
      if (host.settings.showPreview) attachPreview(view.state, items);
      this.show(t, items);
    } catch (e) {
      this.failed(t, e, auto);
    }
  }

  /** Tab after ";;request" may ask AI: an AI this device can use is chosen, the user agreed and the mode allows the AI key. */
  askOn(): boolean {
    const s = this.host.settings;
    return this.here() && s.enabled && aiMay(s, "manual", 0);
  }

  /** Selected text + the AI key: AI fixes only its formatting, shown as gray text for the selection (Tab applies). */
  private async rewriteSelection(view: EditorView) {
    const state = view.state, sel = state.selection.main;
    if (state.selection.ranges.length !== 1) return;
    const selected = state.doc.sliceString(sel.from, sel.to);
    if (!selected.trim() || sel.from < bodyStart(state.doc)) return; // the properties block is never sent from here
    if (selected.length > MAX_SELECTION) { new Notice(T("选得太多了：一次最多 2000 个字", "Too much selected: at most 2000 characters at a time"), 5000); return; }
    const where = whereOf(state.doc.lineAt(sel.from).text, contextAt(state.doc, sel.from).mode !== "none");
    const base = { from: sel.from, to: sel.to, pos: sel.head, replace: true, math: where === "math" };
    const t = this.begin(view, { ...base, id: "ai-wait", insert: "", hint: T("✨ AI 在整理选中文字的格式…（Esc 取消）", "✨ AI is fixing the formatting of the selection… (Esc to cancel)") });
    try {
      const raw = await this.client.ask(selectionPrompt(selected, where), { kind: "manual", timeoutMs: 30000 });
      const a = readSelectionAnswer(raw, selected);
      const now = view.state.selection.main;
      if (!this.current(t) || view.state.doc !== state.doc || now.from !== sel.from || now.to !== sel.to) { this.settle(t); return; }
      if (!a) { this.say(t, T("✓ 格式没问题，不用改", "✓ The formatting is fine: nothing to change")); return; }
      this.show(t, [{ ...base, id: "sel:ai", insert: a, hint: T("✨ AI 整理好的格式（意思不变）", "✨ Formatting fixed by AI (same meaning)"), aiKind: "manual" }]);
    } catch (e) {
      this.failed(t, e, false, true);
    }
  }

  /**
   * A suggestion was taken with Tab: count it (AI or local, for the acceptance and local-solved numbers), and keep
   * an AI formula you took so similar words get it again without asking AI.
   */
  accepted(s: Suggestion, memory: AiMemory) {
    const kind: AiKind | null = s.id === "ai" || s.id === "sel:ai" || s.id === "task" ? s.aiKind ?? "manual" : s.id === "ai-formula" ? "formula" : s.id === "ai-rewrite" ? "rewrite" : null;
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
      const was = this.host.settings.aiModels[provider.id]; // the model "default" used stays known until a new version
      if (list.length) { this.host.settings.aiModels[provider.id] = { version, list, actual: was?.version === version ? was.actual : undefined }; await this.host.saveNow(); }
    } catch (e) { noteTrouble("model-list", e); /* keep the old list */ }
  }

  /** Stop the AI programs (another model or program was chosen). */
  stop() { this.client.stop(); }
  private stopped = false;
  private warmedAt = 0;
  /**
   * Have the AI program started before it is needed (it sends nothing and costs no quota): when you type the ";;"
   * trigger. Never at start-up. Only when you turned AI on and it works.
   */
  warmUp() {
    const s = this.host.settings;
    if (this.stopped || !this.here() || !s.enabled || !s.aiConsent || s.aiReady !== true) return;
    const now = Date.now();
    if (now - this.warmedAt < 30_000) return;
    this.warmedAt = now;
    this.client.warmUp();
  }

  /** Plugin off: stop the AI programs, and drop answers still on their way. */
  unload() { this.stopped = true; this.client.stop(); }
}
