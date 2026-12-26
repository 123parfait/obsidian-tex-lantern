// Codex kept open in the background (src/ai/cli/codex-server.ts), against a stand-in `codex app-server` that speaks the
// same JSON-RPC lines. User request (0.4.4): Codex started once per request was slow, and every request carried
// ~10k tokens of Codex's own instructions and tools. Checked here: one process for many requests, each request a lean
// fresh conversation (short instructions, unused tools and your MCP servers off), answers stream, tokens are counted,
// no tool at all is asked for, a model the account cannot use stops at once, a slow turn is stopped and the process stays.
import { createRequire } from "module";
import { eq } from "./harness";
import { CODEX_INSTRUCTIONS, WarmCodex, threadParams } from "../src/ai/cli/codex-server";
import { CODEX_FLOOR, CODEX_OFF, mcpNames, mcpOffFlags, settingFlags } from "../src/ai/cli/codex-settings";
import type { TokenUsage } from "../src/ai/usage";

eq("mcp names from config.toml", mcpNames('[mcp_servers.slack]\ncommand = "x"\n[mcp_servers.slack.env]\nA = "1"\n[mcp_servers."github copilot"]\n[profiles.x]'), ["slack", "github copilot"]);
// 12-24: a name written another way was missed, and that server was started for our requests
eq("mcp names: single quotes, spaces, dotted keys", mcpNames("mcp_servers.top.command = 'x'\n[ mcp_servers . 'a.b' ]\r\ncommand = \"x\"\n[other]\nmcp_servers_note = 1"), ["top", "a.b"]);
eq("mcp names: entries under [mcp_servers]", mcpNames('[mcp_servers]\none = { command = "x" }\n# two = {}\n"thr ee".command = "y"\n[tools]\nfour = 1'), ["one", "thr ee"]);
eq("mcp names: all in one line", mcpNames('mcp_servers = { a = { command = "x", args = ["-y", "z"] }, \'b.c\' = { url = "u" } }'), ["a", "b.c"]);
eq("mcp names: none", [mcpNames('model = "x"\n# [mcp_servers.off]\n'), mcpOffFlags([])], [[], []]);
eq("mcp servers off as a start flag, whatever the name", mcpOffFlags(["slack", "a.b"]), ["-c", 'mcp_servers={slack={enabled=false},"a.b"={enabled=false}}']);
type Conf = { features?: Record<string, boolean>; web_search?: string; agents?: { enabled: boolean }; mcp_servers?: Record<string, { enabled: boolean }> };
{
  const p = threadParams(2, "", "/tmp", ["slack"]) as { baseInstructions?: string; config?: Conf; ephemeral?: boolean; sandbox?: string };
  eq("lean conversation: short instructions, unused tools and your MCP servers off, nothing saved, read-only",
    [p.baseInstructions === CODEX_INSTRUCTIONS, p.config?.features?.multi_agent, p.config?.mcp_servers?.slack.enabled, p.ephemeral, p.sandbox], [true, false, false, true, "read-only"]);
  // Codex 0.180 offered a tool that edits files and sub-agents although every switch was off (12-24): only this takes all tools away
  const iso = p as Record<string, unknown>;
  eq("lean conversation: isolated, so no tool at all", [iso.isolatedDynamicTools, iso.environments, typeof iso.developerInstructions], [true, [], "string"]);
}
for (const level of [0, 1, 2] as const) {
  const p = threadParams(level, "", "/tmp", ["slack"]) as { config?: Conf; sandbox?: string; approvalPolicy?: string }, c = p.config;
  eq(`kept open, level ${level}: read-only, never asks; no shell, pictures, sub-agents, web search or MCP server of yours`,
    [p.sandbox, p.approvalPolicy, c?.features?.shell_tool, c?.features?.unified_exec, c?.features?.view_image, c?.features?.multi_agent, c?.features?.multi_agent_v2, c?.agents?.enabled, c?.web_search, c?.mcp_servers?.slack.enabled],
    ["read-only", "never", false, false, false, false, false, false, "disabled", false]);
}
eq("plainest level: Codex's own instructions", "baseInstructions" in threadParams(0, "", "/tmp", []), false);
eq("a Codex that does not know agents.enabled: only that one is left out",
  [(threadParams(2, "", "/tmp", [], true).config as Conf).agents, (threadParams(2, "", "/tmp", [], true).config as Conf).features?.shell_tool], [undefined, false]);
