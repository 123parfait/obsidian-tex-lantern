// The built-in features, in the order they are asked. Adding one = a folder in src/features + a line here.
// Features never import each other; they only use src/core and src/i18n (checked by scripts/check-structure.mjs).
import { registerFeature } from "../core";
import { fix } from "./fix";
import { formulaGuess } from "./formula-guess";
import { intents } from "./intents";
import { markdown } from "./markdown";
import { math } from "./math";
import { practice } from "./practice";

export const BUILT_IN = [fix, markdown, math, intents, formulaGuess, practice];

let done = false;
/** Register every built-in feature once (main.ts and the tests call this). */
export function registerBuiltIns() {
  if (done) return;
  done = true;
  for (const f of BUILT_IN) registerFeature(f);
}
