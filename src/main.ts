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
import { forDevice, forFile } from "./settings/device"; import { rememberAi } from "./settings/known-ai";
import { noteTrouble } from "./platform/trouble";
import { closeStaleTips } from "./platform/stale-tips";
import { settingsFromOutside, snapshot } from "./settings/external";
import { CoachSettingTab } from "./settings/tab";
import { Ghost } from "./editor/state"; import { tellSwitched } from "./editor/on-off";
import { attachPreview, setBoxSize } from "./editor/widget";
import { makeKeymap } from "./editor/keys";
import { installPreviewRenderer } from "./ui/preview";
import { registerCommands } from "./commands";
import { addStatusLight } from "./ui/status-light";
import { watchTableDelete } from "./editor/table-delete";
import { Shown, SuggestionService } from "./services/suggestion-service";
import { LearningService } from "./services/learning-service";
import { learnedFiles, vaultNotes } from "./services/learning-vault";
import type { AutoAi } from "./editor/ai-gate";
import { AiService } from "./services/ai-service";
import { PracticeService } from "./services/practice-service";
import { pictureHost } from "./services/image-load"; import { sourceHost, watchNotes } from "./services/source-host";
import { TaskService } from "./services/task-service";
import { TalkStore } from "./services/talk-store";
import { AiProblem, checkAi } from "./ai/health";
import { type KeyPlace, getApiKey, keepKey, moveKeysOnLoad } from "./settings/key-store";
import { registerTalkTabs } from "./services/talk-tab-open"; import { readyLight } from "./services/ready-light";
import { editorParts } from "./editor-setup";
import { getProvider } from "./ai/providers";
import { registerPapers } from "./services/papers-open"; import { registerImageRows } from "./extras/image-rows";
import { flowReading } from "./ui/flow-reading";
import type { PluginContext } from "./plugin-context";

export type { Shown } from "./services/suggestion-service";
export default class TexLantern extends Plugin implements PluginContext {
  settings: CoachSettings = DEFAULTS;
  paintLight: () => void = () => {}; lightUp?: PluginContext["lightUp"];
  /** What is wrong with the chosen AI right now (shown as a small ⚠ next to the status light), or null. */
  aiProblem: AiProblem | null = null;
  /** For other plugins / future add-on packs: app.plugins.plugins["tex-lantern"].api.registerPack({...}) */
  api = { registerPack: (p: Pack) => registerPack(p) };
  ghostField: StateField<Ghost | null> | null = null;
  /** Accept the suggestion now (set by the keymap; used by the tap button on phones). */
  acceptNow: (view: EditorView) => boolean = () => false;
  dismissNow: (view: EditorView) => boolean = () => false;
  taskDo: PluginContext["taskDo"] = () => false;

