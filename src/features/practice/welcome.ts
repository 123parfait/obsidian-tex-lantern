// The practice note (left) that goes with the level cards (right, see level-view.ts).
import { LANG } from "../../i18n";
import { levelsFor, practiceNote } from "./levels";
import { platform } from "../../platform";

export const welcomeName = () => (LANG === "en" ? "TeX Lantern practice ground.md" : "TeX Lantern 练习场.md");
/** Both names, so a note made in the other language is found too (and not created twice). */
export const welcomeNames = ["TeX Lantern 练习场.md", "TeX Lantern practice ground.md"];

export const welcomeText = () => practiceNote(LANG !== "en", levelsFor(platform.ai));
