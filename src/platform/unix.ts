// What macOS and Linux have in common.
import { node } from "./node";
import { OsPlatform } from "./types";
import { envPath, run, unique } from "./shared";
import { launchDirect } from "./launch";

/** Usual install folders: official installers, Homebrew, npm global. */
const binDirs = () => {
  const home = node.os().homedir();
  return [node.path().join(home, ".local", "bin"), node.path().join(home, ".codex", "bin"), node.path().join(home, ".claude", "local"),
    "/opt/homebrew/bin", "/usr/local/bin", node.path().join(home, ".npm-global", "bin")];
};

export const unixBase: Omit<OsPlatform, "id" | "cli" | "touch" | "keyLabels" | "keyBindings" | "openTerminal" | "formatKey"> = {
  exeNames: name => [name],
  binDirs,
  // An app started from the Dock / a launcher gets a minimal PATH: add the usual places and the login shell's PATH
  async freshPath() {
    const dirs = [...binDirs(), ...envPath()];
    const r = await run(process.env.SHELL || "/bin/sh", ["-ilc", "echo $PATH"], 8000);
    if (r.code === 0) dirs.push(...(r.out.split("\n").pop() ?? "").split(":"));
    return unique(dirs);
  },
  childEnv: () => ({ ...process.env, PATH: [...binDirs(), process.env.PATH ?? ""].join(":") }),
  killTree(child) { child.kill(); },
  launch: launchDirect,
  install: {
    claude: "curl -fsSL https://claude.ai/install.sh | bash",         // code.claude.com/docs/en/setup
    codex: "curl -fsSL https://chatgpt.com/codex/install.sh | sh",   // github.com/openai/codex README
  },
  quoteExe: exe => `'${exe.replace(/'/g, "'\\''")}'`,
};
