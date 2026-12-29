// The browser tests: npm run test:ui  (all of them), or  npm run test:ui -- review talk-tab  (some), or with variants:
// npm run test:ui -- review en dark.  TL_SHOTS=1 also saves pictures in tests/ui/.out/shots.
// Every file in cases/ is a case; its line "// variants: zh en dark phone" says how it is run (none = zh). Each case has
// a Chrome of its own. Cases that fail while others run are run once more alone, and said so when that helped.
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const HERE = fileURLToPath(new URL(".", import.meta.url)), OUT = join(HERE, ".out"), ROOT = join(HERE, "../..");
const VARIANTS = ["zh", "en", "dark", "phone"];

async function pages() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT);
  const files = readdirSync(join(HERE, "pages")), names = files.filter(f => f.endsWith(".html")).map(f => f.slice(0, -5));
  await build({ entryPoints: names.map(n => join(HERE, "pages", n + ".ts")), bundle: true, outdir: OUT, loader: { ".png": "dataurl", ".svg": "text" },
    alias: { obsidian: join(HERE, "pages/obsidian-page.ts") }, logLevel: "error" });
  for (const f of files) if (!f.endsWith(".ts")) cpSync(join(HERE, "pages", f), join(OUT, f));
  cpSync(join(ROOT, "styles.css"), join(OUT, "styles.css"));
  cpSync(join(ROOT, "node_modules/katex/dist"), join(OUT, "katex"), { recursive: true });
  cpSync(join(ROOT, "node_modules/mathjax/es5"), join(OUT, "mathjax"), { recursive: true });
}

function cases(args) {
  const only = args.filter(a => !VARIANTS.includes(a)), how = args.filter(a => VARIANTS.includes(a)), all = [];
  for (const f of readdirSync(join(HERE, "cases")).sort()) {
    const name = f.replace(/\.mjs$/, "");
    if (only.length && !only.includes(name)) continue;
    const line = /^\/\/ variants: (.+)$/m.exec(readFileSync(join(HERE, "cases", f), "utf8"));
    for (const v of (line?.[1] ?? "zh").trim().split(/\s+/)) if (!how.length || how.includes(v)) all.push({ name, v });
  }
  return all;
}

const run = c => new Promise(done => {
  const t = Date.now(), p = spawn(process.execPath, [join(HERE, "cases", c.name + ".mjs"), c.v], { stdio: ["ignore", "pipe", "pipe"] });
  let text = "";
  const timer = setTimeout(() => { text += "\n✗ took longer than 3 minutes"; p.kill(); }, 180000);
  for (const s of [p.stdout, p.stderr]) s.on("data", d => { text += d; });
  p.on("close", code => { clearTimeout(timer); done({ ...c, ok: code === 0, text, s: (Date.now() - t) / 1000 }); });
});
const say = (r, more = "") => {
  console.log(`${r.ok ? "✓" : "✗"} ${r.name} (${r.v})  ${/\d+ passed, \d+ failed/.exec(r.text)?.[0] ?? "did not finish"}  ${r.s.toFixed(0)} s${more}`);
  if (!r.ok) console.log(r.text.split("\n").filter(l => !l.startsWith("✓")).join("\n"));
};

await pages();
const todo = cases(process.argv.slice(2)), again = [], total = todo.length;
if (!total) { console.error("No such case. In cases/: " + readdirSync(join(HERE, "cases")).join(", ")); process.exit(1); }
const jobs = Number(process.env.TL_JOBS) || Math.max(1, Math.min(4, availableParallelism() - 1));
await Promise.all(Array.from({ length: jobs }, async () => { for (let c = todo.shift(); c; c = todo.shift()) { const r = await run(c); say(r); if (!r.ok) again.push(c); } }));
let bad = 0;
if (again.length) console.log("\nOnce more, alone:");
for (const c of again) { const r = await run(c); say(r, r.ok ? "  (failed only while others ran)" : ""); if (!r.ok) bad++; }
console.log(`\n${total - bad} of ${total} browser cases passed`);
process.exit(bad ? 1 : 0);
