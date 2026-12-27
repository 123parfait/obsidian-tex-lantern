// "Other command-line AI (ACP)": any program that speaks the Agent Client Protocol. The model box picks which one
// (the program's own default model is used; choose it in that program). The program path box may hold a whole launch
// line instead ("C:\tools\gemini.cmd --acp"). It can read, change or run nothing for TeX Lantern (cli/acp-client.ts).
import { node } from "../../platform/node";
import { platform } from "../../platform";
import { run } from "../../platform/shared";
import { AcpAgent, splitCommand } from "../cli/acp-client";
import { WarmPool } from "../cli/warm-pool";
import type { AiProvider, ModelChoice, ToolState } from "../provider";
import { claudeQuota, codexQuota, copilotQuota } from "../quota/programs";
import { trouble } from "../quota/quota";
import { programIn } from "../which";

/** The ACP programs offered by name: the command they are started with, and how to install them (official packages). */
export const ACP_AGENTS: { id: string; name: string; exe: string; args: string[]; install: string; login: string; usage?: string }[] = [
  { id: "gemini", name: "Gemini CLI", exe: "gemini", args: ["--acp"], install: "npm install -g @google/gemini-cli", login: "gemini" },
  { id: "copilot", name: "GitHub Copilot CLI", exe: "copilot", args: ["--acp"], install: "npm install -g @github/copilot", login: "copilot", usage: "https://github.com/settings/billing" },
  { id: "qwen", name: "Qwen Code", exe: "qwen", args: ["--acp"], install: "npm install -g @qwen-code/qwen-code", login: "qwen" },
  { id: "opencode", name: "OpenCode", exe: "opencode", args: ["acp"], install: "npm install -g opencode-ai", login: "opencode auth login" },
  { id: "kimi", name: "Kimi CLI", exe: "kimi", args: ["acp"], install: "uv tool install kimi-cli", login: "kimi" },
  { id: "claude-agent-acp", name: "Claude Agent (ACP)", exe: "claude-agent-acp", args: [], install: "npm install -g @agentclientprotocol/claude-agent-acp", login: "claude", usage: "https://claude.ai/settings/usage" },
  { id: "codex-acp", name: "Codex (ACP)", exe: "codex-acp", args: [], install: "npm install -g @agentclientprotocol/codex-acp", login: "codex login", usage: "https://chatgpt.com/settings/usage" },
];
const agentOf = (id: string) => ACP_AGENTS.find(a => a.id === id) ?? ACP_AGENTS[0];

const isFile = (p: string) => { try { return node.fs().statSync(p).isFile(); } catch { return false; } };
async function find(exe: string): Promise<string | null> {
  for (const d of [...platform.binDirs(), ...(await platform.freshPath())]) for (const n of platform.exeNames(exe)) {
    const p = node.path().join(d, n);
    if (isFile(p)) return p;
  }
  return null;
}

/** What is started: the launch line from the settings, else the chosen program where it was found. */
async function launch(configured: string, agent: string): Promise<{ exe: string; args: string[]; found: string | null }> {
  if (configured.trim()) { const c = splitCommand(configured.trim()); return { ...c, found: isFile(c.exe) ? c.exe : await find(c.exe) }; }
  const a = agentOf(agent), found = await find(a.exe);
  return { exe: found ?? a.exe, args: a.args, found };
}

const pool = new WarmPool((command, _model, _level, _variant) => { const c = splitCommand(command); return new AcpAgent(c.exe, c.args); });
const lineOf = (exe: string, args: string[]) => [exe, ...args].map(s => (/\s/.test(s) ? `"${s}"` : s)).join(" ");

export const acp: AiProvider = {
  id: "acp",
  name: "其他命令行 AI（ACP）/ Other CLI AI (ACP)",
  defaultModel: "gemini",
  modelHint: { zh: "选你装好的那个程序；用它自己设置里的模型。它在 TeX Lantern 里不能读写文件、不能运行命令。", en: "Pick the program you installed; it uses the model set in that program. Inside TeX Lantern it cannot read or change files or run commands." },
  installCommand: ACP_AGENTS[0].install,
  modelsFromProgram: false,
  models: async (): Promise<ModelChoice[]> => ACP_AGENTS.map(a => ({ id: a.id, label: { zh: a.name, en: a.name } })),
  advanced: true,
  async version(configured) { const l = await launch(configured, ""); return { path: l.found, version: l.found ? (await run(l.found, ["--version"])).out.match(/\d+\.\d+\.\d+/)?.[0] ?? null : null }; },
  signedIn: async () => null, // ACP has no way to ask without a request: a sign-in problem shows on the first one
  inspect: configured => acp.inspectFor?.(configured, "") ?? Promise.resolve({ path: null, version: null, signedIn: null, onPath: false }),
  async inspectFor(configured, model): Promise<ToolState> {
    const l = await launch(configured, model);
    const version = l.found ? (await run(l.found, ["--version"])).out.match(/\d+\.\d+\.\d+/)?.[0] ?? null : null;
    return { path: l.found, version, signedIn: null, onPath: !!l.found };
  },
  command(action, exe) {
    const a = ACP_AGENTS.find(x => exe && node.path().basename(exe).toLowerCase().startsWith(x.exe)) ?? ACP_AGENTS[0];
    return action === "login" ? a.login : a.install;
  },

  async ask({ command: configured, model, prompt, images, timeoutMs, deadline, onUsage, onPartial, queue, onPath, parallel, lanes, onStop }) {
    const l = await launch(configured, model);
    const r = await pool.ask({ command: lineOf(l.exe, l.args), model: "", prompt, images, timeoutMs, deadline, onUsage, onPartial, queue, parallel, lanes, onStop });
    if (!r) throw new Error("acp: could not start");
    onPath?.(r.warm);
    return r.reply;
  },
  warmUp() { /* started with the first request: starting one costs nothing, but it is not known yet which one */ },
  sweep() { return pool.sweep(); },
  stop() { pool.stop(); },
  about(which) {
    const a = ACP_AGENTS.find(x => x.id === which || x.exe === which);
    return { title: a ? a.name.replace("Copilot CLI", "Copilot") : which, page: a?.usage ?? null };
  },
  // ACP itself has no such question. Copilot has a channel of its own; the two bridges use the account of the program
  // they stand for, which is asked when it is there. The others keep it to themselves
  async quota({ command, model, timeoutMs }) {
    const own = programIn(command), id = ACP_AGENTS.find(a => (own ? a.exe === own : a.id === model))?.id;
    if (id === "copilot") {
      const l = await launch(command, model);
      if (!l.found) throw trouble("NOT_INSTALLED");
      return copilotQuota(l.found, timeoutMs);
    }
    const ask = id === "claude-agent-acp" ? claudeQuota : id === "codex-acp" ? codexQuota : null;
    return ask ? ask({ command: "", model: "", timeoutMs }).catch((e: Error) => { if (e.message === "NOT_INSTALLED") return null; throw e; }) : null;
  },
};
