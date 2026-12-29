// What the editor parts, windows, settings page and commands may use of the plugin. main.ts implements it;
// nothing outside the app shell imports main.ts, not even for types (scripts/check-structure.mjs checks).
// Split by job (settings, gray text, AI, learning, practice, app shell): each part asks only for the jobs it uses,
// so a change to one job shows which parts it can reach. PluginContext is all of them (settings page, commands).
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
import type { TaskService } from "./services/task-service";
import type { AiProblem } from "./ai/health";
import type { AutoAi } from "./editor/ai-gate";

/** The settings and the one way to write them. */
export interface SettingsCtx {
  settings: CoachSettings;
  /** Save a moment later (many small changes become one write). */
  saveSoon(): void;
  /** Save now (and drop a save that was waiting): the one way to write the settings. */
  saveNow(): Promise<void>;
}

/** Gray text: work it out, show it, take it. */
export interface GhostCtx extends SettingsCtx {
  ghostField: StateField<Ghost | null> | null;
  acceptNow: (view: EditorView) => boolean;
  /** What Esc does now (set by the keymap; used by the ✕ button on phones). */
  dismissNow: (view: EditorView) => boolean;
  /** What the keys of an AI task's answer do (the version before / after); buttons on phones. */
  taskDo: (view: EditorView, what: "prev" | "next" | "talk") => boolean;
  /** The gray text of the AI task whose request the cursor is on, or null (services/task-service.ts). */
  taskGhost?(state: EditorState): Ghost | null;
  readonly suggestions: SuggestionService;
  compute(state: EditorState): Suggestion[];
  shown(s: Suggestion): Shown;
  noteAccepted(s: Suggestion): void;
  sceneOf(state: EditorState): string;
}

/** AI: requests at the cursor, the chosen AI's health, its models and key. */
export interface AiCtx extends SettingsCtx {
  aiProblem: AiProblem | null;
  readonly aiService: AiService;
  readonly ai: AiService["client"];
  readonly formulaCache: AiService["formulaCache"];
  /** Drop the AI answer still on its way in this editor (Esc); other editors keep theirs. */
  cancelAi(view: EditorView): void;
  /** AI is off for the note this editor shows (settings › AI context). */
  aiOffAt?(state: EditorState): boolean;
  /** Start the AI program ahead of a request (no quota; only when AI is on and works; at most every 30 s). */
  aiWarm(): void;
  aiAcceptedAt: number;
  aiSuggest(view: EditorView, auto?: boolean, gate?: AutoAi): ReturnType<AiService["suggest"]>;
  /** ";;request" (deep = ";;;request") becomes an AI task at its place; auto = sent by itself after a pause. */
  /** pics = what to do with pictures near a ";;;" request, as chosen on the line under it. */
  aiAsk(view: EditorView, from: number, request: string, auto?: boolean, deep?: boolean, pics?: "once" | "always" | "none"): void;
  /** The AI tasks (";;" / ";;;" requests working in the background). */
  readonly tasks: TaskService;
  modelList(provider: AiProvider): ModelChoice[];
  refreshModels(provider: AiProvider, exe: string, version: string | null): ReturnType<AiService["refreshModels"]>;
  checkAiNow(): Promise<AiProblem | null>;
  /** The API key for a web AI service (no address = the one in the settings; "" = none). */
  apiKey(base?: string): string;
  /** Keep a new API key for that service (empty = forget it) and save. */
  setApiKey(key: string): Promise<import("./settings/api-key").KeyPlace>;
  openAiSetup(done?: () => void): void;
}

/** What is learned from your notes and habits. */
export interface LearningCtx extends SettingsCtx {
  readonly learning: LearningService;
  readonly learner: LearningService["learner"];
  readonly habits: LearningService["habits"];
  replaceHabits(d: HabitData): void;
  watchEdit(view: EditorView, from: number, to: number, text: string): void;
  trackEdit(view: EditorView, changes: ChangeDesc | null): void;
  rebuildIndex(): ReturnType<LearningService["rebuild"]>;
  /** "Learn from the whole vault once": every note, unchanged ones skipped; how many were read. */
  learnAll(): Promise<number>;
}

/** The practice note. */
export interface PracticeCtx {
  openPractice(moveHere?: boolean): Promise<void>;
  /** The one-minute try note (first run, or the command). */
  openTrial(): Promise<void>;
  restartPractice(): Promise<void>;
  isPracticeFile(f: TFile | null | undefined): boolean;
}

/** The app shell: Obsidian's plugin calls, the status light, keys and language. */
export interface ShellCtx extends Pick<Plugin, "app" | "manifest" | "addCommand" | "addStatusBarItem" | "register" | "registerDomEvent" | "registerEvent"> {
  paintLight: () => void;
  /** The light at the bottom right turns green for a few seconds (set by ui/status-light.ts). */
  lightUp?: (words: string, go: () => void, /** Said beside the light, and it stays lit until you click it, or until what this gives back is called. */ stay?: string, /** It is at work, not ready. */ busy?: boolean) => () => void;
  /** Pause TeX Lantern, or go on: the one way to switch it (the editors, the light and the settings file follow). */
  switchOn(on: boolean): Promise<void>;
  applyKeys(refresh?: boolean): void;
  applyLanguage(): void;
  /** Opens 「整理资料…」 (null = not here: no AI in use, or no computer; services/papers-open.ts). */
  openSources?: ((back?: () => void) => void) | null;
}

/** Everything (the settings page and the commands use all of it). */
export interface PluginContext extends ShellCtx, GhostCtx, AiCtx, LearningCtx, PracticeCtx {}

/** Obsidian's app, for windows. */
export type AppCtx = Pick<Plugin, "app">;
