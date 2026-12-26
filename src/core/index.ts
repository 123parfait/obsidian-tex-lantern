// The core: where the cursor is, what a suggestion looks like, the pipeline, the feature registry.
// Depends on nothing else in src/ (see ARCHITECTURE.md).
export * from "./types";
export { isQuiet, isMoney, endsInUnitPrice, mathContext, contextAt, carryContext } from "./context";
export type { MathCtx, Mode, Zone, DocLike } from "./context";
export { suggest, enHint } from "./engine";
export { baseSure, byFit, bySure, DEFAULT_SURE } from "./confidence";
export { previewable, previewMarkdown, spaceTable } from "./preview";
export { plainMath, leadingMath, mathChain, messyMath, wholeMath, fixTypos, inFilePath } from "./plain-math";
export { editDistance, nearestWord, fixZhTypos } from "./fuzzy";
export { registerFeature, registerPack, clearPacks, activeFeatures, allIntents } from "./feature";
export type { Feature, Pack, Intent, RuleInput } from "./feature";
export { spokenMath } from "./spoken";
export { spokenTail, spokenSoFar } from "./spoken/tail";
export { tidyMarkdown, tidyWords, type TidyKind, type Tidied } from "./tidy";