eq("settings as start flags", settingFlags({ features: { a: false }, skills: { bundled: { enabled: false } }, web_search: "disabled" }),
  ["-c", "features.a=false", "-c", "skills.bundled.enabled=false", "-c", "web_search=disabled"]);
eq("what a lean start turns off holds the whole floor", settingFlags(CODEX_FLOOR).filter(f => !settingFlags(CODEX_OFF).includes(f)), []);

if (process.platform !== "win32") {
  const g = globalThis as unknown as { window?: unknown };
  const oldWindow = g.window;
  g.window = { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (id: number) => clearTimeout(id), setInterval: () => 0, clearInterval: () => {}, require: createRequire(import.meta.url) };
  const fs = createRequire(import.meta.url)("fs") as typeof import("fs");
  const os = createRequire(import.meta.url)("os") as typeof import("os");
  const dir = fs.mkdtempSync(os.tmpdir() + "/tl-appsrv-");
  const log = `${dir}/log.txt`;
  // The stand-in: answers "hi" with "$x^2$" in two pieces, "slow" never, "old" with the old Codex model error
  fs.writeFileSync(`${dir}/server.mjs`, `
import fs from "fs";
fs.appendFileSync(${JSON.stringify(log)}, "start\\n");
let buf = "";
const out = m => process.stdout.write(JSON.stringify(m) + "\\n");
process.stdin.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) on(JSON.parse(l)); } });
let n = 0; const prompts = {};
function on(m) {
  if (m.method === "initialize") fs.appendFileSync(${JSON.stringify(log)}, "init " + JSON.stringify(m.params.capabilities) + "\\n");
  if (m.method === "initialize") return out({ id: m.id, result: { userAgent: "x" } });
  if (m.method === "thread/start" && process.env.TL_OLD_AGENTS && m.params.config.agents) return out({ id: m.id, error: { message: "invalid type: boolean \`false\`, expected struct AgentRoleToml" } });
  if (m.method === "thread/start") { const id = "t" + (++n); fs.appendFileSync(${JSON.stringify(log)}, "thread " + JSON.stringify(m.params) + "\\n"); return out({ id: m.id, result: { thread: { id }, model: "gpt-test-2" } }); }
  if (m.method === "turn/interrupt") { fs.appendFileSync(${JSON.stringify(log)}, "interrupt\\n"); return out({ id: m.id, result: {} }); }
  if (m.method === "turn/start") {
    const t = m.params.threadId, text = m.params.input[0].text;
    fs.appendFileSync(${JSON.stringify(log)}, "turn " + JSON.stringify(m.params.input.map(i => i.type + (i.path ? (fs.existsSync(i.path) ? ":file:" : ":none:") + i.path : ""))) + "\\n");
    out({ id: m.id, result: { turn: { id: "u" + t, status: "inProgress" } } });
    if (text === "slow") return;
    if (text === "old") return out({ method: "error", params: { threadId: t, turnId: "u" + t, willRetry: true, error: { message: "Reconnecting... 1/5", additionalDetails: "The 'gpt-x' model is not supported when using Codex with a ChatGPT account. model_not_found" } } });
    out({ method: "item/agentMessage/delta", params: { threadId: t, delta: "$x^" } });
    out({ method: "item/agentMessage/delta", params: { threadId: t, delta: "2$" } });
    out({ method: "item/completed", params: { threadId: t, item: { type: "agentMessage", text: "$x^2$" } } });
    out({ method: "thread/tokenUsage/updated", params: { threadId: t, tokenUsage: { last: { inputTokens: 900, cachedInputTokens: 600, outputTokens: 12 } } } });
    out({ method: "turn/completed", params: { threadId: t, turn: { id: "u" + t, status: "completed" } } });
  }
}`);
  const cmd = `${dir}/codex`;
  fs.writeFileSync(cmd, `#!/bin/sh\n[ "$1" = "app-server" ] && exec node ${dir}/server.mjs\nexit 2\n`);
  fs.chmodSync(cmd, 0o755);
  await (async () => {
    const proc = new WarmCodex(cmd, "", 2, () => ["slack"]);
    const parts: string[] = [];
    let used: TokenUsage | null = null;
    const a = await proc.send("hi", t => parts.push(t), 5000, u => { used = u; });
    eq("kept open: answer, streamed as it is written, real tokens", [a, parts, used], ["$x^2$", ["$x^", "$x^2$"], { input: 300, output: 12, cache: 600 }]);
    eq("kept open: the model Codex said it uses", proc.usedModel, "gpt-test-2");
    const b = await proc.send("hi", () => {}, 5000);
    const lines = fs.readFileSync(log, "utf8").trim().split("\n");
    eq("kept open: one process, a fresh conversation for each request", [b, lines.filter(l => l === "start").length, lines.filter(l => l.startsWith("thread")).length], ["$x^2$", 1, 2]);
    const first = JSON.parse(lines.find(l => l.startsWith("thread"))!.slice(7)) as { baseInstructions?: string; config?: { mcp_servers?: Record<string, { enabled: boolean }> } };
    eq("kept open: sent lean, your MCP server off", [first.baseInstructions === CODEX_INSTRUCTIONS, first.config?.mcp_servers?.slack.enabled], [true, false]);
    eq("kept open: may ask for an isolated conversation", lines.find(l => l.startsWith("init")), 'init {"experimentalApi":true}');
    const t0 = Date.now();
    const old = await proc.send("old", () => {}, 5000).then(() => "ok", (e: Error) => e.message);
    eq("kept open: a model the account cannot use stops at once", [old, Date.now() - t0 < 2000], ["MODEL_UNAVAILABLE", true]);
    const slow = await proc.send("slow", () => {}, 300).then(() => "ok", (e: Error) => e.message);
    const c = await proc.send("hi", () => {}, 5000);
    const after = fs.readFileSync(log, "utf8");
    eq("kept open: a slow turn is stopped, the process stays for the next one", [slow, /interrupt/.test(after), c, after.split("\n").filter(l => l === "start").length], ["timeout", true, "$x^2$", 1]);
    // 0.5.1: pictures of a deep request go as files Codex reads itself; a copy made for the request is removed after
    await proc.send("hi", () => {}, 5000, undefined, "high", [{ name: "a.png", mime: "image/png", data: "QUJD" }]);
    const turn = JSON.parse(fs.readFileSync(log, "utf8").trim().split("\n").filter(l => l.startsWith("turn ")).pop()!.slice(5)) as string[];
    await new Promise(r => setTimeout(r, 20));
    eq("kept open: a picture goes along as a file, after the words; its copy is gone when the request is over", [turn.length, turn[0], turn[1].startsWith("localImage:file:"), fs.existsSync(turn[1].slice("localImage:file:".length))], [2, "text", true, false]);
    proc.stop();
    await new Promise(r => setTimeout(r, 100));
    const late = await proc.send("hi", () => {}, 500).then(() => "ok", () => "refused");
    eq("stopped: no more requests through it", late, "refused");
    // Codex up to about 0.140 does not start with agents.enabled: it stays open without that one switch
    process.env.TL_OLD_AGENTS = "1";
    const older = new WarmCodex(cmd, "", 2, () => []);
    eq("kept open, older Codex: answers, without the switch it does not know", [await older.send("hi", () => {}, 5000), await older.send("hi", () => {}, 5000)], ["$x^2$", "$x^2$"]);
    older.stop();
    delete process.env.TL_OLD_AGENTS;
  })();
  fs.rmSync(dir, { recursive: true, force: true });
  g.window = oldWindow;
}
