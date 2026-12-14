// The core: where the cursor is, what a suggestion looks like, the pipeline, the feature registry.
// Depends on nothing else in src/ (see ARCHITECTURE.md).
export * from "./types";
export { isQuiet, isMoney, mathContext } from "./context";
export type { MathCtx, Mode, Zone } from "./context";
export { suggest, enHint } from "./engine";
export { previewable } from "./preview";
export { plainMath, leadingMath, messyMath, wholeMath, fixTypos } from "./plain-math";
export { editDistance, nearestWord, fixZhTypos } from "./fuzzy";
export { registerFeature, registerPack, activeFeatures, allIntents } from "./feature";
export type { Feature, Pack, Intent, RuleInput } from "./feature";
