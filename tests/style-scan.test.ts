// The community directory scans src/styles after every release and lowers the plugin's rating for each of these
// (rules: github.com/obsidianmd/obsidian-workflows, src/lint.ts).
import { readFileSync, readdirSync } from "fs";
import { eq } from "./harness";

const WARNED: Record<string, RegExp> = {
  "!important": /!important/, ":has()": /:has\(/, "display: contents": /display:\s*contents/, "break-inside (page-break-inside does it)": /[\s;{]break-inside:/,
  "mjx-container (.MathJax is the same element)": /mjx-/, "text-decoration in a color or style of its own": /text-decoration-(color|style|line|thickness)|text-decoration:\s*[\w-]+\s+[^;]/,
  "box-decoration-break": /box-decoration-break/, "a color by its name": /[:,(]\s*(black|white|red|green|blue|gray|grey|orange|yellow|purple)\b/,
};
const found = readdirSync("src/styles").flatMap(f => {
  const css = readFileSync("src/styles/" + f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  return Object.keys(WARNED).filter(k => WARNED[k].test(css)).map(k => `${f} ${k}`);
});
eq("styles: nothing the community scan warns about", found, []);
