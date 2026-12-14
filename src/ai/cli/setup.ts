// First-run check: is Claude Code / Codex installed, which version, signed in? Install only with the official commands.
// Everything that differs per OS (install commands, PATH, terminal, quoting) comes from src/platform.
import { node } from "../../platform/node";
import { platform } from "../../platform";
import { run } from "../../platform/shared";
import { Backend, runOnce } from "./process";

/** Official install commands for this OS (docs: code.claude.com/docs/en/setup, github.com/openai/codex). */
export const OFFICIAL = { claude: { install: platform.install.claude }, codex: { install: platform.install.codex } };

export interface ToolState { path: string | null; version: string | null; signedIn: boolean | null; onPath: boolean; }

const isFile = (p: string) => { try { return node.fs().statSync(p).isFile(); } catch { return false; } };

export async function locate(backend: Backend, configured: string): Promise<string | null> {
  if (configured.trim()) return node.fs().existsSync(configured.trim()) ? configured.trim() : null;
  const dirs = [...platform.binDirs(), ...(await platform.freshPath())];
  for (const d of dirs) for (const n of platform.exeNames(backend)) {
    const p = node.path().join(d, n);
    if (isFile(p)) return p;
  }
  return null;
}

/** Cheap check without any AI request: where is it and which version (for noticing updates). */
export async function findVersion(backend: Backend, configured: string): Promise<{ path: string | null; version: string | null }> {
  const p = await locate(backend, configured);
  if (!p) return { path: null, version: null };
  return { path: p, version: (await run(p, ["--version"])).out.match(/\d+\.\d+\.\d+/)?.[0] ?? null };
}

/** Installed? Which version? Signed in (`claude auth status` / `codex login status`; an old Claude Code: one tiny request)? */
export async function inspect(backend: Backend, configured: string): Promise<ToolState> {
  const p = await locate(backend, configured);
  if (!p) return { path: null, version: null, signedIn: null, onPath: false };
  const norm = (d: string) => d.toLowerCase().replace(/[\\/]+$/, "");
  const onPath = (await platform.freshPath()).map(norm).includes(norm(node.path().dirname(p)));
  const version = (await run(p, ["--version"])).out.match(/\d+\.\d+\.\d+/)?.[0] ?? null;
  // Ask the status command first (no quota); only a Claude Code too old to have one gets a tiny real request
  let signedIn = await signedInQuick(backend, p);
  if (signedIn === null) {
    try { await runOnce({ backend, command: p, model: "haiku", prompt: "Reply with exactly: OK", timeoutMs: 60000 }); signedIn = true; }
    catch { signedIn = false; }
  }
  return { path: p, version, signedIn, onPath };
}

/**
 * Signed in, without sending a request: `claude auth status` (JSON with loggedIn) or `codex login status`.
 * null when the program cannot tell (an older version without the command).
 */
export async function signedInQuick(backend: Backend, exe: string): Promise<boolean | null> {
  const r = await run(exe, backend === "codex" ? ["login", "status"] : ["auth", "status"], 15000);
  return readSignIn(backend, r.code, r.out);
}

/** Reads the answer of the sign-in status commands (kept separate so tests can feed it text). */
export function readSignIn(backend: Backend, code: number, out: string): boolean | null {
  if (/not logged in|not signed in|logged out/i.test(out)) return false;
  if (backend === "claude") {
    const m = out.match(/"loggedIn"\s*:\s*(true|false)/);
    if (m) return m[1] === "true";
    if (/unknown command|unknown option|error: unknown/i.test(out)) return null;
    return code === 0 && /logged in|signed in/i.test(out) ? true : null;
  }
  return code === 0; // the same rule as the full check: Codex answers non-zero when nobody is signed in
}

/** Opens a visible terminal running the official command, so the user sees exactly what runs. */
export const openTerminal = (command: string, zh: boolean) => platform.openTerminal(command, zh);

/** The command to run for an action, using the executable we found (a new terminal's PATH may not have it). */
export function commandFor(backend: Backend, action: "install" | "update" | "login", exe: string | null): string {
  const q = exe ? platform.quoteExe(exe) : backend;
  if (action === "install") return OFFICIAL[backend].install;
  if (action === "login") return backend === "codex" ? `${q} login` : q;
  return backend === "claude" ? `${q} update` : OFFICIAL.codex.install;
}
