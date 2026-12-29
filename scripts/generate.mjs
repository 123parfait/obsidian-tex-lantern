// Files made from folders, so that a new part of the plugin only needs its own files (two people adding two things
// never edit the same list). npm test, npm run build and npm run test:ui run this first; CI runs it with --check.
// styles.css goes into the release only, like main.js: it is not kept in git, so --check has nothing to compare.
//   styles.css            all of src/styles/*.css, in the order of their names (a later file wins over an earlier one)
//   src/features/list.ts  every folder in src/features (its index.ts exports the Feature, named like the folder)
// Nothing is looked up while the plugin runs: what is in the folders is written into the code here, before the build.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), read = f => readFileSync(join(root, f), "utf8").replace(/\r\n/g, "\n");

export function styles() {
  const files = readdirSync(join(root, "src/styles")).filter(f => f.endsWith(".css")).sort();
  return "/* Made from src/styles by scripts/generate.mjs: change it there */\n" + files.map(f => read("src/styles/" + f).trim() + "\n").join("\n");
}

export function features() {
  const names = readdirSync(join(root, "src/features"), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();
  const word = n => n.replace(/-(\w)/g, (_, c) => c.toUpperCase());
  return "// Made from the folders here by scripts/generate.mjs: nothing to edit. A feature says itself when it is asked (`order`).\n" +
    names.map(n => `import { ${word(n)} } from "./${n}";\n`).join("") + `\nexport const FOUND = [${names.map(word).join(", ")}];\n`;
}

const check = process.argv.includes("--check");
let stale = false;
for (const [file, text] of [["styles.css", styles()], ["src/features/list.ts", features()]]) {
  if (existsSync(join(root, file)) && read(file) === text) continue;
  if (check && file !== "styles.css") { stale = true; console.error(`${file} is not up to date: run npm run generate and commit it`); } else { writeFileSync(join(root, file), text); console.log("written: " + file); }
}
if (stale) process.exit(1);
