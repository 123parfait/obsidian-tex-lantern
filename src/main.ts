// TeX Lantern: gray suggestions that teach Markdown and formulas while you type.
// This file only wires the parts together. The work lives in src/services/ (see ARCHITECTURE.md):
// suggestions (text → gray text), AI, practice note, learning from your notes.
import { aiOffFor } from "./context/privacy";
import { bodyStart } from "./context/identity";
import { MarkdownView, Platform, Plugin, editorInfoField, TAbstractFile, TFile, getLanguage } from "obsidian";
import type { ChangeDesc, EditorState, Extension, StateField } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Pack, Suggestion, clearPacks, registerPack } from "./core";
import { registerBuiltIns } from "./features";
import type { HabitData } from "./learning/habits";
import { KEYS, setKeyLabels, setLang } from "./i18n";
import { mobile, platform, usePlatform } from "./platform";
import { effectiveKeys } from "./settings/keys";
import type { AiProvider, ModelChoice } from "./ai/provider";
import { AiSetupModal } from "./ui/ai-setup";
import { CoachSettings, DEFAULTS, migrateSettings } from "./settings/settings";
import { forDevice, forFile } from "./settings/device";
import { CoachSettingTab } from "./settings/tab";
import { Ghost, slotField } from "./editor/state";
import { attachPreview } from "./editor/widget";
import { makeGhostField } from "./editor/ghost-field";
import { makeKeymap } from "./editor/keys";
import { makeWatcher } from "./editor/watcher";
import { makeSelectionWatcher } from "./editor/selection";
import { makeLineCheck } from "./editor/line-check";
import { makeLineLeave } from "./editor/line-leave";
import { makeMathView, pairDeleteKeymap } from "./editor/math-assist";
import { installPreviewRenderer } from "./ui/preview";
import { setBoxSize } from "./editor/widget";
import { registerCommands } from "./commands";
import { addStatusLight } from "./ui/status-light";
import { watchTableDelete } from "./editor/table-delete";
import { makePracticeCards } from "./editor/practice-cards";
import { Shown, SuggestionService } from "./services/suggestion-service";
import { LearningService } from "./services/learning-service";
import type { AutoAi } from "./services/ai-gate";
import { AiService } from "./services/ai-service";
import { PracticeService } from "./services/practice-service";
import { pictureHost } from "./services/image-load";
import { TaskService } from "./services/task-service";
import { fileIo } from "./services/task-history";
import { makeTaskView } from "./editor/task-view";
import { makeTalkBlocks } from "./editor/talk-block";
import { makeReadyPanel } from "./editor/ready-panel";
import { makeReadyBubble } from "./editor/ready-bubble";
import { notesHost } from "./services/attach-notes";
import { bubbleHost, panelHost, taskViewHost } from "./services/task-hosts";
import { makeSelGuard } from "./editor/sel-guard";
import { AiProblem, checkAi } from "./services/ai-health";
import { getApiKey, setApiKey } from "./settings/api-key";
import { contextCarry } from "./editor/context-carry";
import { getProvider } from "./ai/providers";
import type { PluginContext } from "./plugin-context";

export type { Shown } from "./services/suggestion-service";

export default class TexLantern extends Plugin implements PluginContext {
  settings: CoachSettings = DEFAULTS;
  paintLight: () => void = () => {};
  /** What is wrong with the chosen AI right now (shown as a small ⚠ next to the status light), or null. */
  aiProblem: AiProblem | null = null;
  /** For other plugins / future add-on packs: app.plugins.plugins["tex-lantern"].api.registerPack({...}) */
  api = { registerPack: (p: Pack) => registerPack(p) };
  ghostField: StateField<Ghost | null> | null = null;
  /** Accept the suggestion now (set by the keymap; used by the tap button on phones). */
  acceptNow: (view: EditorView) => boolean = () => false;
  dismissNow: (view: EditorView) => boolean = () => false;
  taskDo: PluginContext["taskDo"] = () => false;

