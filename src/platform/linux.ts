import { node } from "./node";
import { OsPlatform } from "./types";
import { unixBase } from "./unix";
import { plusFormat } from "./shared";

export const linux: OsPlatform = {
  ...unixBase,
  id: "linux",
  cli: true,
  touch: false,
  // Obsidian keeps keys in the system keyring; a Linux desktop may have none running
  keyNote: ["Linux 上要有 GNOME Keyring 或 KWallet 在运行，key 才会加密保存。", "On Linux, keys are stored encrypted only when GNOME Keyring or KWallet is running."],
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
