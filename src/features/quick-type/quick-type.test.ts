// Run with: npm test
import { eq, first } from "../../../tests/harness";
import { suggest } from "../../core";

const quick = (c: string, after = "") => suggest(c, c.split("\n").pop()!, after).filter(s => s.id.startsWith("quick-")).map(s => c.slice(0, s.from) + s.insert);
eq("￥x+1￥ → $x+1$", first("已知 ￥x+1￥"), "$x+1$§");
eq("full-width signs inside go too; the half-width ¥ as well", [first("￥f（x）＝1￥"), first("¥a^2¥")], ["$f(x)=1$§", "$a^2$§"]);
eq("prices stay prices", ["￥5￥", "便宜了 ￥5 到 ￥", "A 卖 ￥5，B 卖 ￥", "￥￥"].map(c => quick(c)), [[], [], [], []]);
eq("signs, right after them and after the next thing", ["$a <=", "$a <= b", "$x -> 0", "$x->0", "$a >= b", "$a != b", "$p => q", "$a +- b", "$x, y, ..."].map(c => quick(c)[0]),
  ["$a \\le §", "$a \\le b§", "$x \\to 0§", "$x\\to 0§", "$a \\ge b§", "$a \\ne b§", "$p \\Rightarrow q§", "$a \\pm b§", "$x, y, \\dots §"]);
eq("with the closing $ there already", quick("$a <= b", "$"), ["$a \\le b§"]);
eq("longer arrows, once moved on, plain text: nothing", ["$a --> b", "$a <= b + c", "a <= b", "若 x -> 0"].map(c => quick(c)), [[], [], [], []]);
eq("x1 → x_1, x12 → x_{12}, 2x1", ["$x1", "$x12", "$2x1", "$a + b2"].map(c => quick(c)[0]), ["$x_1§", "$x_{12}§", "$2x_1§", "$a + b_2§"]);
eq("not a subscript: commands, words, a power, inside one, text, names", ["$\\alpha1", "$sin2", "$x^2", "$x_{i1", "$\\text{x1", "$\\begin{a1", "x1"].map(c => quick(c)), [[], [], [], [], [], [], []]);
