// Obsidian on phones and tablets: no local programs (AI only through a web service with your own API key), and
// usually no Tab key on the keyboard.
// Suggestions are accepted with the tap button in the hint box (or Tab on a hardware keyboard).
import { OsPlatform } from "./types";
import { plusFormat } from "./shared";

const none = () => { throw new Error("Not available on mobile"); };

export const mobile: OsPlatform = {
  id: "mobile",
  cli: false,
  touch: true,
  // For hardware keyboards (iPad, Android tablets)
  keyLabels: { next: "Alt+]", prev: "Alt+[", ai: "", word: "Ctrl+→", palette: "Ctrl+P" },
  keyBindings: { next: "Alt-]", prev: "Alt-[", word: "Ctrl-ArrowRight", ai: "" },
  formatKey: plusFormat,

  exeNames: () => [],
  binDirs: () => [],
  freshPath: async () => [],
  childEnv: () => ({}),
  killTree: () => {},
  launch: () => { throw new Error("Only available in the desktop app"); },
  install: { claude: "", codex: "" },
  quoteExe: exe => exe,
  openTerminal: none,
};
