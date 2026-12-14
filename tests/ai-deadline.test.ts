// AI requests always end (user report, 0.4.3 with Codex: ";;" stayed on "AI is writing…" for over a minute, then a
// corner notice "timeout 40s"). One time limit for the whole request; an old Codex that cannot use its model is
// stopped at once instead of retrying for ~45 s; Codex starts lean (no MCP servers of yours, light thinking) and steps
// down when a version refuses a flag; "AI is writing…" never fades like a tip. Real processes: fake programs (Linux/Mac).
import { createRequire } from "module";
import { eq } from "./harness";
import { MODEL_UNAVAILABLE, modelProblem, runOnce } from "../src/ai/cli/process";
import { codex } from "../src/ai/providers/codex";
import { AiClient } from "../src/ai/client";
import { migrateSettings } from "../src/settings/settings";
import { fakeApp } from "./fake-app";
import type { Suggestion } from "../src/core/types";

const OLD_CODEX = `ERROR: {"type":"error","status":400,"error":{"type":"invalid_request_error","message":"The 'gpt-6.3-astra' model is not supported when using Codex with a ChatGPT account.","code":"model_not_found","subreason":"model_not_in_accessible_catalog"}}`;
eq("model problem: the old Codex error", modelProblem(OLD_CODEX), true);
eq("model problem: Claude Code's wording", modelProblem("There's an issue with the selected model (claude-x). It may not exist or you may not have access to it."), true);
eq("model problem: an answer about models is not one", modelProblem("$$\\mathbf{v} = \\mathbf{M}\\mathbf{x}$$ (state-space model)"), false);

// "AI is writing…" is not a tip: it never fades, however often it was seen
{
  const app = fakeApp();
  const wait: Suggestion = { id: "ai-wait", from: 0, pos: 0, insert: "", hint: "✨ AI 在写…（Esc 取消）", replace: false, math: false };
  app.settings.learned["ai-wait"] = 999;
  eq("ai-wait: still shown after being seen many times", app.service.shown(wait).hint, wait.hint);
}

const g = globalThis as unknown as { window?: unknown };
const oldWindow = g.window;
g.window = { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (id: number) => clearTimeout(id), setInterval: () => 0, clearInterval: () => {}, require: createRequire(import.meta.url) };

await (async () => {
  // The whole request has one time limit, whatever the program does
  {
    const s = Object.assign(migrateSettings(null), { aiBackend: "codex" });
    const client = new AiClient(() => s);
    const real = codex.ask.bind(codex);
    codex.ask = () => new Promise<string>(() => { /* never answers */ });
    const t0 = Date.now();
    const err = await client.ask("hi", { timeoutMs: 150 }).then(() => "answered", (e: Error) => e.message);
    codex.ask = real;
    eq("deadline: a request that never ends stops at its time limit", [err, Date.now() - t0 < 1500], ["timeout", true]);
  }
  if (process.platform === "win32") return; // the fake programs below are shell scripts
  const fs = createRequire(import.meta.url)("fs") as typeof import("fs");
  const os = createRequire(import.meta.url)("os") as typeof import("os");
  const dir = fs.mkdtempSync(os.tmpdir() + "/tl-codex-");
  // These stand for Codex versions that cannot stay open: "app-server" fails, so each request is one `codex exec`
  const script = (name: string, body: string) => { const p = `${dir}/${name}`; fs.writeFileSync(p, `#!/bin/sh\n[ "$1" = "app-server" ] && exit 2\n` + body); fs.chmodSync(p, 0o755); return p; };
  // Writes the answer to the -o file like Codex does
  const answer = `out=""; prev=""; for a in "$@"; do [ "$prev" = "-o" ] && out="$a"; prev="$a"; done; cat > /dev/null; printf '%s' "$ANSWER" > "$out"`;

  // An old Codex: prints the model error and keeps retrying. Stopped at once, not after the time limit
  {
    const old = script("old", `cat > /dev/null; echo '${OLD_CODEX.replace(/'/g, "")}' 1>&2; sleep 30`);
    const t0 = Date.now();
    const err = await runOnce({ backend: "codex", command: old, model: "", prompt: "hi", timeoutMs: 20000 }).then(() => "ok", (e: Error) => e.message);
    eq("old codex: stopped at once with MODEL_UNAVAILABLE", [err, Date.now() - t0 < 5000], [MODEL_UNAVAILABLE, true]);
  }
  // Too slow: stopped at the deadline, a retry gets only the time left
  {
    const slow = script("slow", "cat > /dev/null; sleep 30");
    const t0 = Date.now();
    const err = await runOnce({ backend: "codex", command: slow, model: "", prompt: "hi", timeoutMs: 20000, deadline: Date.now() + 300 }).then(() => "ok", (e: Error) => e.message);
    eq("slow: stopped at the deadline", [err, Date.now() - t0 < 3000], ["timeout", true]);
  }
  // Lean start: no user config, nothing saved, light thinking; a version that refuses the flag steps down once
  {
    const log = `${dir}/args.log`;
    const picky = script("picky", `echo "$@" >> "${log}"; case "$*" in *--ignore-user-config*) cat > /dev/null; echo "error: unexpected argument '--ignore-user-config' found" 1>&2; exit 2;; esac; ${answer}`);
    process.env.ANSWER = "$x^2$";
    let retries = 0;
    const reply = await codex.ask({ command: picky, model: "", prompt: "hi", timeoutMs: 10000, onRetry: () => retries++ });
    const calls = fs.readFileSync(log, "utf8").trim().split("\n");
    eq("lean: first start without your config, light thinking, short instructions, no unused tools", [/--ignore-user-config/.test(calls[0]), /model_reasoning_effort=low/.test(calls[0]), /--ephemeral/.test(calls[0]), /model_instructions_file=/.test(calls[0]), /features\.multi_agent=false/.test(calls[0])], [true, true, true, true, true]);
    eq("lean: refused → one step plainer, then answers", [reply, retries >= 1, calls.length, /--ignore-user-config/.test(calls[1]), /model_reasoning_effort=low/.test(calls[1])], ["$x^2$", true, 2, false, true]);
    await codex.ask({ command: picky, model: "", prompt: "hi", timeoutMs: 10000 });
    eq("lean: remembered, the refused flag is not tried again", fs.readFileSync(log, "utf8").trim().split("\n").length, 3);
  }
  // The Check button: plain output, and the model Codex says it used
  {
    const told = script("told", `echo "model: gpt-test-1" 1>&2; ${answer}`);
    process.env.ANSWER = "OK";
    let model = "";
    const reply = await codex.ask({ command: told, model: "", prompt: "hi", timeoutMs: 10000, check: true, onModel: m => { model = m; } });
    eq("check: the model Codex really used", [reply, model], ["OK", "gpt-test-1"]);
  }
  fs.rmSync(dir, { recursive: true, force: true });
})();
g.window = oldWindow;
