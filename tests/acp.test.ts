// 0.5.2 P5: command-line AIs over the Agent Client Protocol (src/ai/cli/acp-client.ts), against a stand-in program that
// speaks the same JSON-RPC lines. Checked: TeX Lantern offers the program nothing (no files, no terminal, no tool
// servers, every permission refused), it starts in an empty folder of its own, only the answer is kept (not its
// thinking), sign-in problems and pictures it cannot take are told apart, and cancelling stops the turn.
import { createRequire } from "module";
import { eq } from "./harness";
import { ACP_CLIENT, AcpAgent, acpError, answerRequest, splitCommand } from "../src/ai/cli/acp-client";
import { ACP_AGENTS, acp } from "../src/ai/providers/acp";
import { getProvider } from "../src/ai/providers";

eq("acp: a permission is always refused; anything else it asks of TeX Lantern is not supported", [answerRequest("session/request_permission"), answerRequest("fs/read_text_file").error?.code, answerRequest("terminal/create").error?.code], [{ result: { outcome: { outcome: "cancelled" } } }, -32601, -32601]);
eq("acp: TeX Lantern says it can read, write and run nothing", ACP_CLIENT, { fs: { readTextFile: false, writeTextFile: false }, terminal: false });
eq("acp: sign-in problems are told apart", [acpError({ code: -32000, message: "Authentication required" }).message, acpError({ message: "boom" }).message], ["NOT_SIGNED_IN", "boom"]);
eq("acp: launch lines, quoted paths stay whole", [splitCommand("gemini --acp"), splitCommand('"C:\\Program Files\\x\\qwen.cmd" --acp')], [{ exe: "gemini", args: ["--acp"] }, { exe: "C:\\Program Files\\x\\qwen.cmd", args: ["--acp"] }]);
eq("acp: offered by name, Copilot among them", ACP_AGENTS.map(a => a.id).includes("copilot") && ACP_AGENTS.every(a => a.install && a.exe), true);
eq("acp: a computer-only backend (no phone)", [acp.http, typeof getProvider], [undefined, "function"]);

if (process.platform !== "win32") {
  const g = globalThis as unknown as { window?: unknown };
  const oldWindow = g.window;
  g.window = { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (id: number) => clearTimeout(id), setInterval: () => 0, clearInterval: () => {}, require: createRequire(import.meta.url) };
  const fs = createRequire(import.meta.url)("fs") as typeof import("fs");
  const os = createRequire(import.meta.url)("os") as typeof import("os");
  const dir = fs.mkdtempSync(os.tmpdir() + "/tl-acp-");
  const log = `${dir}/log.txt`;
  // The stand-in: asks for a permission and a file first, thinks aloud, then answers in two pieces
  fs.writeFileSync(`${dir}/agent.mjs`, `
import fs from "fs";
const L = s => fs.appendFileSync(${JSON.stringify(log)}, s + "\\n");
L("cwd " + process.cwd() + " files " + fs.readdirSync(process.cwd()).length);
let buf = "", n = 0, ask = 1000; const wait = {};
const out = m => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\\n");
process.stdin.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) on(JSON.parse(l)); } });
function on(m) {
  if (m.id !== undefined && !m.method) { L("reply " + JSON.stringify(m.result ?? m.error)); const w = wait[m.id]; delete wait[m.id]; return w && w(); }
  if (m.method === "initialize") { L("init " + JSON.stringify(m.params.clientCapabilities)); return out({ id: m.id, result: { protocolVersion: 1, agentCapabilities: { promptCapabilities: { image: false } } } }); }
  if (m.method === "session/new") { L("new " + JSON.stringify(m.params.mcpServers)); return out({ id: m.id, result: { sessionId: "s" + (++n) } }); }
  if (m.method === "session/cancel") { L("cancel " + m.params.sessionId); return; }
  if (m.method === "session/prompt") {
    const s = m.params.sessionId, text = m.params.prompt[0].text, up = u => out({ method: "session/update", params: { sessionId: s, update: u } });
    if (text === "auth") return out({ id: m.id, error: { code: -32000, message: "Authentication required" } });
    if (text === "slow") return;
    const id1 = ++ask, id2 = ++ask;
    wait[id1] = () => { out({ id: id2, method: "fs/read_text_file", params: { sessionId: s, path: "/etc/passwd" } }); };
    wait[id2] = () => { up({ sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "secret thinking" } }); up({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "$x" } }); up({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "^2$" } }); out({ id: m.id, result: { stopReason: "end_turn" } }); };
    out({ id: id1, method: "session/request_permission", params: { sessionId: s, toolCall: { title: "write file" }, options: [{ optionId: "allow", kind: "allow_once", name: "Allow" }] } });
  }
}
`);
  await (async () => {
    const proc = new AcpAgent(process.execPath, [`${dir}/agent.mjs`]);
    const parts: string[] = [];
    const a = await proc.send("hi", t => parts.push(t), 5000);
    const lines = fs.readFileSync(log, "utf8");
    eq("acp: the answer, streamed; its thinking is not part of it", [a, parts], ["$x^2$", ["$x", "$x^2$"]]);
    eq("acp: it was told TeX Lantern can do nothing, and got no tool servers", [lines.includes('init {"fs":{"readTextFile":false,"writeTextFile":false},"terminal":false}'), lines.includes("new []")], [true, true]);
    eq("acp: its permission request was refused, its file request too", [lines.includes('reply {"outcome":{"outcome":"cancelled"}}'), lines.includes('reply {"code":-32601')], [true, true]);
    eq("acp: it starts in an empty folder of its own (not your vault)", /cwd \S*tex-lantern-acp-\S+ files 0/.test(lines), true);
    eq("acp: one process, a fresh session each request", [await proc.send("hi", () => {}, 5000), (fs.readFileSync(log, "utf8").match(/^cwd /gm) ?? []).length, (fs.readFileSync(log, "utf8").match(/^new /gm) ?? []).length], ["$x^2$", 1, 2]);
    eq("acp: not signed in → said so", await proc.send("auth", () => {}, 5000).then(() => "ok", (e: Error) => e.message), "NOT_SIGNED_IN");
    eq("acp: pictures it cannot take → said so before anything is sent", await proc.send("hi", () => {}, 5000, undefined, "high", [{ name: "a.png", mime: "image/png", data: "QUJD" }]).then(() => "ok", (e: Error) => e.message), "NO_IMAGES");
    const slow = proc.send("slow", () => {}, 5000).then(() => "ok", (e: Error) => e.message);
    await new Promise(r => setTimeout(r, 200));
    proc.cancel();
    const after = await slow;
    await new Promise(r => setTimeout(r, 200));
    eq("acp: cancelled → the program is told to stop that turn; the process stays", [after, /^cancel s\d+/m.test(fs.readFileSync(log, "utf8")), await proc.send("hi", () => {}, 5000)], ["cancelled", true, "$x^2$"]);
    proc.stop();
  })();
  g.window = oldWindow;
}
