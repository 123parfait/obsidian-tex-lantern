// Keeps the layers apart (see ARCHITECTURE.md). Runs first in `npm test`; a broken rule fails the tests.
import { readFileSync, readdirSync, statSync } from "fs";
import { dirname, join, relative, resolve, sep } from "path";
import { projectRoot } from "./paths.mjs";

const root = projectRoot(import.meta.url);
const src = join(root, "src");
const walk = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") ? [p] : []; });
const files = walk(src);
const rel = p => relative(src, p).split(sep).join("/");
const NODE = ["child_process", "fs", "os", "path"];
const problems = [];
const MAX_LINES = 300;

/** Which part of src a file belongs to: "core", "features/math", "platform", "main.ts"… */
const area = r => r === "features/index.ts" ? "features-list" : r.startsWith("features/") ? r.split("/").slice(0, 2).join("/") : r.includes("/") ? r.split("/")[0] : r;

// What each part may import (value imports; `import type` is always fine). "packages" = obsidian / @codemirror.
const ALLOWED = {
  platform: ["platform"],
  i18n: ["i18n", "platform"],
  core: ["core"],
  feature: own => [own, "core", "i18n", "platform", "packages"],
  learning: ["learning", "core", "i18n"],
  // The AI request layers, top to bottom: a request comes in (services/task-service.ts), its discussion keeps the
  // answers (discuss/), the context says what goes along (context/), the queue says when it runs (tasks/), and ai/
  // sends it. A layer never reaches up: the queue knows no discussion, the context no editor, the AI no prompt.
  discuss: ["discuss", "core", "i18n"],
  context: ["context", "core", "i18n"],
  tasks: ["tasks", "core", "i18n"],
  ai: ["ai", "platform", "i18n", "packages"],
};
/** Parts that run without Obsidian or CodeMirror (plain tests, phones): no package at all. */
const NO_PACKAGES = ["core", "platform", "i18n", "learning", "tasks", "discuss", "context"];
// services/ may use every part except the app shell (main.ts, commands.ts). These never touch Obsidian,
// so the whole path from text to gray text and the learning can run in plain tests.
const NO_SHELL = ["main.ts", "commands.ts"];
const NO_OBSIDIAN = ["services/suggestion-service.ts", "services/learning-service.ts", "services/ai-health.ts", "services/selection-rewrite.ts"];

for (const f of files) {
  const r = rel(f), a = area(r), full = readFileSync(f, "utf8");
  const text = full.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1"); // without comments
  const isTest = r.endsWith(".test.ts");
  // Small files: one job each. Word lists (data/ folders) and tests may be longer.
  const lines = full.split("\n").length;
  if (lines > MAX_LINES && !isTest && !r.includes("/data/")) problems.push(`${r}: ${lines} lines (keep files under ${MAX_LINES}; split it)`);
  if (/process\.platform/.test(text) && r !== "platform/index.ts") problems.push(`${r}: process.platform is only read in platform/index.ts`);
  if (/\.saveData\(/.test(text) && r !== "main.ts") problems.push(`${r}: save with saveNow() / saveSoon() (only main.ts calls saveData)`);
  if (/\brequire\(/.test(text) && r !== "platform/node.ts") problems.push(`${r}: use node.cp()/node.fs()… from platform/node.ts instead of require()`);
  for (const m of text.matchAll(/^\s*(?:import|export)\s+(type\s+)?(?:[^"';]*?\s+from\s+)?["']([^"']+)["']/gm)) {
    const typeOnly = !!m[1], spec = m[2];
    if (NODE.includes(spec)) { if (!typeOnly) problems.push(`${r}: imports "${spec}" at the top (phones have no Node; use platform/node.ts)`); continue; }
    // Nobody imports the app shell, not even its types: use the small PluginContext interface (src/plugin-context.ts)
    if (spec.startsWith(".") && rel(resolve(dirname(f), spec)).replace(/\.ts$/, "") === "main") { problems.push(`${r}: imports main.ts (use PluginContext from plugin-context.ts)`); continue; }
    if (typeOnly || isTest) continue;
    if (spec === "obsidian" && NO_OBSIDIAN.includes(r)) problems.push(`${r}: may not import obsidian (keep it testable)`);
    let target;
    if (spec.startsWith(".")) {
      const t = rel(resolve(dirname(f), spec));
      if (t.startsWith("..")) continue; // outside src (tests)
      target = area(t);
    } else target = "packages";
    // The discussions kept on this device are read and written in one place only, which decides what may be kept
    // (never sent: no prompt is built there)
    if (spec.startsWith(".") && rel(resolve(dirname(f), spec)).replace(/\.ts$/, "") === "discuss/history" && !["services/task-history.ts", "discuss/history.ts"].includes(r))
      problems.push(`${r}: only services/task-history.ts may use discuss/history.ts`);
    if (a === "services" && NO_SHELL.includes(target)) { problems.push(`${r}: services may not import ${target}`); continue; }
    const allowed = a.startsWith("features/") ? ALLOWED.feature(a) : ALLOWED[a];
    if (allowed && !allowed.includes(target) && !(target === "packages" && !NO_PACKAGES.includes(a)))
      problems.push(`${r}: ${a} may not import ${target} ("${spec}")`);
  }
}

// Every feature folder: registered in features/index.ts and has a test that tests/run.ts runs
const index = readFileSync(join(src, "features", "index.ts"), "utf8");
const runner = readFileSync(join(root, "tests", "run.ts"), "utf8");
for (const name of readdirSync(join(src, "features")).filter(n => statSync(join(src, "features", n)).isDirectory())) {
  if (!index.includes(`"./${name}"`)) problems.push(`features/${name}: not registered in features/index.ts`);
  if (!files.some(f => rel(f) === `features/${name}/${name}.test.ts`)) problems.push(`features/${name}: needs ${name}.test.ts`);
  else if (!runner.includes(`features/${name}/${name}.test`)) problems.push(`features/${name}: ${name}.test.ts is not imported in tests/run.ts`);
}

if (problems.length) { console.log("Structure problems:\n  " + problems.join("\n  ")); process.exit(1); }
console.log(`✓ structure: ${files.length} files follow the layer rules`);
