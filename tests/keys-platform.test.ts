// TeX Lantern's own keys per system (design baseline 1.0, "灯笼自己的默认按键"): Alt on Windows / Linux, Control on a
// Mac (Option types characters there: ⌥/ is ÷, ⌥] is ‘), never an input method switch key, nothing on phones.
import { eq } from "./harness";
import { windows } from "../src/platform/windows";
import { mac } from "../src/platform/mac";
import { linux } from "../src/platform/linux";
import { mobile } from "../src/platform/mobile";

const IME_SWITCH = ["Ctrl-Space", "Meta-Space", "Super-Space", "Mod-Space"];
const own = (p: typeof windows) => [p.keyBindings.ai, p.keyBindings.next, p.keyBindings.prev];
eq("keys on Windows: lantern Alt+/, other choices Alt+] / Alt+[", own(windows), ["Alt-/", "Alt-]", "Alt-["]);
eq("keys on Linux: the same as Windows (no Super, no Ctrl+Alt)", own(linux), own(windows));
eq("keys on a Mac: ⌃/, ⌃], ⌃[ (never Option, which types ÷ and ‘)", own(mac), ["Ctrl-/", "Ctrl-]", "Ctrl-["]);
eq("keys on a Mac are shown as ⌃", mac.formatKey("Ctrl-/"), "⌃/");
eq("no own key is an input method switch key, on any system", [windows, mac, linux].flatMap(own).filter(k => IME_SWITCH.includes(k) || /^Ctrl-Alt-|Super-|Meta-/.test(k)), []);
eq("phones: no lantern key (the command goes on the toolbar above the keyboard)", mobile.keyBindings.ai, "");
