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
  learnAs?: { kind: "formula" | "rewrite" | "ask"; intent: string; tex: string; name: string };
  /** An AI answer: asked with the AI key ("manual") or by TeX Lantern itself on a pause ("auto"), for acceptance per kind. */
  aiKind?: "auto" | "manual";
  /** Its hint is the only answer there is (the ";;" input box): never faded, never muted, shown even with hints off. */
  keepHint?: boolean;
  /** How sure this is what you want, 0–100 (core/confidence.ts); left out = by its kind. */
  sure?: number;
  /** Which candidate this is, when one rule offers several ("formula-guess:三相功率"): what your habits learn by. */
  cand?: string;
}

/** The name habits learn a suggestion by: the candidate itself when the rule says, else the rule. */
export const habitId = (s: Suggestion) => s.cand ?? s.id;

export interface Preview { tex?: string; display?: boolean; md?: string }


export const ins = (id: string, pos: number, insert: string, hint: string, label?: string): Suggestion =>
  ({ id, from: pos, pos, insert, replace: false, hint, math: false, label });

export const MAX_ITEMS = 6;
