// Keeps the layers apart (see ARCHITECTURE.md). Runs first in `npm test`; a broken rule fails the tests.
import { readFileSync, readdirSync, statSync } from "fs";
import { dirname, join, relative, resolve, sep } from "path";
import ts from "typescript";
import { projectRoot } from "./paths.mjs";

const root = projectRoot(import.meta.url);
const src = join(root, "src");
const walk = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") ? [p] : []; });
const files = walk(src);
const rel = p => relative(src, p).split(sep).join("/");
const NODE = ["child_process", "fs", "os", "path"];
const problems = [];
const MAX_LINES = 300;
// A long line counts as more than one (code review 12-22: long lines got round the 300-line rule): every started 120
// characters is a line. A function is at most MAX_FUNCTION lines; the tables of rules (features/*/rules.ts) are data.
const WIDTH = 120, MAX_FUNCTION = 80;
const weight = text => text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / WIDTH)), 0);
function longFunctions(file, text) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true), out = [];
  const visit = node => {
    if (ts.isFunctionLike(node) && node.body) {
      const a = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line, b = sf.getLineAndCharacterOfPosition(node.end).line;
      const name = node.name?.getText(sf) ?? (node.parent && "name" in node.parent && node.parent.name ? node.parent.name.getText(sf) : "(anonymous)");
      if (b - a + 1 > MAX_FUNCTION) out.push({ name, line: a + 1, lines: b - a + 1 });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** Which part of src a file belongs to: "core", "features/math", "platform", "main.ts"… */
const area = r => r === "features/index.ts" || r === "features/list.ts" ? "features-list" : r.startsWith("features/") ? r.split("/").slice(0, 2).join("/") : r.includes("/") ? r.split("/")[0] : r;

// What each part may import (value imports; `import type` is always fine). "packages" = obsidian / @codemirror.
const ALLOWED = {
  platform: ["platform"],
  i18n: ["i18n", "platform"],
  core: ["core"],
  feature: own => [own, "core", "i18n", "platform", "packages"],
  // Extras stand on their own: the rest only registers them (main.ts) and shows their switch (settings/)
  extras: ["extras", "i18n", "platform", "packages"],
  learning: ["learning", "core", "i18n"],
  // The AI request layers, top to bottom: a request comes in (services/task-service.ts), its discussion keeps the
  // answers (discuss/), the context says what goes along (context/), the queue says when it runs (tasks/), and ai/
  // sends it. A layer never reaches up: the queue knows no discussion, the context no editor, the AI no prompt.
  discuss: ["discuss", "core", "i18n"],
  context: ["context", "core", "i18n"],
  tasks: ["tasks", "core", "i18n"],
  ai: ["ai", "platform", "i18n", "packages"],
  // 整理资料: what is read of a PDF, asked, checked and written on its card. Pure; services/papers.ts does the rest.
  papers: ["papers", "core", "i18n", "context"],
};
/** Parts that run without Obsidian or CodeMirror (plain tests, phones): no package at all. */
const NO_PACKAGES = ["core", "platform", "i18n", "learning", "tasks", "discuss", "context", "papers"];
// services/ may use every part except the app shell (main.ts, commands.ts). These never touch Obsidian,
// so the whole path from text to gray text and the learning can run in plain tests.
const NO_SHELL = ["main.ts", "commands.ts"];
const NO_OBSIDIAN = ["services/suggestion-service.ts", "services/learning-service.ts", "ai/health.ts", "services/selection-rewrite.ts"];

for (const f of files) {
  const r = rel(f), a = area(r), full = readFileSync(f, "utf8");
  const text = full.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1"); // without comments
  const isTest = r.endsWith(".test.ts");
  // Small files: one job each. Word lists (data/ folders) and tests may be longer.
  const lines = weight(full);
  if (lines > MAX_LINES && !isTest && !r.includes("/data/")) problems.push(`${r}: ${lines} lines, long lines counted per ${WIDTH} characters (keep files under ${MAX_LINES}; split it)`);
  if (!isTest && !r.includes("/data/") && !/^features\/[^/]+\/rules\.ts$/.test(r))
    for (const fn of longFunctions(f, full)) problems.push(`${r}:${fn.line}: function ${fn.name} has ${fn.lines} lines (at most ${MAX_FUNCTION}; split it)`);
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
    // The editor and the windows sit below the services (code review 12-22): the services hand them what they need
    // (a host object, a function), so a change in a service never reaches into the editor's files. Types are fine.
    if ((a === "editor" || a === "ui") && target === "services") { problems.push(`${r}: ${a} may not import services ("${spec}"; take it as a parameter or host)`); continue; }
    const allowed = a.startsWith("features/") ? ALLOWED.feature(a) : ALLOWED[a];
    if (allowed && !allowed.includes(target) && !(target === "packages" && !NO_PACKAGES.includes(a)))
      problems.push(`${r}: ${a} may not import ${target} ("${spec}")`);
  }
}

// Every feature folder has a test named like it (features/list.ts and the test run are made from the folders)
for (const name of readdirSync(join(src, "features")).filter(n => statSync(join(src, "features", n)).isDirectory())) {
  if (!files.some(f => rel(f) === `features/${name}/${name}.test.ts`)) problems.push(`features/${name}: needs ${name}.test.ts`);
}

if (problems.length) { console.log("Structure problems:\n  " + problems.join("\n  ")); process.exit(1); }
console.log(`✓ structure: ${files.length} files follow the layer rules`);
