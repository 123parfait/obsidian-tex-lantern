// English sentences read as formulas ("If a = b " → Ifa = b, 12-27). The rules know no list of English words.
import { eq } from "./harness";
import { Sim } from "./sim";
import { lineFormulaItems, lineSpokenItems } from "../src/services/ask";

const line = (t: string) => (lineSpokenItems(t, "", t.length)[0] ?? lineFormulaItems(t, "", t.length)[0])?.insert.replace(/\n/g, "") ?? null;
/** What Tab makes of a line in the note itself. */
const note = (t: string) => { const s = new Sim(); s.type(t); if (!s.top()) return t; s.tab(); return s.doc; };
const same = ["If a = b ", "Let x = 3 ", "We use a/b ", "So a/b ", "Is x > 0 ", "Then y = 2 ", "Fig 2 / 3 ", "If n = 3 and ", "The case x > 0 ", "When n = 12 ", "Set k = 5 and ", "Here p = 0.05 ", "this and/or", "TCP/IP ", "5 km/h ", "检查 I/O ", "检查I/O", "先做 A/B", "We compare A/B "];
eq("English sentences and names with a slash stay as typed", same.map(note), same);
eq("the math at the end of an English line alone is offered", [note("If a = b"), note("So x = 2")], ["If $a = b$", "So $x = 2$"]);
eq("real formulas with spaces are still read", ["L di/dt ", "P V = n R T", "xy + yz ", "2 ab + 3 cd ", "n log n ", "Us I = 3 ", "x squared plus 1", "A = B/C "].map(line),
  ["$L\\frac{di}{dt}$", "$$PV = nRT$$", "$xy + yz$", "$2ab + 3cd$", "$n\\log n$", "$$U_sI = 3$$", "$x^{2} + 1$", "$$A = \\frac{B}{C}$$"]);
eq("in a Chinese sentence, and a formula of its own", ["设 x = 3", "电流等于U/R", "所以a/b", "Um sin ωt", "3 U Im cos phi"].map(note), ["设 $x = 3$", "电流等于 $U/R$", "所以 $a/b$", "$U_m\\sin \\omega t$", "$3UI_m\\cos \\phi$"]);
