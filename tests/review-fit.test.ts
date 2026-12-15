// 0.5.0 user review (a third test vault): learning must never put a looser match ahead of an exact one (it changed
// the math: 不属于 → 不\in), "先不要列清单" is no request, a price is no formula, ``code`` is code, and a known word
// typed in full shows at once (Tab right after "表格" indented the line instead).
import { eq } from "./harness";
import { fakeApp } from "./fake-app";
import { contextKey } from "../src/learning/habits";
import { habitId, mathContext } from "../src/core";
import { showsAtOnce } from "../src/editor/ghost-field";

const at = (text: string, after = "") => ({ textBefore: text, lineBefore: text.split("\n").pop()!, lineAfter: after, nextLine: null, pos: text.length, scene: "" });
const learned10 = (typed: string, id: string, then: string) => {
  const app = fakeApp();
  for (let i = 0; i < 10; i++) {
    const c = app.service.candidates(at(typed, "$")).find(s => s.id === id)!;
    app.settings.learned[c.id] = (app.settings.learned[c.id] ?? 0) + 1;
    app.habits.pick(contextKey(typed), habitId(c), "");
  }
  return app.service.candidates(at(then, "$")).map(s => s.id);
};
for (const [typed, id, then, first] of [
  ["$x 立方", "zh:立方根", "$x 立方", "zh:立方"], ["$x 属于", "zh:属于", "$x 不属于", "zh:不属于"], ["$x 对数", "zh:对数", "$x 自然对数", "zh:自然对数"],
  ["$x \\subset", "cmd:subseteq", "$x \\subset", "cmd:subset"], ["$x \\left", "cmd:leftarrow", "$x \\left", "cmd:left"], ["$x subset", "cmd:subseteq", "$x subset", "cmd:subset"],
]) {
  const ids = learned10(typed, id, then);
  eq(`fit: ${id} taken 10 times, then "${then}": ${first} stays first, ${id} one Alt+] away`, [ids[0], ids.includes(id)], [first, true]);
}

const app = fakeApp();
const top = (t: string) => app.service.candidates(at(t))[0]?.id ?? null;
eq("no request: 先不要列清单, 不用加表格, don't add a table", [top("先不要列清单"), top("不用加表格"), top("don't add a table")], [null, null, null]);

eq("price: $3.99/月, $5/month, $10/kg are money, not formulas", ["月费 $3.99/月", "costs $5/month", "苹果 $10/kg 左右"].map(t => mathContext(t).zone), ["text", "text", "text"]);
eq("price: still formulas while typing $2x, $3^2, $1+2, $1/2", ["$2x", "$3^2", "$1+2", "$1/2"].map(t => mathContext(t).zone), ["math", "math", "math", "math"]);

eq("inline code: a `` run closes only with ``", ["用 ``x^2`` 表示", "用 ``a 平方", "用 ``a`b", "`a` 和 ``b``"].map(t => mathContext(t).zone), ["text", "code", "code", "text"]);
eq("inline code: no math inside ``…", app.service.candidates(at("代码 ``x平方")).filter(s => s.id !== "close-code").length, 0);
eq("inline code: closed with as many ` as opened it", app.service.candidates(at("用 ``a`b")).find(s => s.id === "close-code")?.insert, "``");

const words = ["表格", "biaoge", "待办", "编号", "列表", "嵌套列表", "标题", "加粗", "高亮", "display math", "python code", "todo list"];
eq("known words typed in full: shown at once, Tab takes them", words.filter(w => !showsAtOnce(app.service.candidates(at(w)))), []);
eq("a word still being typed or with a typo waits for a pause", showsAtOnce(app.service.candidates(at("biaog"))), false);

// "costs $5/month": the price is prose, and the $ before it must not wrap it into $5/month$ either (with or without the $)
const wraps = (t: string) => app.service.candidates(at(t)).some(s => s.id === "wrap-math");
eq("price per unit: no wrap-math for $5/month, $3.99/月, 10/kg", ["costs $5/month", "月费 $3.99/月", "苹果 10/kg", "$10/kg "].map(wraps), [false, false, false, false]);
eq("price per unit: fractions still wrap (1/2, a/b, 5/m, x/dt), and $8开根号", ["1/2", "a/b", "5/m", "x/dt", "$8开根号"].map(wraps), [true, true, true, true, true]);
