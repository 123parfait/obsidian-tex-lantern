// The practice levels (getting started): level cards in the right sidebar + a practice note with one area per level.
import type { Feature } from "../../core";
export { LEVELS, levelsFor, levelHeading, practiceArea, levelLine, practiceNote, updatePracticeNote } from "./levels";
export type { Check, Level } from "./levels";
export type { PracticeProgress } from "./view";
// The level view (view.ts) uses Obsidian's UI, so main.ts imports it directly and the tests can skip it.
export { welcomeName, welcomeNames, welcomeText } from "./welcome";

/** Registered like every feature; its checks run from the level view, not the suggestion pipeline. */
export const practice: Feature = { id: "practice", name: "Practice levels", zones: [] };
