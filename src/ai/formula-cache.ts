// AI guesses for "the whole formula after $", cached by the text before the $.
// Quota: one short request (~1k tokens) per new context, never repeated for the same text,
// at most one in flight; a pre-warm that has not been sent yet is dropped as soon as the user types on.
import { formulaPrompt, parseFormula, rewritePrompt } from "./client";

type Guess = { tex: string; name: string } | null;
const MAX = 40;

export class FormulaCache {
  private done = new Map<string, Guess>();
  private flying: string | null = null;
  constructor(private ask: (prompt: string, key: string) => Promise<string>, private note: () => string = () => "") {}

  /** undefined = not asked yet; null = AI had no idea. */
  get(key: string): Guess | undefined { return this.done.get(key); }

  /** Ask once for this context. Resolves to the guess (or null); repeated calls for a known key cost nothing. */
  async fetch(key: string): Promise<Guess> {
    if (!key || key.length < 4) return null;
    if (this.done.has(key)) return this.done.get(key)!;
    if (this.flying) return null; // one at a time
    this.flying = key;
    try {
      // "rewrite:…" keys: messy plain-text math to write as a formula; other keys: the text before a new $
      const prompt = key.startsWith("rewrite:") ? rewritePrompt(key.slice(8), this.note()) : formulaPrompt(key, this.note());
      const g = parseFormula(await this.ask(prompt, key));
      this.remember(key, g);
      return g;
    } catch {
      return null; // not cached: a later try may work (e.g. after signing in)
    } finally {
      this.flying = null;
    }
  }

  private remember(key: string, g: Guess) {
    if (this.done.size >= MAX) this.done.delete(this.done.keys().next().value as string);
    this.done.set(key, g);
  }

  clear() { this.done.clear(); }
}
