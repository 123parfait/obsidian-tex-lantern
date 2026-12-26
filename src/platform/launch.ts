// Starting a program (the AI command-line tools) with no shell in between whenever that is possible. A shell treats
// characters in an argument (; & | $ ` and others) as more commands (code review 12-22). On macOS and Linux, and
// for a Windows .exe, the program is started directly. A Windows .cmd or .bat (npm installs claude and codex this
// way) can only run through cmd.exe. Then every argument is quoted, and an argument that cmd.exe would still act
// on is refused: the program does not start.
import { node, type ChildProcess } from "./node";
import { noteTrouble } from "./trouble";

export interface LaunchOpts { cwd: string; env: NodeJS.ProcessEnv }
export interface LaunchPlan { file: string; args: string[]; shell: boolean }

/** Said when an argument or the program's path holds a character cmd.exe would act on: nothing was started. */
export const UNSAFE_ARGUMENT = "unsafe-argument";
const SCRIPT = /\.(cmd|bat)$/i;

/**
 * One argument for cmd.exe, quoted so the program reads it back unchanged (Windows rules: backslashes before a quote
 * are doubled, a quote becomes \"). null when cmd.exe would still act on it: % and ! are expanded even inside quotes,
 * a line break ends the command, and next to a quote inside it & | < > ^ would be outside cmd.exe's quotes. An odd
 * number of quotes is refused too: cmd.exe only counts them, so the next argument would be the one outside its quotes.
 */
export function cmdQuote(a: string): string | null {
  if (/[\r\n\0%!]/.test(a)) return null;
  const quotes = a.split('"').length - 1;
  if (quotes % 2 || (quotes && /[&|<>^]/.test(a))) return null;
  let out = '"', slashes = 0;
  for (const c of a) {
    if (c === "\\") { slashes++; continue; }
    out += c === '"' ? "\\".repeat(slashes * 2 + 1) + '"' : "\\".repeat(slashes) + c;
    slashes = 0;
  }
  return out + "\\".repeat(slashes * 2) + '"';
}

/**
 * How to start a program on Windows. A bare name is looked up first (name.exe, then .cmd/.bat) in the folders given.
 * An .exe starts directly. A script goes through cmd.exe with every part quoted. When the program cannot be found
 * it also goes through cmd.exe, which says it is missing. null = a part cmd.exe would act on: do not start.
 */
export function windowsPlan(command: string, args: string[], dirs: string[], exists: (p: string) => boolean): LaunchPlan | null {
  let file = command;
  if (!/[\\/]/.test(command)) {
    const names = /\.[a-z]{2,4}$/i.test(command) ? [command] : [`${command}.exe`, `${command}.cmd`, `${command}.bat`];
    found: for (const d of dirs) for (const n of names) {
      const p = `${d.replace(/[\\/]+$/, "")}\\${n}`;
      if (d && exists(p)) { file = p; break found; }
    }
  }
  if (/\.exe$/i.test(file)) return { file, args, shell: false };
  if (!SCRIPT.test(file) && file !== command) return { file, args, shell: false };
  return throughCmd(file, args);
}

function throughCmd(file: string, args: string[]): LaunchPlan | null {
  const parts = [file, ...args].map(cmdQuote);
  if (parts.some(p => p === null)) return null;
  return { file: parts[0]!, args: parts.slice(1) as string[], shell: true };
}

/** How to start a program whose full path is known, on any system: only a .cmd or .bat goes through cmd.exe. */
export const pathPlan = (file: string, args: string[]): LaunchPlan | null =>
  SCRIPT.test(file) ? throughCmd(file, args) : { file, args, shell: false };

/** Start the planned program; a refused plan throws UNSAFE_ARGUMENT before anything runs. */
export function launchPlan(p: LaunchPlan | null, o: LaunchOpts): ChildProcess {
  if (!p) throw new Error(UNSAFE_ARGUMENT);
  const child = node.cp().spawn(p.file, p.args, { shell: p.shell, cwd: o.cwd, windowsHide: true, env: o.env });
  // A program that exits while we still write to it: the write fails later, as an "error" event (EPIPE). Without a
  // listener that event is thrown out of nowhere; the program's own exit already tells the caller it is gone
  child.stdin?.on("error", e => noteTrouble("stdin", e));
  return child;
}

/** macOS / Linux: the program itself, found through the PATH of its environment, never through sh. */
export const launchDirect = (command: string, args: string[], o: LaunchOpts): ChildProcess =>
  launchPlan({ file: command, args, shell: false }, o);
