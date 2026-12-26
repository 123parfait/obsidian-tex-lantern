// "Say what you want": a short line naming a structure ("表格", "todo", "待办") → that structure.
// Called by the app when no other rule has something to say (see compute() in main.ts).
import { type Feature, allIntents } from "../../core";
import { INTENTS } from "./words";
export { intentRules, intentOf } from "./rules";
import { intentEn } from "./en-hints";
export { selectionSuggestions } from "./selection";
export { hasTopic } from "./parse";

export const intents: Feature = {
  id: "intents", order: 40,
  name: "Say what you want",
  zones: [],               // no rules in the main pipeline
  intents: INTENTS,
  en: s => {
    if (!/^(intent|format|sel):/.test(s.id)) return null;
    const known = intentEn(s);
    if (known) return known;
    const it = allIntents().find(i => "intent:" + i.id === s.id);
    return it ? it.en + (s.hint.endsWith("？") ? "?" : "") : null;
  },
};
