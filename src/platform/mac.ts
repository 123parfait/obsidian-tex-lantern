import { node } from "./node";
import { OsPlatform } from "./types";
import { unixBase } from "./unix";
import { splitKey } from "./shared";

export const mac: OsPlatform = {
  ...unixBase,
  id: "mac",
  cli: true,
  touch: false,
  // Option+] would type a character on a Mac, and Cmd+→ jumps to the line end, so use these instead
  keyLabels: { next: "⌃]", prev: "⌃[", ai: "⌃/", word: "⌥→", palette: "⌘P" },
  keyBindings: { next: "Ctrl-]", prev: "Ctrl-[", word: "Alt-ArrowRight", ai: "Ctrl-/" },
  formatKey(cm) {
    const { mods, key } = splitKey(cm);
    const sym: Record<string, string> = { Ctrl: "⌃", Alt: "⌥", Shift: "⇧", Meta: "⌘", Mod: "⌘", Cmd: "⌘" };
    return mods.map(m => sym[m] ?? m).join("") + key;
  },

  // Open Terminal.app and run the official command there
  openTerminal(command) {
    const esc = command.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    node.cp().spawn("osascript", ["-e", `tell application "Terminal" to do script "${esc}"`, "-e", 'tell application "Terminal" to activate'],
      { detached: true }).unref();
  },
};
