// AI: reading answers, model lists, the formula cache.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq } from "./harness";
import { escapeLatex, parseAnswer, parseFormula } from "../src/ai/client";
import { codexModelIds } from "../src/ai/providers/codex";
import { FormulaCache } from "../src/ai/formula-cache";

eq("AI JSON with raw backslashes", parseAnswer('{"replace": 9, "insert": "$\\frac{x^2}{2}$", "hint": "分数"}', 50)?.insert, "$\\frac{x^2}{2}$");
eq("codex model list from JSON", codexModelIds('note\n{"models":[{"slug":"gpt-a","visibility":"list"},{"slug":"gpt-b","visibility":"hide"},{"id":"gpt-c"}]}'), ["gpt-a", "gpt-c"]);
eq("codex model list: junk → empty", codexModelIds("error: unknown command"), []);
eq("parse AI formula", parseFormula('{"tex": "\\frac{a}{b}", "name": "分数"}')?.tex, "\\frac{a}{b}");
eq("parse AI formula: unsure", parseFormula('{"tex": ""}'), null);
{
  let calls = 0;
  const fc = new FormulaCache(async () => { calls++; return '{"tex": "F = ma", "name": "牛二"}'; });
  const a = await fc.fetch("由牛顿第二定律");
  const b = await fc.fetch("由牛顿第二定律");
  eq("AI formula cached: asked once", [a?.tex, b?.tex, calls, fc.get("由牛顿第二定律")?.tex], ["F = ma", "F = ma", 1, "F = ma"]);
  eq("AI formula: unknown key", fc.get("别的"), undefined);
}
eq("unescaped LaTeX in JSON gets fixed", (JSON.parse(escapeLatex('{"t": "\\frac{a}{b} + \\alpha"}')) as { t: string }).t, "\\frac{a}{b} + \\alpha");
eq("already escaped LaTeX stays", (JSON.parse(escapeLatex('{"t": "\\\\frac\\n"}')) as { t: string }).t, "\\frac\n");
