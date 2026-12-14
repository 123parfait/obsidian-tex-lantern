// Guessing the whole formula after $.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq } from "../../../tests/harness";
import { mathContext } from "../../core";
import { formulasNamedIn } from "./library";
import { formulaGuesses, guessContext, LEADS_TO_FORMULA } from "./guess";

// Guess the whole formula
eq("formula by name", formulasNamedIn("由勾股定理可得")[0]?.tex, "a^2 + b^2 = c^2");
eq("nearest name first", formulasNamedIn("先说欧姆定律，再看牛顿第二定律：")[0]?.tex, "F = ma");
eq("English name whole word only", formulasNamedIn("he did it himself").length, 0);
eq("guess context drops the $", guessContext("由勾股定理可得 $", 9, "inline"), "由勾股定理可得");
{
  const g = formulaGuesses(9, "inline", "", { named: [{ name: "勾股定理", tex: "a^2 + b^2 = c^2" }], learned: [{ tex: "a^2+b^2=c^2" }], ai: { tex: "c^2 = a^2 + b^2", name: "勾股" } });
  eq("guesses: named first, closes $, same formula once", g.map(x => [x.id, x.insert]), [["formula-guess", "a^2 + b^2 = c^2$§"], ["ai-formula", "c^2 = a^2 + b^2$§"]]);
  eq("guess in display", formulaGuesses(2, "display", "", { named: [{ name: "x", tex: "E = mc^2" }], learned: [], ai: null })[0].insert, "\nE = mc^2\n$$§");
  eq("guess when $ already closed", formulaGuesses(1, "inline", "$", { named: [{ name: "x", tex: "F = ma" }], learned: [], ai: null })[0].insert, "F = ma");
}
eq("guesses come before the open-$ hint", (() => { const t = "由勾股定理可得 $"; const c = mathContext(t); return c.start === t.length; })(), true);
eq("leads to a formula", ["因此可得", "电磁转矩公式为：", "we get", "今天天气不错"].map(x => LEADS_TO_FORMULA.test(x)), [true, true, true, false]);
