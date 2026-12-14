// One shape for every AI backend. To add one (Gemini CLI, Ollama, an API…): write a file in providers/
// that implements AiProvider and add it to providers/index.ts. Nothing else needs to change.
import type { TokenUsage } from "./usage";

export interface ToolState {
  path: string | null;       // where the program was found (null = not installed)
  version: string | null;
  signedIn: boolean | null;  // null = unknown
  onPath: boolean;
}

export interface ModelChoice {
  id: string;                // passed to the CLI ("" = its own default)
  label: { zh: string; en: string };
}

export interface AskOptions {
  command: string;           // program path from settings ("" = find it)
  model: string;
  prompt: string;
  timeoutMs: number;
  /** Called with the tokens the program reported for each request it sent (null = none reported). */
  onUsage?: (u: TokenUsage | null) => void;
  /** Called when the provider sends the request again after a failed first try (e.g. a plain start instead of the fast one). */
  onRetry?: () => void;
}

export interface AiProvider {
  id: string;                                   // saved in settings, e.g. "claude"
  name: string;                                 // shown in the dropdown
  defaultModel: string;                         // "" = the backend's own default
  modelHint: { zh: string; en: string };        // help text under the model box
  installCommand: string;                       // shown when not installed
  /**
   * Models for the dropdown, best first. Asked again after Check and whenever the program's version changes.
   * exe = the program found by inspect (null = not checked yet: return the built-in list).
   */
  models(exe: string | null): Promise<ModelChoice[]>;
  /** Where it is and which version, without sending a request (used to notice updates). */
  version(configured: string): Promise<{ path: string | null; version: string | null }>;
  /** Signed in? Asked without sending any request (no quota). null = this version cannot tell. */
  signedIn(exe: string): Promise<boolean | null>;
  /** true when models() reads the list from the program itself (so a model missing from it is really gone). */
  modelsFromProgram: boolean;
  /** Is it installed, which version, signed in? */
  inspect(configured: string): Promise<ToolState>;
  /** The command a visible terminal runs for install / sign in / update. */
  command(action: "install" | "login" | "update", exe: string | null): string;
  /** One request → the reply text. Throw Error("NOT_SIGNED_IN") when sign-in is the problem, Error("busy") if busy. */
  ask(o: AskOptions): Promise<string>;
  /** Close anything kept open (warm processes). */
  stop(): void;
}
