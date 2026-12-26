// Which keys TeX Lantern uses while gray text is showing. Defaults come from the platform file;
// the user can change each one in the settings. Keys only act while a suggestion is visible, except "ai" (the lantern
// key: toolbar / discussion / lantern menu), which is TeX Lantern's own editor key instead of an Obsidian default hotkey.
import { platform } from "../platform";

export type KeyAction = "accept" | "word" | "next" | "prev" | "dismiss" | "ai";
export type KeyMap = Record<KeyAction, string>;
export const KEY_ACTIONS: KeyAction[] = ["accept", "word", "next", "prev", "dismiss", "ai"];

export const defaultKeys = (): KeyMap => ({
  accept: "Tab", word: platform.keyBindings.word, next: platform.keyBindings.next, prev: platform.keyBindings.prev, dismiss: "Escape",
  ai: platform.keyBindings.ai, // the lantern key, the one key that works any time; none on phones (the command instead)
});

/** Defaults with the user's changes on top (an empty value means "use the default"). */
export function effectiveKeys(custom: Partial<KeyMap> | undefined): KeyMap {
  const k = defaultKeys();
  for (const a of KEY_ACTIONS) if (custom?.[a]) k[a] = custom[a]!;
  return k;
}

/** Ready-made choices per action (the settings also let you press any key). */
export const KEY_PRESETS: Record<KeyAction, string[]> = {
  accept: ["Tab", "ArrowRight", "Mod-Enter", "Shift-Enter"],
  word: [platform.keyBindings.word, "Shift-ArrowRight", "Alt-ArrowRight", "Ctrl-ArrowRight"],
  next: [platform.keyBindings.next, "Alt-ArrowDown", "Ctrl-ArrowDown"],
  prev: [platform.keyBindings.prev, "Alt-ArrowUp", "Ctrl-ArrowUp"],
  dismiss: ["Escape", "Ctrl-Backspace"],
  ai: [...new Set([platform.keyBindings.ai, "Alt-/", "Ctrl-/", "Ctrl-Shift-Space"])].filter(Boolean),
};

/** Keys Obsidian (or the editor) already uses for something; fine to share, but worth a note. */
export const KNOWN_USES: Record<string, { zh: string; en: string }> = {
  "Mod-Enter": { zh: "Obsidian 用它打勾待办", en: "Obsidian uses it to tick to-dos" },
  "Shift-Enter": { zh: "编辑器用它换行不换段", en: "the editor uses it for a soft line break" },
  "ArrowRight": { zh: "平时用来移动光标", en: "it normally moves the cursor" },
  "Shift-ArrowRight": { zh: "平时用来选中文字", en: "it normally selects text" },
  "Ctrl-ArrowRight": { zh: "平时用来按词移动光标", en: "it normally moves by word" },
  "Alt-ArrowRight": { zh: "Mac 上平时用来按词移动光标", en: "on Mac it normally moves by word" },
  "Alt-ArrowUp": { zh: "Obsidian 用它把这一行上移", en: "Obsidian uses it to move the line up" },
  "Alt-ArrowDown": { zh: "Obsidian 用它把这一行下移", en: "Obsidian uses it to move the line down" },
  "Ctrl-Backspace": { zh: "平时用来删掉前一个词", en: "it normally deletes the previous word" },
  "Tab": { zh: "平时用来缩进", en: "it normally indents" },
  "Escape": { zh: "平时用来关掉弹窗", en: "it normally closes popups" },
};

/** Turn a keydown into a CodeMirror key name (null while only a modifier is down). */
export function keyFromEvent(e: KeyboardEvent): string | null {
  if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return null;
  const mods = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta"].filter(Boolean) as string[];
  const key = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toLowerCase() : e.key;
  return [...mods, key].join("-");
}
