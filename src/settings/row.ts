import type { Setting } from "obsidian";

/**
 * One row of the settings page. The same list of rows is drawn two ways: by display() on Obsidian before 1.13, and
 * through getSettingDefinitions() on 1.13+ (so every row can be found in Obsidian's settings search).
 */
export interface Row { name: string; desc?: string; heading?: boolean; cls?: string; build?: (s: Setting) => void }
