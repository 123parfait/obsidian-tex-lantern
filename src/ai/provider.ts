// One shape for every AI backend. To add one (Gemini CLI, Ollama, an API…): write a file in providers/
// that implements AiProvider and add it to providers/index.ts. Nothing else needs to change.
import type { TokenUsage } from "./usage";
import type { Quota, QuotaAsk } from "./quota/quota";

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

/** How hard the AI should think: "low" for quick writing (";;"), "high" for deep requests (";;;"). */
export type Effort = "low" | "medium" | "high";
/** What a model name may hold (letters, digits and . _ : / @ + -): a typed name with anything else is not kept. */
export const MODEL_NAME = /^(?:[A-Za-z0-9._:/@+][A-Za-z0-9._:/@+-]*)?$/;

/** A picture sent with a request (";;;" only): base64 data, and where it is on disk for programs that read files. */
export interface AskImage { name: string; mime: "image/png" | "image/jpeg" | "image/webp"; data: string; path?: string }

/** The program or service cannot take pictures (said by it, not guessed): the request may go again without them. */
export const NO_IMAGES = "NO_IMAGES";

export interface AskOptions {
  command: string;           // program path from settings ("" = find it); for a web API (http) its address
  /** The user's API key (web APIs only). */
  apiKey?: string;
  model: string;
  prompt: string;
  /** Pictures that go with the prompt (each provider sends them its own way). */
  images?: AskImage[];
  timeoutMs: number;
  /** When the whole request must be over (epoch ms): waiting for another request and any second try included. */
  deadline?: number;
  /** The Check button: also find out which model the program really uses (onModel), where it can tell. */
  check?: boolean;
  onModel?: (model: string) => void;
  /** Called with the tokens the program reported for each request it sent (null = none reported). */
  onUsage?: (u: TokenUsage | null) => void;
  /** Called when the provider sends the request again after a failed first try (e.g. a plain start instead of the fast one). */
  onRetry?: () => void;
  /** The answer so far, while it is being written (providers that can stream). */
  onPartial?: (text: string) => void;
  /** Wait for a request already on its way instead of refusing with "busy" (requests the user asked for). */
  queue?: boolean;
  /** How it went: warm = an already running process answered (no start-up wait). */
  onPath?: (warm: boolean) => void;
  /** How hard to think (default low). */
  effort?: Effort;
  /** An AI task: may run next to another request instead of waiting for it. */
  parallel?: boolean;
  /** How many processes a program may have open for parallel requests (default 2). */
  lanes?: number;
  /** The longest answer to ask for, in tokens (web APIs). */
  maxTokens?: number;
  /** Called when the answer stopped at that limit: it is not whole. */
  onCut?: () => void;
  /** Gets a function that stops this request at once (you cancelled the task): it then ends with Error("cancelled"). */
  onStop?: (stop: () => void) => void;
}

export interface AiProvider {
  id: string;                                   // saved in settings, e.g. "claude"
  name: string;                                 // shown in the dropdown
  defaultModel: string;                         // "" = the backend's own default
  modelHint: { zh: string; en: string };        // help text under the model box
  installCommand: string;                       // shown when not installed
  /** A web API with the user's own key (nothing to install or sign in to; the address and key are in the settings). */
  http?: boolean;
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
  /** The same for the model chosen, where the model names the program (ACP: which command-line AI). */
  inspectFor?(configured: string, model: string): Promise<ToolState>;
  /** Not offered in the first-run setup (chosen in the settings by those who want it). */
  advanced?: boolean;
  /** The command a visible terminal runs for install / sign in / update. */
  command(action: "install" | "login" | "update", exe: string | null): string;
  /**
   * One request → the reply text. Throw Error("NOT_SIGNED_IN") when sign-in is the problem, Error("MODEL_UNAVAILABLE")
   * when the account cannot use the model, Error("timeout") when time ran out, Error("busy") if busy.
   */
  ask(o: AskOptions): Promise<string>;
  /**
   * How much of the plan or the balance is left, asked without spending any of it (the 「额度」 card). null = this AI has
   * no way to ask that is open to everyone. Throws when it did not work this time. Asked anew every time: a program
   * or a service that could not say yesterday may be able to after an update.
   */
  quota?(o: QuotaAsk): Promise<Quota | null>;
  /** Its short name, and its own page about usage (null = none we could check). which = the second part of ai/which.ts aiKey. */
  about?(which: string): { title: string; page: string | null };
  /** Close anything kept open (warm processes). */
  stop(): void;
  /** Start a process ahead of the first request, if this backend keeps one open (sends nothing, no quota). */
  warmUp?(command: string, model: string): void;
  /** Stop a kept-open process that has been idle for a long time. True while one is still open. */
  sweep?(): boolean;
}
