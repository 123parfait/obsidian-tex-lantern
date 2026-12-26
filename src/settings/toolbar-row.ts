// Phones and tablets: 「✦」 on Obsidian's own toolbar above the keyboard, put there or taken off with one switch. It is
// Obsidian's list of toolbar commands (Settings → Toolbar shows it as well); nothing of it is changed by itself.
import type { App, Setting } from "obsidian";
import { T } from "../i18n";

const STAR = "tex-lantern:open-request";
/** Obsidian 1.16's phone and tablet apps draw the bar from the first list; earlier ones have only the second. */
const LISTS = ["mobileToolbarButtons", "mobileToolbarCommands"] as const;
/** Obsidian's own settings of the vault (not in its public types). */
interface VaultConfig { getConfig?(key: string): unknown; setConfig?(key: string, value: unknown): void }

/** The list the bar is drawn from, as it is now (null = Obsidian offers none). */
export function toolbarList(vault: VaultConfig | undefined): { key: string; list: string[] } | null {
  if (!vault?.getConfig || !vault.setConfig) return null;
  for (const key of LISTS) { const l = vault.getConfig(key); if (Array.isArray(l) && l.every(x => typeof x === "string")) return { key, list: l }; }
  return null;
}
/** The list with ✦ first, or without it. */
export const withStar = (list: readonly string[], on: boolean): string[] => [...(on ? [STAR] : []), ...list.filter(x => x !== STAR)];

/** The row in the settings (none where Obsidian does not offer its list). */
export function toolbarRow(app: App): { name: string; desc: string; build(st: Setting): void } | null {
  const vault = app.vault as unknown as VaultConfig | undefined, now = toolbarList(vault);
  if (!now) return null;
  return { name: T("✦ 放在键盘上方", "✦ above the keyboard"), desc: T("在 Obsidian 的工具栏最前面放一个 ✦：点它就能让 AI 写，或问 AI，不用打 ;;", "Puts ✦ first on Obsidian's toolbar: tap it to ask AI or let it write, without typing ;;"),
    build: st => void st.addToggle(t => t.setValue(now.list.includes(STAR)).onChange(v => vault?.setConfig?.(now.key, withStar(toolbarList(vault)?.list ?? now.list, v)))) };
}
