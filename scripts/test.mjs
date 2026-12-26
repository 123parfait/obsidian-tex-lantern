// npm test: every *.test.ts in tests/ and next to the code in src/ (no Obsidian needed). Nothing to register: a new
// file is found by its name.  npm test -- review lamps  runs only the files whose name has one of these words.
// Each file runs in a process of its own, so no test depends on what another one left behind; a few run at a time.
// perf.test.ts is left out: a busy machine would fail it (npm run test:perf).
import { spawn } from "node:child_process";
import { readdirSync, rmSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { projectRoot } from "./paths.mjs";

const root = projectRoot(import.meta.url), out = join(root, "tests/.run"), perf = process.argv.includes("--perf"), words = perf ? ["/perf.test"] : process.argv.slice(2);
if (perf) process.env.TL_PERF = "1"; // a miss fails
const under = dir => readdirSync(join(root, dir), { recursive: true }).map(f => `${dir}/${f.replace(/\\/g, "/")}`).filter(f => f.endsWith(".test.ts"));
const files = [...under("src").sort(), ...under("tests").sort()].filter(f => (words.length ? words.some(w => f.includes(w)) : !f.endsWith("/perf.test.ts")));
if (!files.length) { console.error("No test file has that in its name"); process.exit(1); }

rmSync(out, { recursive: true, force: true });
await build({
  entryPoints: [join(root, "tests/harness.ts"), ...files.map(f => join(root, f))], outbase: root, outdir: out, outExtension: { ".js": ".mjs" },
  bundle: true, splitting: true, platform: "node", format: "esm", logLevel: "error",
  alias: { obsidian: join(root, "tests/obsidian-stub.ts") }, loader: { ".png": "dataurl", ".svg": "text" },
});

const at = f => pathToFileURL(join(out, f.replace(/\.ts$/, ".mjs"))).href;
const run = f => new Promise(done => {
  const p = spawn(process.execPath, ["--input-type=module", "-e", `await import(${JSON.stringify(at(f))}); (await import(${JSON.stringify(at("tests/harness.ts"))})).finish();`], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  let text = "";
  for (const s of [p.stdout, p.stderr]) s.on("data", d => { text += d; });
  p.on("close", code => done({ f, code, text }));
});

let passed = 0, failed = 0, slow = 0;
const todo = [...files], broken = [];
await Promise.all(Array.from({ length: Math.max(1, Math.min(8, availableParallelism())) }, async () => {
  for (let f = todo.shift(); f; f = todo.shift()) {
    const r = await run(f), count = /\n(?:(\d+) failed, |all )(\d+) passed\n/.exec(r.text);
    passed += Number(count?.[2] ?? 0); failed += Number(count?.[1] ?? 0); slow += Number(/⏱ (\d+) timing checks were slower/.exec(r.text)?.[1] ?? 0);
    if (r.code || words.length) console.log(`\n${f}\n${r.text.trimEnd()}`);
    if (!count || r.code) broken.push(f + (count ? "" : " (stopped half-way)"));
  }
}));
if (slow) console.log(`⏱ ${slow} timing checks were slower than their limit (npm run test:perf checks them)`);
console.log(broken.length ? `\n${failed} failed, ${passed} passed. Look at:\n  ${broken.join("\n  ")}` : `\nall ${passed} passed (${files.length} files)`);
process.exit(broken.length ? 1 : 0);
