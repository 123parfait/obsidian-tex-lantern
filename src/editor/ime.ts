// Keys while an input method (pinyin, kana, …) is at work. In a text field its keys are never ours: Enter there
// chooses a word, Esc gives the word up. Outside a text field (the answers of a discussion) nothing is composed,
// but with the input method switched on a key can still arrive as "Process": then it is told by the key hit.
const BY_CODE: Record<string, [string, string]> = { Space: [" ", " "], Slash: ["/", "?"] };

/** In a text field: this key belongs to the input method. */
export function imeKey(e: KeyboardEvent): boolean {
  return e.isComposing || e.key === "Process";
}

/** The key that shows and hides the table of keys (F1 is Obsidian's help). */
export const isHelp = (typed: string) => typed === "?" || typed === "？";

/** Outside a text field: what was typed, in lower case; a key told as "Process" is read from the key hit. */
export function typedKey(e: KeyboardEvent): string {
  if (e.key === "Process") {
    if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3).toLowerCase();
    const by = BY_CODE[e.code];
    if (by) return by[e.shiftKey ? 1 : 0];
  }
  return e.key.length === 1 ? e.key.toLowerCase() : e.key;
}
