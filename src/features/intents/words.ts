// The structures you can ask for by name, as the shared Intent list (add-ons read it through allIntents()).
// Words live in data/words-zh.ts and data/words-en.ts; templates and hints in defs.ts.
import type { Intent } from "../../core";
import { DEFS } from "./defs";
import { WORDS_ZH } from "./data/words-zh";
import { WORDS_EN } from "./data/words-en";

export const INTENTS: Intent[] = DEFS.map(d => {
  const b = d.build({});
  return { id: d.id, tpl: b.tpl, zh: b.zh, en: b.en, words: [...(WORDS_ZH[d.id] ?? []), ...(WORDS_EN[d.id] ?? [])] };
});
