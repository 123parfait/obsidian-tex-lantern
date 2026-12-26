// The built-in features. Adding one = a folder in src/features whose index.ts exports a Feature named like the folder
// (formula-guess → formulaGuess); list.ts is made from the folders (scripts/generate.mjs), and `order` says when it is asked.
// Features never import each other; they only use src/core and src/i18n (checked by scripts/check-structure.mjs).
import { type Feature, registerFeature } from "../core";
import { FOUND } from "./list";

const all: Feature[] = FOUND;
export const BUILT_IN = [...all].sort((a, b) => (a.order ?? 50) - (b.order ?? 50));

let done = false;
/** Register every built-in feature once (main.ts and the tests call this). */
export function registerBuiltIns() {
  if (done) return;
  done = true;
  for (const f of BUILT_IN) registerFeature(f);
}
