// Node / Electron modules, loaded the first time they are used, through the desktop app's window.require.
// Obsidian on phones and tablets has none of them, so no file may import "child_process", "fs", "os" or "path" at the
// top (scripts/check-structure.mjs checks this); call node.cp() / node.fs() / node.os() / node.path() inside a
// function instead. Desktop only: on a phone these throw (and nothing calls them there, because platform.cli is false).
declare global { interface Window { require?: (id: string) => unknown } }

const desktopOnly = (): never => { throw new Error("Only available in the desktop app"); };

export const node = {
  cp: () => (window.require?.("child_process") ?? desktopOnly()) as typeof import("child_process"),
  fs: () => (window.require?.("fs") ?? desktopOnly()) as typeof import("fs"),
  os: () => (window.require?.("os") ?? desktopOnly()) as typeof import("os"),
  /** Electron's own: where a file you picked stands, and opening it with the program you use for it. */
  electron: () => (window.require?.("electron") ?? desktopOnly()) as { webUtils?: { getPathForFile(f: File): string }; shell: { openPath(path: string): Promise<string> } },
  path: () => (window.require?.("path") ?? desktopOnly()) as typeof import("path"),
};

/** A started program (what node.cp().spawn returns), for files that keep or stop one. */
export type ChildProcess = ReturnType<ReturnType<typeof node.cp>["spawn"]>;
