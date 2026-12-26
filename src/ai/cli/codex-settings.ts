// What Codex starts with for a request of TeX Lantern's: the parts turned off, and your own MCP servers, which are never
// started for it. Used by the Codex kept open (codex-server.ts) and by one `codex exec` per request (providers/codex.ts).
import { node } from "../../platform/node";

/**
 * Codex parts a note completion never uses (unknown names are only warned about by older or newer versions).
 * agents.enabled: the newest models keep their sub-agents with features.multi_agent off (Codex 0.180, 12-24).
 */
export const CODEX_OFF: Record<string, unknown> = {
  features: Object.fromEntries(["multi_agent", "multi_agent_v2", "goals", "shell_tool", "unified_exec", "view_image", "apps", "plugins", "image_generation",
    "browser_use", "computer_use", "tool_suggest", "sleep_tool", "in_app_chat", "hooks"].map(f => [f, false])),
  agents: { enabled: false },
  web_search: "disabled",
  skills: { bundled: { enabled: false } },
  include_environment_context: false,
};

/**
 * The floor for every start, even the plainest (0.5.3, checked against what Codex 0.179 and 0.180 really send): without
 * these Codex offers the model its shell and pictures (which may read files in the read-only sandbox), sub-agents and
 * web search.
 */
export const CODEX_FLOOR: Record<string, unknown> = {
  features: { shell_tool: false, unified_exec: false, view_image: false, multi_agent: false, multi_agent_v2: false },
  agents: { enabled: false },
  web_search: "disabled",
};
/** Codex up to about 0.140 reads "agents.enabled" as an agent named "enabled" and does not start: leave it out there. */
export const agentsRefused = (msg: string) => /AgentRoleToml/.test(msg);
export const withoutAgents = (o: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([k]) => k !== "agents"));

/** Settings as start flags for `codex exec`: { features: { x: false } } → -c features.x=false. */
export const settingFlags = (o: Record<string, unknown>, under = ""): string[] => Object.entries(o).flatMap(([k, v]) =>
  v && typeof v === "object" ? settingFlags(v as Record<string, unknown>, `${under}${k}.`) : ["-c", `${under}${k}=${String(v)}`]);
/** Your MCP servers off, as one flag (a name may hold dots, so not one flag each). */
export const mcpOffFlags = (names: string[]): string[] => names.length
  ? ["-c", `mcp_servers={${names.map(n => `${/^[\w-]+$/.test(n) ? n : JSON.stringify(n)}={enabled=false}`).join(",")}}`] : [];

/** The MCP servers in your own Codex settings, by name (each is turned off for TeX Lantern's requests only). */
export function userMcpServers(): string[] {
  try {
    const home = process.env.CODEX_HOME || node.path().join(node.os().homedir(), ".codex");
    return mcpNames(node.fs().readFileSync(node.path().join(home, "config.toml"), "utf8"));
  } catch { return []; }
}

const KEY = `(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9_-]+))[ \\t]*`, ALL = `(?:mcp_servers|"mcp_servers"|'mcp_servers')[ \\t]*`;
const NAMED = new RegExp(`^(?:\\[[ \\t]*)?${ALL}\\.[ \\t]*${KEY}`), TABLE = new RegExp(`^\\[[ \\t]*${ALL}\\]`), INLINE = new RegExp(`^${ALL}=[ \\t]*\\{(.*)`);
const ENTRY = new RegExp(`^${KEY}[.=]`), ENTRIES = new RegExp(`(?:^|,)[ \\t]*${KEY}[.=]`, "g");
/**
 * The names in config.toml, in every way TOML lets you write them: [mcp_servers.name] and its sub-tables, a quoted
 * name, mcp_servers.name.command = …, name = { … } under [mcp_servers], and mcp_servers = { name = { … } }.
 */
export function mcpNames(toml: string): string[] {
  const names = new Set<string>(), add = (m: RegExpMatchArray | null) => { if (m) names.add(m[1] ?? m[2] ?? m[3]); };
  let inTable = false;
  for (const line of toml.split(/\r?\n/).map(l => l.trim())) {
    if (line.startsWith("[")) inTable = TABLE.test(line);
    else if (inTable) add(ENTRY.exec(line));
    add(NAMED.exec(line));
    for (const m of outerOnly(INLINE.exec(line)?.[1] ?? "").matchAll(ENTRIES)) add(m);
  }
  return [...names];
}
/** `a = { x = 1, y = 2 }, b = {}` → `a = , b = `: what stands outside every inner bracket. */
function outerOnly(s: string): string {
  let depth = 0, out = "";
  for (const c of s) {
    if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") depth--;
    else if (!depth) out += c;
  }
  return out;
}