  readonly learning = new LearningService(vaultNotes(this.app, () => this.settings.learnFromVault), () => this.settings, () => this.saveSoon(),
    learnedFiles(this.app, () => this.ownDir));
  private get ownDir() { return this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`; }
  readonly aiService = new AiService(this);
  /** AI tasks: ";;" and ";;;" requests that work in the background and wait at their place. */
  readonly tasks: TaskService = new TaskService({
    settings: () => this.settings,
    saveSoon: () => this.saveSoon(),
    ask: (prompt, how) => this.aiService.client.ask(prompt, how),
    mayAsk: auto => (auto ? this.aiService.askOn() : this.aiService.manualAllowed()),
    aiOn: () => this.aiService.askOn(), ready: readyLight(this),
    failure: (code, ai) => this.aiService.noteFailure(code, ai), chosenAi: () => this.aiService.client.chosen(),
    styleNote: () => this.styleNote(),
    noteOf: state => this.noteOf(state),
    preview: (state, items) => attachPreview(state, items), took: kind => this.aiService.client.usage.accepted(kind),
    noteExists: path => !!this.app.vault.getAbstractFileByPath(path),
    historyIo: new TalkStore(this.app.vault.adapter, this.ownDir, () => this.settings, () => this.saveNow()), // discussions: plugin folder, or a vault folder you chose
    ...pictureHost(() => this.app, () => this.settings, () => this.saveSoon()), ...sourceHost(() => this.app, () => this.settings),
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
    memory: () => this.learning.memory, lineRequests: () => false,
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
  taskGhost(state: EditorState) { return this.tasks.ghost(state); }
  aiOffAt(state: EditorState): boolean { return aiOffFor(this.noteOf(state), this.settings.aiOffPaths) || state.selection.main.head < bodyStart(state.doc); }
  noteOf(state: EditorState): string { return state.field(editorInfoField, false)?.file?.path ?? ""; }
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
  openPractice(moveHere = false) { return this.practice.open(moveHere); } openTrial() { return this.practice.openTrial(); }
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

  /** The API key for a web AI service, by its address (the one in the settings if none is given; "" = none yet). */
  apiKey(base = this.settings.aiBaseUrl): string { return getApiKey(this.app, this.settings, base); }
  /** Keep a new API key for that address (empty = forget it). Never into data.json (settings/key-store.ts). */
  setApiKey(key: string): Promise<KeyPlace> { return keepKey(this.app, this.settings, key, () => this.saveNow()); }

  /** A real request found the AI signed out, or that the program cannot use its model (most likely too old): the ⚠ until it is fixed. */
  reportSignedOut() { this.report("signed-out"); }
  reportTooOld() { this.report("too-old"); }
  private report(kind: "signed-out" | "too-old") {
    const provider = getProvider(this.settings.aiBackend);
    if (!provider || (kind === "too-old" && provider.http)) return;
    this.aiProblem = { kind, provider, exe: null };
    this.paintLight();
  }

  openAiSetup(done?: () => void) { new AiSetupModal(this, done).open(); }

  /** The folder of the note being edited: habits are also remembered per folder ("scene"). */
  sceneOf(state: EditorState): string {
    return state.field(editorInfoField, false)?.file?.parent?.path ?? "";
  }

  /**
   * The key bindings, in their own slot of the registered editor extensions: Obsidian's way to change extensions is
   * to change the registered array in place and call updateOptions(), so new keys apply without a restart.
   */
  readonly keymapSlot: Extension[] = [];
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

  /** Paused, or on again: here, in the settings file, and in every open editor at once. */
  switchOn(on: boolean) { this.settings.enabled = on; this.showSwitch(); return this.saveNow(); }
  private showSwitch() { this.paintLight(); tellSwitched(this.tasks.places.views, this.settings.enabled); }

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
    rememberAi(this.settings);
    const now = snapshot(this.settings);
    return this.saveData(forFile(this.settings, !platform.cli)).then(() => { this.fileSeen = now; });
  }
  private unloaded = false;
  private fileSeen = ""; // the settings file as last read or written here: what differs from it was changed here
  /** The settings file changed outside this window (another device, a sync service): settings/external.ts */
  async onExternalSettingsChange() {
    if (this.unloaded) return;
    const raw: unknown = await this.loadData().catch((e: unknown) => { noteTrouble("settings file", e); return null; });
    if (this.unloaded) return;
    const r = settingsFromOutside(this.settings, this.fileSeen, raw, !platform.cli, id => !!getProvider(id));
    if (!r) return; // no settings in it (half written, damaged): what is in use stays, nothing is written over it
    this.fileSeen = r.seen;
    Object.assign(this.settings, r.next);
    this.learning.load(this.settings.habits); this.applyLanguage(); this.applyKeys(); this.showSwitch(); this.tasks.history.settingsChanged();
    if (r.writeBack) this.saveSoon();
  }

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
    this.fileSeen = snapshot(this.settings);
    this.learning.load(this.settings.habits);
    this.applyLanguage();
    moveKeysOnLoad(this.app, this.settings, () => this.saveNow());

    installPreviewRenderer(this);
    setBoxSize({ get: () => this.settings.previewSize, set: v => { this.settings.previewSize = v; this.saveSoon(); } });
    const { field, boxes, extensions } = editorParts(this);
    this.ghostField = field;
    this.registerEditorExtension(extensions);
    this.applyKeys(false);
    registerCommands(this); registerImageRows(this); flowReading(this); registerTalkTabs(this, boxes); registerPapers(this);
    this.addSettingTab(new CoachSettingTab(this.app, this));
    addStatusLight(this);
    watchTableDelete(this); closeStaleTips(this);
    this.practice.start();
    this.aiService.loadModelLists();

    this.app.workspace.onLayoutReady(async () => {
      // What was learned from your notes before: back from disk, a moment after start-up (no note is read)
      this.registerInterval(window.setTimeout(() => this.learning.start(), 2000));
      this.practice.firstRun();
      void this.tasks.loadHistory();
      // Once Obsidian has settled: what the first keystroke needs
      this.registerInterval(window.setTimeout(() => (window.requestIdleCallback ?? ((f: () => void) => f()))(() => this.suggestions.warmUp(), { timeout: 400 }), 150));
    });
    this.registerEvent(this.app.workspace.on("file-open", f => this.relearn(f, 1500)));
    this.registerEvent(this.app.vault.on("modify", f => this.relearn(f))); watchNotes(this, this.tasks.sources);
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
