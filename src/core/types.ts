import type { Mark, Source, SourcesHost } from "./source";
import type { ThingChange } from "./thing-change";
// What a rule returns. "§" in insert = where the cursor lands.

export interface Suggestion {
  id: string;        // rule id, used to fade the hint once learned
  from: number;      // start of the replaced range (== cursor for plain insert)
  pos: number;       // cursor position the suggestion belongs to
  insert: string;    // text to insert; "§" = cursor after accepting; "" = hint only
  replace: boolean;  // true: text from..pos gets replaced (shown as "→ ...")
  to?: number;       // also replace the text after the cursor up to here (e.g. wrapping "sqrt3" that follows a new $)
  hint: string;
  math: boolean;     // suggestion is inside a formula
  label?: string;    // name shown in the candidate list
  preview?: Preview; // what it will look like once accepted
  /** An AI answer worth keeping once taken (kind, what was asked, the formula), or a kept one being reused. */
  learnAs?: { kind: "formula" | "rewrite" | "ask"; intent: string; tex: string; name: string; /** The text it was sent with (learning/ai-memory.ts basisOf). */ on?: string };
  /** An AI answer: asked with the AI key ("manual"), by TeX Lantern itself on a pause ("auto"), or an AI task (";;" quick, ";;;" deep), for acceptance per kind. */
  aiKind?: "auto" | "manual" | "quick" | "deep";
  /** The AI task this gray text belongs to (its state while it works, its answer once ready). */
  task?: number;
  /** A kept answer brought back (its place was lost): which one. */
  kept?: number;
  /** An answer of an AI task: which version shows ([this one, how many]), and what it rests on (compared by the plugin). */
  taskUi?: { versions?: [number, number]; rests?: { answer: string; sources?: readonly Source[]; marks?: readonly Mark[]; read?: readonly { path: string; name: string; heading: string }[] }; from?: SourcesHost; /** Said in orange beside it (something is wrong). */ warns?: string[]; /** Said in gray beside it. */ says?: string[]; /** The sentences its sources rest on. */ quotes?: { at: string; text: string; /** Where a press on it goes. */ link?: string }[] };
  /** Text taken away first, outside undo, when this is accepted: the request typed for selected text (undo then gives back the text alone). */
  drop?: { from: number; to: number };
  /** Its hint is the only answer there is (the ";;" input box): never faded, never muted, shown even with hints off. */
  keepHint?: boolean;
  /** AI rewrote selected text: what it changes there, shown right in it (editor/review.ts). */
  changes?: { old: string; hunks: { from: number; to: number; old: string; insert: string; odd?: { gone: string[]; came: string[]; moved: boolean } }[]; whole: boolean; slip: boolean };
  /** AI changed a table or a drawing: drawn over the one in the note (editor/change-review.ts). */
  thing?: ThingChange;
  /** How sure this is what you want, 0–100 (core/confidence.ts); left out = by its kind. */
  sure?: number;
  /**
   * How well it fits what you typed, where one rule offers several words for it: 2 × the characters it covers, +1
   * when the word is exactly what you typed (not a longer word that starts with it). Learning never moves a
   * candidate past one that fits better (core/confidence.ts byFit).
   */
  fit?: number;
  /** A request about to be sent: what goes along with it, said in one line under the hint (services/send-line.ts). */
  sends?: string;
  /** A ";;;" request with pictures near it: what Tab does with them (send this time, send from now on, not this time). */
  pics?: "once" | "always" | "none";
  /** Which candidate this is, when one rule offers several ("formula-guess:三相功率"): what your habits learn by. */
  cand?: string;
}

/** The name habits learn a suggestion by: the candidate itself when the rule says, else the rule. */
export const habitId = (s: Suggestion) => s.cand ?? s.id;

export interface Preview { tex?: string; display?: boolean; md?: string }


export const ins = (id: string, pos: number, insert: string, hint: string, label?: string): Suggestion =>
  ({ id, from: pos, pos, insert, replace: false, hint, math: false, label });

export const MAX_ITEMS = 6;
