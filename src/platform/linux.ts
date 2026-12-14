import { node } from "./node";
import { OsPlatform } from "./types";
import { unixBase } from "./unix";
import { plusFormat } from "./shared";

export const linux: OsPlatform = {
  ...unixBase,
  id: "linux",
  ai: true,
  touch: false,
  keyLabels: { next: "Alt+]", prev: "Alt+[", ai: "Alt+/", word: "Ctrl+→", palette: "Ctrl+P" },
  keyBindings: { next: "Alt-]", prev: "Alt-[", word: "Ctrl-ArrowRight", ai: "Alt-/" },
  formatKey: plusFormat,

  // Use whatever terminal the desktop provides; keep the window open afterwards
  openTerminal(command) {
    const script = `${command}; echo; read -p "Press Enter to close" _`;
    node.cp().spawn("sh", ["-c", `x-terminal-emulator -e bash -c '${script.replace(/'/g, "'\\''")}' || gnome-terminal -- bash -c '${script.replace(/'/g, "'\\''")}'`],
      { detached: true }).unref();
  },
};
