// What the editor parts, windows, settings page and commands may use of the plugin. main.ts implements it;
// nothing outside the app shell imports main.ts, not even for types (scripts/check-structure.mjs checks).
import type { Plugin, TFile } from "obsidian";
import type { EditorState, ChangeDesc, StateField } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Suggestion } from "./core";
import type { CoachSettings } from "./settings/settings";
import type { HabitData } from "./learning/habits";
import type { AiProvider, ModelChoice } from "./ai/provider";
import type { Ghost } from "./editor/state";
import type { Shown, SuggestionService } from "./services/suggestion-service";
import type { LearningService } from "./services/learning-service";
import type { AiService } from "./services/ai-service";
import type { AiProblem } from "./services/ai-health";

export interface PluginContext extends Pick<Plugin, "app" | "addCommand" | "addStatusBarItem" | "register" | "registerDomEvent" | "saveData"> {
  settings: CoachSettings;
  paintLight: () => void;
  aiProblem: AiProblem | null;
  ghostField: StateField<Ghost | null> | null;
  acceptNow: (view: EditorView) => boolean;
  readonly learning: LearningService;
  readonly aiService: AiService;
  readonly suggestions: SuggestionService;
  readonly learner: LearningService["learner"];
  readonly habits: LearningService["habits"];
  readonly ai: AiService["client"];
  readonly formulaCache: AiService["formulaCache"];
  aiSeq: number;
  aiAcceptedAt: number;

  compute(state: EditorState): Suggestion[];
  shown(s: Suggestion): Shown;
  aiSuggest(view: EditorView, auto?: boolean): ReturnType<AiService["suggest"]>;
  aiAsk(view: EditorView, from: number, request: string): Promise<void>;
  modelList(provider: AiProvider): ModelChoice[];
  refreshModels(provider: AiProvider, exe: string, version: string | null): ReturnType<AiService["refreshModels"]>;
  noteAccepted(s: Suggestion): void;
  replaceHabits(d: HabitData): void;
  watchEdit(view: EditorView, from: number, to: number, text: string): void;
  trackEdit(view: EditorView, changes: ChangeDesc | null): void;
  rebuildIndex(): ReturnType<LearningService["rebuild"]>;
  openPractice(moveHere?: boolean): Promise<void>;
  restartPractice(): Promise<void>;
  isPracticeFile(f: TFile | null | undefined): boolean;
  checkAiNow(): Promise<AiProblem | null>;
  openAiSetup(done?: () => void): void;
  sceneOf(state: EditorState): string;
  applyKeys(refresh?: boolean): void;
  applyLanguage(): void;
  saveSoon(): void;
}
