// Everything that differs between Windows, macOS, Linux and phones/tablets lives behind this one interface.
// The rest of the code never checks process.platform: change a platform file without touching the others.
import type { ChildProcess } from "./node";
import type { LaunchOpts } from "./launch";

export interface Hotkey { modifiers: ("Mod" | "Ctrl" | "Meta" | "Shift" | "Alt")[]; key: string }

export interface OsPlatform {
  id: "windows" | "mac" | "linux" | "mobile";
  /**
   * Can run the AI programs installed on a computer (Claude Code / Codex). False on phones and tablets: there AI
   * works only through a web service with your own API key (ai/providers lists just those).
   */
  cli: boolean;
  /** Said once next to the API key box when keeping a key safe needs something on this system (zh, en). */
  keyNote?: [string, string];
  /** Mostly used with a finger: show a tap button to accept a suggestion (soft keyboards have no Tab). */
  touch: boolean;

  /** Key names as the user sees them in hints, the practice note and settings. */
  keyLabels: { next: string; prev: string; ai: string; word: string; palette: string };
  /** Editor key bindings (CodeMirror names). */
  keyBindings: { next: string; prev: string; word: string; ai: string };
  /** Show a CodeMirror key name the way this OS writes it ("Ctrl-ArrowRight" → "Ctrl+→" or "⌃→"). */
  formatKey(cmKey: string): string;

  // ---- Desktop only (never called when cli is false) ----
  /** File names a CLI can have here, e.g. claude.exe / claude.cmd on Windows. */
  exeNames(name: string): string[];
  /** Places the official installers / package managers put CLIs. */
  binDirs(): string[];
  /** PATH as a newly opened terminal would see it (Obsidian keeps the PATH from when it started). */
  freshPath(): Promise<string[]>;
  /** Environment for child processes (so e.g. an npm-installed CLI finds node). */
  childEnv(): NodeJS.ProcessEnv;
  /** Stop a started program, including what it started itself. */
  killTree(child: ChildProcess): void;
  /** Start a program with no shell in between when possible (platform/launch.ts); throws UNSAFE_ARGUMENT instead. */
  launch(command: string, args: string[], o: LaunchOpts): ChildProcess;

  /** Official install commands for each AI CLI. */
  install: { claude: string; codex: string };
  /** How to call an exact program path inside this platform's terminal. */
  quoteExe(exe: string): string;
  /** Open a visible terminal window that runs the command, so the user sees exactly what runs. */
  openTerminal(command: string, zh: boolean): void;
}
