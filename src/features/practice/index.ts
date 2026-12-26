// The practice levels (getting started): a practice note that grows level by level, with the level card shown in it.
import type { Feature } from "../../core";
export { LEVELS, levelsFor } from "./levels";
export { levelHeading, headingOf, practiceArea, levelLine, practiceNote, addLevel, prepareNote, levelHeadings } from "./note";
export type { Check, Level } from "./levels";
export type { PracticeProgress } from "./progress";
export { welcomeName, welcomeNames, welcomeText } from "./welcome";

/** Registered like every feature; its checks run from the practice service, not the suggestion pipeline. */
export const practice: Feature = { id: "practice", order: 60, name: "Practice levels", zones: [] };
