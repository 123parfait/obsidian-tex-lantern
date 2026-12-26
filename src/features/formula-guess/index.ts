// Guess the whole formula right after $: a named formula from the library, one from your notes, or AI.
// The app supplies the notes and AI sources (see guessWhole() in main.ts); hints are already in both languages.
import type { Feature } from "../../core";
export { formulaGuesses, guessContext, LEADS_TO_FORMULA, messySpan, rewriteSuggestion } from "./guess";
export type { FormulaSources, MessySpan } from "./guess";
export { FORMULAS, formulaByName, formulasNamedIn } from "./library";

export const formulaGuess: Feature = { id: "formula-guess", order: 50, name: "Guess the whole formula", zones: [] };
