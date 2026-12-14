// "Say what you want": a short line naming a structure ("表格", "todo", "待办") → that structure.
// Called by the app when no other rule has something to say (see compute() in main.ts).
import { type Feature, allIntents } from "../../core";
import { INTENTS } from "./words";
export { intentRules, intentOf } from "./rules";

export const intents: Feature = {
  id: "intents",
  name: "Say what you want",
  zones: [],               // no rules in the main pipeline
  intents: INTENTS,
  en: s => {
    if (!s.id.startsWith("intent:")) return null;
    const it = allIntents().find(i => "intent:" + i.id === s.id);
    return it ? it.en + (s.hint.endsWith("？") ? "?" : "") : null;
  },
};