  readonly learning = new LearningService({
    list: () => this.app.vault.getMarkdownFiles().map(f => f.path),
    read: async path => { const f = this.app.vault.getAbstractFileByPath(path); return f instanceof TFile ? this.app.vault.cachedRead(f) : ""; },
    enabled: () => this.settings.learnFromVault,
    stamp: path => { const f = this.app.vault.getAbstractFileByPath(path); return f instanceof TFile ? `${f.stat.mtime}:${f.stat.size}` : ""; },
  }, () => this.settings, () => this.saveSoon(), {
    // what was learned from your notes, kept next to the settings in a few small files (this device only)
    load: async k => { const p = this.learnedPath(k); return await this.app.vault.adapter.exists(p) ? this.app.vault.adapter.read(p) : null; },
    save: async (k, text) => {
      const a = this.app.vault.adapter, p = this.learnedPath(k), dir = p.slice(0, p.lastIndexOf("/"));
      if (!text) { if (await a.exists(p)) await a.remove(p); return; }
      if (!(await a.exists(dir))) await a.mkdir(dir);
      await a.write(p, text);
    },
  });
  private get ownDir() { return this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`; }
  private learnedPath(k: number) { return `${this.ownDir}/learned/${k}.json`; }
  readonly aiService = new AiService(this);
  /** AI tasks: ";;" and ";;;" requests that work in the background and wait at their place. */
  readonly tasks = new TaskService({
    settings: () => this.settings,
    saveSoon: () => this.saveSoon(),
    ask: (prompt, how) => this.aiService.client.ask(prompt, how),
    mayAsk: auto => (auto ? this.aiService.askOn() : this.aiService.manualAllowed()),
    aiOn: () => this.aiService.askOn(),
    failure: code => this.aiService.noteFailure(code),
    styleNote: () => this.styleNote(),
    noteOf: state => this.noteOf(state),
    preview: (state, items) => attachPreview(state, items),
    took: kind => this.aiService.client.usage.accepted(kind),
    historyIo: fileIo(this.app.vault.adapter, this.ownDir), // deep discussions kept on this device (plugin folder only)
    ...pictureHost(() => this.app, () => this.settings, () => this.saveSoon()),
  });
  readonly practice = new PracticeService(this);
  readonly suggestions = new SuggestionService({
    settings: () => this.settings,
    learner: () => this.learning.learner,
    habits: () => this.learning.habits,
    aiFormulaOn: () => this.aiService.formulaOn(),
    aiAskOn: () => this.aiService.askOn(),
    aiGuess: k => this.aiService.formulaCache.get(k),
    preview: attachPreview,
    seen: () => this.saveSoon(),
    memory: () => this.learning.memory,
  });

  // Short names the editor, settings and windows use
  get index() { return this.learning.index; }
  get learner() { return this.learning.learner; }
  get habits() { return this.learning.habits; }
  get ai() { return this.aiService.client; }
  get formulaCache() { return this.aiService.formulaCache; }
  cancelAi(view: EditorView) { this.aiService.cancel(view); }
  /**
   * You typed the ";;" trigger: have the AI program started while you write the request (it sends nothing and costs
   * no quota; the request only goes out once Tab or a pause asks for it). The first time this session, check the
   * chosen AI is still there first (no AI program runs at start-up at all).
   */
  aiWarm() {
    if (this.aiChecked) { this.aiService.warmUp(); return; }
    this.aiChecked = true;
    void this.checkAiNow().then(p => { if (!p) this.aiService.warmUp(); });
  }
  private aiChecked = false;
  get aiAcceptedAt() { return this.aiService.acceptedAt; }
  set aiAcceptedAt(n: number) { this.aiService.acceptedAt = n; }

  compute(state: EditorState): Suggestion[] { return this.tasks.sendLine(state, this.suggestions.compute(state, this.sceneOf(state))); }
  shown(s: Suggestion): Shown { return this.suggestions.shown(s); }
  aiFormulaOn(): boolean { return this.aiService.formulaOn(); }
  aiSuggest(view: EditorView, auto = false, gate: AutoAi = "prose") { return this.aiService.suggest(view, auto, gate); }
  aiAsk(view: EditorView, from: number, request: string, auto = false, deep = false, pics?: "once" | "always" | "none") { this.tasks.send(view, from, request, deep, auto, pics); }
  /** ";;request" at the cursor, sent with the AI key. */
  sendTask(view: EditorView, from: number, request: string, deep: boolean) { this.tasks.send(view, from, request, deep); }
  taskGhost(state: EditorState) { return this.tasks.ghost(state); }
  aiOffAt(state: EditorState): boolean { return aiOffFor(this.noteOf(state), this.settings.aiOffPaths) || state.selection.main.head < bodyStart(state.doc); }
  private noteOf(state: EditorState): string { return state.field(editorInfoField, false)?.file?.path ?? ""; }
  modelList(provider: AiProvider): ModelChoice[] { return this.aiService.modelList(provider); }
  refreshModels(provider: AiProvider, exe: string, version: string | null) { return this.aiService.refreshModels(provider, exe, version); }
  /** A suggestion was taken with Tab (counts it; keeps AI formulas you took). */
  noteAccepted(s: Suggestion) { this.aiService.accepted(s, this.learning.memory); }
  styleNote(): string { return this.learning.styleNote(); }
  replaceHabits(d: HabitData) { this.learning.replaceHabits(d); }
  watchEdit(view: EditorView, from: number, to: number, text: string) { this.learning.watchEdit(view, from, to, text); }
  trackEdit(view: EditorView, changes: ChangeDesc | null) { this.learning.trackEdit(view, changes); }
  rebuildIndex() { return this.learning.rebuild(); }
  learnAll() { return this.learning.learnAll(); }
  practiceFolder(): string { return this.practice.folder(); }
  openPractice(moveHere = false) { return this.practice.open(moveHere); }
  restartPractice() { return this.practice.restart(); }
  isPracticeFile(f: TFile | null | undefined): boolean { return this.practice.isPracticeFile(f); }
  /** Check the chosen AI quietly (no request, no quota) and show or clear the ⚠. */
  async checkAiNow(): Promise<AiProblem | null> {
    const before = this.settings.aiReady;
    try {
      this.aiProblem = await checkAi(this.settings, { provider: getProvider(this.settings.aiBackend), modelList: p => this.modelList(p), refreshModels: (p, e, v) => this.refreshModels(p, e, v), apiKey: () => this.apiKey() });
    } catch { this.aiProblem = null; } // a check that fails says nothing
    if (this.settings.aiReady !== before) await this.saveNow();
    this.paintLight();
    return this.aiProblem;
  }

  /** The API key for the web AI service whose address is in the settings ("" = none yet). */
  apiKey(): string { return getApiKey(this.app, this.settings, this.settings.aiBaseUrl); }
  /** Keep a new API key for that address (empty = forget it); saves. */
  async setApiKey(key: string) { setApiKey(this.app, this.settings, this.settings.aiBaseUrl, key); await this.saveNow(); }

  /** A real request found the AI signed out: show the ⚠ until it is fixed. */
  reportSignedOut() {
    const provider = getProvider(this.settings.aiBackend);
    if (!provider) return;
    this.aiProblem = { kind: "signed-out", provider, exe: null };
    this.paintLight();
  }

  /** A real request found the program cannot use its model (most likely too old): the ⚠ offers the update. */
  reportTooOld() {
    const provider = getProvider(this.settings.aiBackend);
    if (!provider || provider.http) return;
    this.aiProblem = { kind: "too-old", provider, exe: null };
    this.paintLight();
  }

  /** The AI setup window (also reachable from the practice levels and the settings). */
  openAiSetup(done?: () => void) { new AiSetupModal(this, done).open(); }

  /** The folder of the note being edited: habits are also remembered per folder ("scene"). */
  sceneOf(state: EditorState): string {
    return state.field(editorInfoField, false)?.file?.parent?.path ?? "";
  }

  /**
   * The key bindings, in their own slot of the registered editor extensions: Obsidian's way to change extensions is
   * to change the registered array in place and call updateOptions(), so new keys apply without a restart.
   */
  private keymapSlot: Extension[] = [];
  /** Use the keys from the settings: rebuild the editor key bindings and the key names shown in hints. */
  applyKeys(refresh = true) {
    setKeyLabels(effectiveKeys(this.settings.keys));
    if (platform.touch) { KEYS.accept = "✓"; KEYS.dismiss = "✕"; } // texts say "按 ✓ 用它", "✕ 取消": tap the buttons in the hint box
    if (!refresh || !this.ghostField) return;
    this.keymapSlot.splice(0, this.keymapSlot.length, makeKeymap(this, this.ghostField));
    this.app.workspace.updateOptions();
  }

  applyLanguage() {
    const l = this.settings.language;
    if (l !== "auto") { setLang(l); return; }
    // Obsidian's interface language; anything not Chinese → English
    const code = (getLanguage() || "en").toLowerCase();
    setLang(code.startsWith("zh") ? "zh" : "en");
  }

  private saveTimer: number | null = null;
  /** Save a moment later (many small changes in a row become one write). */
  saveSoon() {
    if (this.unloaded) return; // turned off: nothing more is written (the last pending save went out in onunload)
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.saveNow(), 2000);
  }
  /** Save now, and drop a save that was waiting: the only place that writes the settings (check-structure checks). */
  saveNow(): Promise<void> {
    if (this.saveTimer !== null) { window.clearTimeout(this.saveTimer); this.saveTimer = null; }
    if (this.unloaded) return Promise.resolve();
    this.tasks.history.settingsChanged(); // AI switched off somewhere, or kept for fewer days: those discussions go
    return this.saveData(forFile(this.settings, !platform.cli));
  }
  private unloaded = false;

  /** A note you opened or are editing: learn it once you leave it alone a moment (notes not open are left alone). */
  private relearn(f: TAbstractFile | null, delay?: number) {
    if (!(f instanceof TFile) || f.extension !== "md" || !this.isOpen(f.path)) return;
    this.learning.relearnSoon(f.path, () => this.app.vault.getAbstractFileByPath(f.path) === f, delay);
  }
  private isOpen(path: string) {
    return this.app.workspace.getLeavesOfType("markdown").some(l => l.view instanceof MarkdownView && l.view.file?.path === path);
  }

  async onload() {
    if (Platform.isMobile) usePlatform(mobile); // phones/tablets: tap to accept, AI only with an API key
    registerBuiltIns();
    this.settings = forDevice(migrateSettings(await this.loadData()), !platform.cli, id => !!getProvider(id));
    this.learning.load(this.settings.habits);
    this.applyLanguage();

    installPreviewRenderer(this);
    setBoxSize({ get: () => this.settings.previewSize, set: sz => { this.settings.previewSize = sz; this.saveSoon(); } });
    const field = makeGhostField(this);
    this.ghostField = field;
    this.keymapSlot.push(makeKeymap(this, field));
    // The discussion boxes, in place and in the side-by-side panel: one host, one state per discussion
    const boxes = panelHost(this.tasks, () => this.settings.aiPet, notesHost(this.app, () => this.settings.aiOffPaths), v => this.noteOf(v.state));
    this.registerEditorExtension([contextCarry, field, slotField, makeWatcher(this, field), makeTaskView(taskViewHost(this.tasks, st => this.noteOf(st), () => this.settings.readyTell === "none"), field), makeTalkBlocks(boxes), makeReadyPanel(boxes), makeReadyBubble(bubbleHost(this.tasks, () => this.settings.readyTell === "panel")),
      makeSelGuard({ on: () => this.settings.enabled && this.aiService.askOn(), trigger: () => this.settings.askTrigger, warm: () => this.aiWarm() }), this.keymapSlot, pairDeleteKeymap(this), makeMathView(this, field), makeSelectionWatcher(this, field), makeLineCheck(this, field), makeLineLeave(this), makePracticeCards(this.practice, field, () => this.settings.enabled)]);
    this.applyKeys(false);
    registerCommands(this);
    this.addSettingTab(new CoachSettingTab(this.app, this));
    addStatusLight(this);
    watchTableDelete(this);
    this.practice.start();
    this.aiService.loadModelLists();

    this.app.workspace.onLayoutReady(async () => {
      // What was learned from your notes before: back from disk, a moment after start-up (no note is read)
      this.registerInterval(window.setTimeout(() => this.learning.start(), 2000));
      this.practice.firstRun();
      void this.tasks.loadHistory();
      // Once Obsidian has settled: build what the first keystroke would otherwise wait for
      this.registerInterval(window.setTimeout(() => this.suggestions.warmUp(), 1500));
    });
    this.registerEvent(this.app.workspace.on("file-open", f => this.relearn(f, 1500)));
    this.registerEvent(this.app.vault.on("modify", f => this.relearn(f)));
    this.registerEvent(this.app.vault.on("delete", f => { this.learning.remove(f.path); this.tasks.deleted(f.path); }));
    this.registerEvent(this.app.vault.on("rename", (f, old) => { this.learning.rename(old, f.path); this.tasks.renamed(old, f.path); }));
  }

  onunload() {
    this.tasks.stop(); // before the AI programs: every request on its way is cancelled, not failed
    this.aiService.unload();
    this.learning.stop();
    this.practice.stop();
    clearPacks(); // add-ons other plugins registered through api.registerPack
    activeDocument.body?.classList.remove("tl-popup-open"); // set while Obsidian's own popup is open
    // Settings changed in the last 2 seconds are still written
    if (this.saveTimer !== null) void this.saveNow();
    this.unloaded = true;
  }
}
