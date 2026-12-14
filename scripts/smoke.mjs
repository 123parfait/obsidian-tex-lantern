// After `npm run build`: load main.js the way Obsidian does, once like a desktop and once like a phone
// (no Node modules, no process). Catches anything that touches child_process / fs / os / path at load time.
import { readFileSync } from "fs";
import vm from "vm";

const code = readFileSync(new URL("../main.js", import.meta.url), "utf8");
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === "prototype" ? {} : stub()), apply: () => stub(), construct: () => stub() });
const fakeObsidian = new Proxy({}, { get: (_t, k) => (k === "Plugin" ? class {} : stub()) });

function load(mobile) {
  const requireFn = id => {
    if (id === "obsidian" || id.startsWith("@codemirror/")) return fakeObsidian;
    if (mobile) throw new Error(`loaded "${id}" at start-up (not available on phones)`);
    return { child_process: {}, fs: {}, os: {}, path: {} }[id] ?? {};
  };
  const module = { exports: {} };
  const ctx = { module, exports: module.exports, require: requireFn, console, window: {}, document: {}, navigator: { language: "en" }, setTimeout, clearTimeout };
  if (!mobile) ctx.process = { platform: "win32", env: {} };
  vm.runInNewContext(code, ctx, { filename: "main.js" });
  const P = module.exports.default ?? module.exports;
  if (typeof P !== "function") throw new Error("main.js does not export the plugin class");
}

let bad = 0;
for (const [name, mobile] of [["desktop", false], ["mobile", true]]) {
  try { load(mobile); console.log(`✓ main.js loads on ${name}`); } catch (e) { bad++; console.log(`✗ main.js on ${name}: ${e.message}`); }
}
if (bad) process.exit(1);
