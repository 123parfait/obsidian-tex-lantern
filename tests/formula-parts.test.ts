// The parts of a formula you can click (0.5.5 灯笺 ⑤): found in the source, named for the drawing, and typed over.
import { eq } from "./harness";
import { goodPiece, named, partsOf, pieceFor } from "../src/core/formula-parts";

const list = (s: string) => partsOf(s).map(p => s.slice(p.from, p.to));
const type = (s: string, part: string, words: string, nth = 0) => { const p = partsOf(s).filter(x => s.slice(x.from, x.to) === part)[nth], x = pieceFor(s, p, words); return s.slice(0, p.from) + x.insert + s.slice(p.to); };
eq("numbers, letters, Greek; no signs", list("v = \\frac{s_2 - s_1}{t} + 3.14\\pi"), ["v", "s", "2", "s", "1", "t", "3.14", "\\pi"]);
eq("bare signs one by one", [list("\\frac12+x^23+\\sqrt5"), list("\\frac{12}{34}")], [["1", "2", "x", "2", "3", "5"], ["12", "34"]]);
eq("words, names, sizes: not parts", list("\\begin{array}{cc}a&\\text{when }b\\\\[2pt]c\\end{array}\\hspace{2cm}\\color{red}\\mathrm{kg}\\operatorname{sinc}x"), ["a", "b", "c", "x"]);
eq("names for the drawing", named("x_2", partsOf("x_2")), "\\cssId{mjx-tl-0}{x}_{\\cssId{mjx-tl-1}{2}}");
eq("only that character", type("v = \\frac{s_2 - s_1}{t}", "2", "3"), "v = \\frac{s_3 - s_1}{t}");
eq("{ } only where they are needed", [type("x_2", "2", "12"), type("x_{2}", "2", "12"), type("\\frac12", "2", "\\pi"), type("e^x", "x", "2x")], ["x_{12}", "x_{12}", "\\frac1\\pi", "e^{2x}"]);
eq("a space where two names would run together", [type("a\\cdot2", "2", "x"), type("2x", "2", "\\pi")], ["a\\cdot x", "\\pi x"]);
eq("half written waits", ["", "\\", "{", "}", "a$", "\\frac{1}{2", "3", "\\pi", "x_{1}"].map(goodPiece), [false, false, false, false, false, false, true, true, true]);
