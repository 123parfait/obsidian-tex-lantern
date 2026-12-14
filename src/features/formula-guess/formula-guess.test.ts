// Guessing the whole formula after $.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq } from "../../../tests/harness";
import { mathContext } from "../../core";
import { FORMULAS, formulaByName, formulasNamedIn } from "./library";
import { formulaGuesses, guessContext, LEADS_TO_FORMULA } from "./guess";

// Guess the whole formula
eq("formula by name", formulasNamedIn("由勾股定理可得")[0]?.tex, "a^2 + b^2 = c^2");
eq("nearest name first", formulasNamedIn("先说欧姆定律，再看牛顿第二定律：")[0]?.tex, "F = ma");
eq("English name whole word only", formulasNamedIn("he did it himself").length, 0);
// The name may be the very first words of the note (no paragraph break before it): nothing cut off
eq("name at the start of the note", [formulasNamedIn("欧姆定律")[0]?.name, formulasNamedIn("勾股定理 ")[0]?.name, formulasNamedIn("由欧姆定律")[0]?.name], ["欧姆定律", "勾股定理", "欧姆定律"]);
{
  const missed: string[] = [];
  for (const [names, tex] of FORMULAS) for (const n of names) {
    if (!/^[一-鿿]/.test(n) || n.length < 3) continue;
    if (formulasNamedIn(n)[0]?.tex !== tex) missed.push(n);
  }
  eq("every Chinese formula name typed alone at the start of a note is found", missed, []);
}
// English names that are only part of a word, at the very start: checked and passed over, not looped on
eq("English name inside a word at the start ends", [formulasNamedIn("mseloss").length, formulasNamedIn("msemse").length, formulasNamedIn("mse").length], [0, 0, 1]);
eq("the longer name wins when both end at the $", formulasNamedIn("三相交流电的有功功率为")[0]?.tex, "P = \\sqrt{3}\\, U_L I_L \\cos\\varphi");
eq("guess context drops the $", guessContext("由勾股定理可得 $", 9, "inline"), "由勾股定理可得");
{
  const g = formulaGuesses(9, "inline", "", { named: [{ name: "勾股定理", tex: "a^2 + b^2 = c^2" }], learned: [{ tex: "a^2+b^2=c^2" }], ai: { tex: "c^2 = a^2 + b^2", name: "勾股" } });
  eq("guesses: named first, closes $, same formula once", g.map(x => [x.id, x.insert]), [["formula-guess", "a^2 + b^2 = c^2$§"], ["ai-formula", "c^2 = a^2 + b^2$§"]]);
  eq("guess in display", formulaGuesses(2, "display", "", { named: [{ name: "x", tex: "E = mc^2" }], learned: [], ai: null })[0].insert, "\nE = mc^2\n$$§");
  eq("guess when $ already closed", formulaGuesses(1, "inline", "$", { named: [{ name: "x", tex: "F = ma" }], learned: [], ai: null })[0].insert, "F = ma");
}
eq("guesses come before the open-$ hint", (() => { const t = "由勾股定理可得 $"; const c = mathContext(t); return c.start === t.length; })(), true);
eq("leads to a formula", ["因此可得", "电磁转矩公式为：", "we get", "今天天气不错"].map(x => LEADS_TO_FORMULA.test(x)), [true, true, true, false]);

// Formulas by name (0.4.3): a bigger library, asked for on a ";;" line, and careful in running text
{
  const tex = (r: string) => formulaByName(r)?.tex ?? null;
  eq("by name: Chinese, with words around it", [!!tex("帕克变换"), !!tex("写一个帕克变换的公式"), !!tex("Park 变换")], [true, true, true]);
  eq("by name: English", [!!tex("clarke transform"), !!tex("give me maxwell's equations"), !!tex("PID")], [true, true, true]);
  eq("by name: Maxwell's equations are the whole system, written over lines", [formulaByName("麦克斯韦方程组")?.display, (tex("麦克斯韦方程组") ?? "").split("\\\\").length], [true, 4]);
  eq("by name: something else is not a formula name", [tex("学习计划"), tex("三阶矩阵"), tex("帕克变换和克拉克变换的区别")], [null, null, null]);
  eq("by name: dq voltage equations", (tex("dq电压方程") ?? "").includes("\\omega_e L_q i_q"), true);
  // running text: short or everyday names do not trigger a guess at $
  eq("in text: 2-character names are not guessed from", formulasNamedIn("这里的动能 ").length, 0);
  eq("in text: short names count where the words make them a name (0.4.4)", ["动能 ", "由动能可得", "动能公式为：", "根据功率", "功率为"].map(t => formulasNamedIn(t)[0]?.name ?? null), ["动能", "动能", "动能", "功率", "功率"]);
  eq("in text: … and not in ordinary sentences", ["我们的功率很大", "这里的动能 "].map(t => formulasNamedIn(t).length), [0, 0]);
  eq("in text: everyday English words are not guessed from", [formulasNamedIn("pay attention to ").length, formulasNamedIn("a slip of paper ").length], [0, 0]);
  eq("in text: full names still are", [formulasNamedIn("由帕克变换可得 ")[0]?.name, formulasNamedIn("by maxwell's equations ")[0]?.name], ["帕克变换", "maxwell's equations"]);
  // every formula in the list has balanced braces and environments
  const bad = FORMULAS.filter(([, t]) => {
    let depth = 0;
    for (const ch of t.replace(/\\[{}]/g, "")) { if (ch === "{") depth++; if (ch === "}") depth--; if (depth < 0) return true; }
    const begins = (t.match(/\\begin\{/g) ?? []).length, ends = (t.match(/\\end\{/g) ?? []).length;
    return depth !== 0 || begins !== ends || (t.match(/\\left(?![a-z])/g) ?? []).length !== (t.match(/\\right(?![a-z])/g) ?? []).length;
  }).map(([n]) => n[0]);
  eq("library: braces, \\begin/\\end and \\left/\\right all balanced", bad, []);
  const names = FORMULAS.flatMap(([n]) => n);
  eq("library: no name used twice", names.filter((n, i) => names.indexOf(n) !== i), []);
  eq("library: well over 100 formulas", FORMULAS.length > 100, true);
}
