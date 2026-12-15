// The practice note's name and first text.
import { LANG } from "../../i18n";
import { levelsFor } from "./levels";
import { practiceNote } from "./note";
import { platform } from "../../platform";

export const welcomeName = () => (LANG === "en" ? "TeX Lantern practice ground.md" : "TeX Lantern 练习场.md");
/** Both names, so a note made in the other language is found too (and not created twice). */
export const welcomeNames = ["TeX Lantern 练习场.md", "TeX Lantern practice ground.md"];

export const welcomeText = () => practiceNote(LANG !== "en", levelsFor(platform.cli));
