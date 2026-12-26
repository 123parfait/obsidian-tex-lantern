// Starting the AI programs (code review 12-22): no shell in between when it can be helped, and nothing a shell would
// act on gets through when one is needed (a Windows .cmd)
import { createRequire } from "module";
import { tmpdir } from "os";
import { eq } from "./harness";
import { cmdQuote, launchDirect, pathPlan, windowsPlan } from "../src/platform/launch";
import { troubles } from "../src/platform/trouble";
import { MODEL_NAME } from "../src/ai/provider";
import { forDevice } from "../src/settings/device";
import { DEFAULTS } from "../src/settings/settings";

{
  eq("cmd quote: plain", cmdQuote("--model"), '"--model"');
  eq("cmd quote: spaces and brackets stay inside the quotes", cmdQuote("C:\\Program Files (x86)\\x.txt"), '"C:\\Program Files (x86)\\x.txt"');
  eq("cmd quote: & and | inside quotes are plain text", cmdQuote("a&b|c"), '"a&b|c"');
  eq("cmd quote: a quote is passed as \\\"", cmdQuote('file="C:\\a b\\x.md"'), '"file=\\"C:\\a b\\x.md\\""');
  eq("cmd quote: a backslash at the end is doubled (else it would eat the closing quote)", cmdQuote("C:\\dir\\"), '"C:\\dir\\\\"');
  eq("cmd quote: empty", cmdQuote(""), '""');
  eq("cmd quote: % ! and line breaks are refused", [cmdQuote("%PATH%"), cmdQuote("a!b"), cmdQuote("a\nb")], [null, null, null]);
  eq("cmd quote: & next to a quote is refused", cmdQuote('a"&calc'), null);
  eq("cmd quote: an odd number of quotes is refused (the next argument would lose its own)", [cmdQuote('a"b'), cmdQuote('"""'), cmdQuote('"ab"')], [null, null, '"\\"ab\\""']);
  eq("windows: so a later & never gets outside the quotes", windowsPlan("C:\\x\\codex.cmd", ["-m", 'a"b', "c & calc.exe"], [], () => true), null);
  eq("full path to a .cmd: folder with a space or & stays quoted", pathPlan("C:\\Users\\a & b\\codex.CMD", ["--version"]), { file: '"C:\\Users\\a & b\\codex.CMD"', args: ['"--version"'], shell: true });
  eq("full path to a .cmd in a folder named with %: not started", pathPlan("C:\\%x%\\codex.cmd", ["--version"]), null);
  eq("full path to anything else: no shell", pathPlan("/usr/bin/codex", ["a b"]), { file: "/usr/bin/codex", args: ["a b"], shell: false });
}

{
  const files = new Set(["C:\\Users\\a\\.local\\bin\\claude.exe", "C:\\Users\\a\\AppData\\Roaming\\npm\\codex.cmd"]);
  const dirs = ["C:\\Users\\a\\.local\\bin", "C:\\Users\\a\\AppData\\Roaming\\npm\\"];
  const plan = (c: string, a: string[]) => windowsPlan(c, a, dirs, p => files.has(p));
  eq("windows: claude.exe starts directly, arguments as they are", plan("claude", ["--model", "a b;c"]),
    { file: "C:\\Users\\a\\.local\\bin\\claude.exe", args: ["--model", "a b;c"], shell: false });
  eq("windows: codex.cmd goes through cmd.exe, every part quoted", plan("codex", ["exec", "-"]),
    { file: '"C:\\Users\\a\\AppData\\Roaming\\npm\\codex.cmd"', args: ['"exec"', '"-"'], shell: true });
  eq("windows: through cmd.exe, an argument it would act on stops the start", plan("codex", ["-m", "x%PATH%"]), null);
  eq("windows: a full path to an .exe", plan("D:\\tools\\claude.exe", ["-p"]), { file: "D:\\tools\\claude.exe", args: ["-p"], shell: false });
  eq("windows: not found = cmd.exe, which says it is missing", plan("nothere", []), { file: '"nothere"', args: [], shell: true });
}

{
  eq("model names: usual ones are fine", ["gpt-5.2", "qwen2.5:7b", "meta-llama/Llama-3.1-8B", "claude-opus-5-5", "x@y+z", ""].every(m => MODEL_NAME.test(m)), true);
  eq("model names: shell characters are not", ["a;b", "a b", "$(x)", "a&b", "`x`", 'a"b', "--help", "-p"].some(m => MODEL_NAME.test(m)), false);
  const s = forDevice({ ...structuredClone(DEFAULTS), aiModel: "gpt;rm -rf", aiModelDeep: "ok-1" }, false, () => true);
  eq("model names: a changed settings file with a bad name falls back to the default model", [s.aiModel, s.aiModelDeep], ["", "ok-1"]);
}

await (async () => {
  // A program that is gone while we still write to it: the failed write is noted, never thrown (it stopped the tests once)
  const g = globalThis as { window?: object }, had = g.window;
  g.window = { ...(had ?? {}), require: createRequire(import.meta.url) };
  const child = launchDirect("sh", ["-c", "exec 0<&-; sleep 0.3"], { cwd: tmpdir(), env: process.env }); // closes its input
  await new Promise(r => setTimeout(r, 100));
  child.stdin?.write("x".repeat(1 << 20));
  await new Promise(r => child.on("exit", r));
  g.window = had;
  eq("writing to a program that exited: noted, not thrown", troubles().some(t => t.where === "stdin"), true);
})();
