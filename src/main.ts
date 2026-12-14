// TeX Lantern: gray suggestions that teach Markdown and formulas while you type.
// This file only wires the parts together. The work lives in src/services/ (see ARCHITECTURE.md):
// suggestions (text → gray text), AI, practice note, learning from your notes.
import { Platform, Plugin, editorInfoField, TAbstractFile, TFile, getLanguage } from "obsidian";
import type { ChangeDesc, EditorState, Extension, StateField } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Pack, Suggestion, registerPack } from "./core";
import { registerBuiltIns } from "./features";
import { LEVEL_VIEW, LevelView } from "./features/practice/view";
import type { HabitData } from "./learning/habits";
import { KEYS, setKeyLabels, setLang } from "./i18n";
import { mobile, platform, usePlatform } from "./platform";
import { effectiveKeys } from "./settings/keys";
import type { AiProvider, ModelChoice } from "./ai/provider";
import { AiSetupModal } from "./ui/ai-setup";
import { CoachSettings, DEFAULTS, migrateSettings } from "./settings/settings";
import { CoachSettingTab } from "./settings/tab";
import { Ghost, slotField } from "./editor/state";
import { attachPreview } from "./editor/widget";
import { makeGhostField } from "./editor/ghost-field";
import { makeKeymap } from "./editor/keys";
import { makeWatcher } from "./editor/watcher";
import { makeMathView, pairDeleteKeymap } from "./editor/math-assist";
import { installPreviewRenderer } from "./ui/preview";
import { registerCommands } from "./commands";
import { addStatusLight } from "./ui/status-light";
import { Shown, SuggestionService } from "./services/suggestion-service";
import { LearningService } from "./services/learning-service";
import { AiService } from "./services/ai-service";
import { PracticeService } from "./services/practice-service";

export type { Shown } from "./services/suggestion-service";

export default class TexLantern extends Plugin {
  settings: CoachSettings = DEFAULTS;
  paintLight: () => void = () => {};
  /** For other plugins / future add-on packs: app.plugins.plugins["tex-lantern"].api.registerPack({...}) */
  api = { registerPack: (p: Pack) => registerPack(p) };
  ghostField: StateField<Ghost | null> | null = null;
  /** Accept the suggestion now (set by the keymap; used by the tap button on phones). */
  acceptNow: (view: EditorView) => boolean = () => false;

  readonly learning = new LearningService({
    list: () => this.app.vault.getMarkdownFiles().map(f => f.path),
    read: async path => { const f = this.app.vault.getAbstractFileByPath(path); return f instanceof TFile ? this.app.vault.cachedRead(f) : ""; },
    enabled: () => this.settings.learnFromVault,
  }, () => this.settings, () => this.saveSoon());
  readonly aiService = new AiService(this);
  readonly practice = new PracticeService(this);
  readonly suggestions = new SuggestionService({
    settings: () => this.settings,
    learner: () => this.learning.learner,
    habits: () => this.learning.habits,
    aiFormulaOn: () => this.aiService.formulaOn(),
    aiGuess: k => this.aiService.formulaCache.get(k),
    preview: attachPreview,
    seen: () => this.saveSoon(),
  });

  // Short names the editor, settings and windows use
  get index() { return this.learning.index; }
  get learner() { return this.learning.learner; }
  get habits() { return this.learning.habits; }
  get ai() { return this.aiService.client; }
  get formulaCache() { return this.aiService.formulaCache; }
  get aiSeq() { return this.aiService.seq; }
  set aiSeq(n: number) { this.aiService.seq = n; }
  get aiAcceptedAt() { return this.aiService.acceptedAt; }
  set aiAcceptedAt(n: number) { this.aiService.acceptedAt = n; }

  compute(state: EditorState): Suggestion[] { return this.suggestions.compute(state, this.sceneOf(state)); }
  shown(s: Suggestion): Shown { return this.suggestions.shown(s); }
  aiFormulaOn(): boolean { return this.aiService.formulaOn(); }
  aiSuggest(view: EditorView, auto = false) { return this.aiService.suggest(view, auto); }
  modelList(provider: AiProvider): ModelChoice[] { return this.aiService.modelList(provider); }
  refreshModels(provider: AiProvider, exe: string, version: string | null) { return this.aiService.refreshModels(provider, exe, version); }
  styleNote(): string { return this.learning.styleNote(); }
  replaceHabits(d: HabitData) { this.learning.replaceHabits(d); }
  watchEdit(view: EditorView, from: number, to: number, text: string) { this.learning.watchEdit(view, from, to, text); }
  trackEdit(view: EditorView, changes: ChangeDesc | null) { this.learning.trackEdit(view, changes); }
  rebuildIndex() { return this.learning.rebuild(); }
  practiceFolder(): string { return this.practice.folder(); }
  openPractice(moveHere = false) { return this.practice.open(moveHere); }
  openLevels() { return this.practice.openLevels(); }
  isPracticeFile(f: TFile | null | undefined): boolean { return this.practice.isPracticeFile(f); }
  /** The AI setup window (also reachable from the practice levels and the settings). */
  openAiSetup(done?: () => void) { new AiSetupModal(this, done).open(); }

  /** The folder of the note being edited: habits are also remembered per folder ("scene"). */
  sceneOf(state: EditorState): string {
    return state.field(editorInfoField, false)?.file?.parent?.path ?? "";
  }

  private editorExtensions: Extension[] = [];
  /** Use the keys from the settings: rebuild the editor key bindings and the key names shown in hints. */
  applyKeys(refresh = true) {
    setKeyLabels(effectiveKeys(this.settings.keys));
    if (platform.touch) KEYS.accept = "✓"; // texts say "按 ✓ 用它": tap the ✓ in the hint box
    if (!refresh || !this.ghostField) return;
    this.editorExtensions[3] = makeKeymap(this, this.ghostField);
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
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => { this.saveTimer = null; void this.saveData(this.settings); }, 2000);
  }

  private relearn(f: TAbstractFile) {
    if (f instanceof TFile && f.extension === "md") this.learning.relearnSoon(f.path, () => this.app.vault.getAbstractFileByPath(f.path) === f);
  }

  async onload() {
    if (Platform.isMobile) usePlatform(mobile); // phones/tablets: no AI, tap to accept
    registerBuiltIns();
    this.settings = migrateSettings(await this.loadData());
    this.learning.load(this.settings.habits);
    this.applyLanguage();

    installPreviewRenderer(this);
    const field = makeGhostField(this);
    this.ghostField = field;
    this.editorExtensions = [field, slotField, makeWatcher(this, field), makeKeymap(this, field), pairDeleteKeymap(this), makeMathView(this, field)];
    this.registerEditorExtension(this.editorExtensions);
    this.applyKeys(false);
    this.registerView(LEVEL_VIEW, leaf => new LevelView(leaf, this));
    registerCommands(this);
    this.addSettingTab(new CoachSettingTab(this.app, this));
    addStatusLight(this);
    this.aiService.loadModelLists();

    this.app.workspace.onLayoutReady(async () => {
      void this.rebuildIndex();
      await this.practice.firstRun();
    });
    this.registerEvent(this.app.vault.on("modify", f => this.relearn(f)));
    this.registerEvent(this.app.vault.on("create", f => this.relearn(f)));
    this.registerEvent(this.app.vault.on("delete", f => this.learning.remove(f.path)));
    this.registerEvent(this.app.vault.on("rename", (f, old) => this.learning.rename(old, f.path)));
  }

  onunload() {
    this.aiService.stop();
    this.learning.stop();
  }
}
