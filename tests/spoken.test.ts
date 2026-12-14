// Math said in plain words → LaTeX with no AI (src/features/math/spoken*.ts). 0.4.3, user: "本地的库还不够熟练".
// Measured with ;; requests: 118 everyday requests went from 44 answered locally to 109; a second set written
// before tuning went from 89/143 to 127/143; a third set, written after, answered 54/69 untouched (now 63/69).
// The rule that keeps it safe: all of the request is read, or there is no answer (AI takes it). Never half.
import { eq } from "./harness";
import { fakeApp } from "./fake-app";
import { spokenMath } from "../src/core/spoken";
import { suggest } from "../src/core";
import { askItems } from "../src/services/ask";
import { AiMemory } from "../src/learning/ai-memory";

const cases: [string, string][] = [
  // powers, fractions, roots
  ["x的平方除以2", "\\frac{x^{2}}{2}"], ["e的x次方", "e^{x}"], ["e的负t除以tau次方", "e^{-\\frac{t}{\\tau}}"], ["a方加b方", "a^{2} + b^{2}"],
  ["二分之一", "\\frac{1}{2}"], ["b分之a", "\\frac{a}{b}"], ["负二分之一", "-\\frac{1}{2}"], ["四分之π", "\\frac{\\pi}{4}"],
  ["根号下x加1", "\\sqrt{x + 1}"], ["三次根号x", "\\sqrt[3]{x}"], ["根号3除以2", "\\frac{\\sqrt{3}}{2}"], ["百分之五", "5\\%"],
  ["n趋于无穷时(1加n分之1)的n次方的极限", "\\lim_{n \\to \\infty} \\left(1 + \\frac{1}{n}\\right)^{n}"],
  // relations and joined conditions
  ["sin平方x加cos平方x等于1", "\\sin^2 x + \\cos^2 x = 1"], ["x属于实数", "x \\in \\mathbb{R}"], ["0小于x小于1", "0 < x < 1"],
  ["a大于0且b大于0", "a > 0, \\quad b > 0"], ["X服从正态分布", "X \\sim N(\\mu, \\sigma^2)"], ["x大于等于负1", "x \\geq -1"],
  // calculus
  ["x从0到1的积分", "\\int_{0}^{1} x \\,\\mathrm{d}x"], ["0到正无穷积分e的负st次方乘f(t)dt", "\\int_{0}^{+\\infty} e^{-st} \\cdot f(t) \\,\\mathrm{d}t"],
  ["i从1到n求和", "\\sum_{i=1}^{n}"], ["a_i对i从1到n求和", "\\sum_{i=1}^{n} a_i"], ["k从0到无穷求和x的k次方除以k的阶乘", "\\sum_{k=0}^{\\infty} \\frac{x^{k}}{k!}"],
  ["x趋于0时sinx除以x的极限", "\\lim_{x \\to 0} \\frac{\\sin x}{x}"], ["对x求导", "\\frac{d}{dx}"], ["y对x的二阶导数", "\\frac{d^{2}y}{dx^{2}}"],
  ["f(x)对x的偏导", "\\frac{\\partial f(x)}{\\partial x}"], ["偏f偏x", "\\frac{\\partial f}{\\partial x}"], ["E的散度等于ρ除以ε0", "\\nabla \\cdot E = \\frac{\\rho}{\\varepsilon_0}"],
  // engineering notes
  ["X_C等于1除以ωC", "X_C = \\frac{1}{\\omega C}"], ["电压u等于Um sin ωt", "u = U_m\\sin \\omega t"], ["阻抗Z等于R加jωL", "Z = R + j\\omega L"],
  ["Q等于I平方Rt", "Q = I^{2}Rt"], ["L di/dt", "L\\frac{di}{dt}"], ["s等于v0t加二分之一at平方", "s = v_0t + \\frac{1}{2}at^{2}"],
  ["x点等于Ax加Bu", "\\dot{x} = Ax + Bu"], ["det(λI减A)等于0", "\\det(\\lambda I - A) = 0"], ["以2为底x的对数", "\\log_2 x"],
  // marks, vectors, sets, symbols
  ["x拔", "\\bar{x}"], ["theta hat", "\\hat{\\theta}"], ["向量a的模", "\\left|\\vec{a}\\right|"], ["A的转置乘以A", "A^{T} \\cdot A"],
  ["A和B的交集", "A \\cap B"], ["角ABC等于90度", "\\angle ABC = 90^{\\circ}"], ["约等于", "\\approx"], ["上标", "^{§}"],
  // English
  ["the integral of x from 0 to 1", "\\int_{0}^{1} x \\,\\mathrm{d}x"], ["limit of sin x over x as x approaches 0", "\\lim_{x \\to 0} \\frac{\\sin x}{x}"],
  ["sum of x_i from i=1 to n", "\\sum_{i=1}^{n} x_i"], ["partial derivative of f with respect to x", "\\frac{\\partial f}{\\partial x}"],
  ["x squared", "x^{2}"], ["e to the power of minus x", "e^{-x}"], ["log base 2 of x", "\\log_2 x"], ["x choose k", "\\binom{x}{k}"],
  // already written as symbols
  ["x^2+y^2=1", "x^2 + y^2 = 1"], ["(a+b)/(c+d)", "\\frac{a + b}{c + d}"], ["sqrt(2)", "\\sqrt{2}"], ["alpha+beta", "\\alpha + \\beta"],
];
for (const [said, tex] of cases) eq(`said: ${said}`, spokenMath(said), tex);

// No answer: not math, or not sure which way it goes (AI can look at the text around it)
for (const said of ["学习计划", "今天天气", "abc", "x", "12", "做一个表格", "x减1的平方", "根号x平方加y平方", "a叉乘b的模", "π加上20除以百分之16乘以13", "the input value", "and", "对上式求导"])
  eq(`not answered: ${said}`, spokenMath(said), null);

// Through ;; : inline in a sentence, centered on its own line when it is a whole equation, plain LaTeX inside a formula
{
  const opts = { words: {}, memory: new AiMemory([]), aiOn: true };
  const ask = (request: string, more = {}) => askItems({ start: 0, request }, 0, request.length + 2, { ...opts, ...more })[0];
  eq(";; in a sentence: $…$", ask("x的平方除以2").insert, "$\\frac{x^{2}}{2}$");
  eq(";; on its own line, an equation: $$ block", ask("y等于x的平方", { ownLine: true }).insert, "$$\ny = x^{2}\n$$");
  eq(";; on its own line, one symbol: still inline", ask("阿尔法", { ownLine: true }).insert, "$\\alpha$");
  eq(";; inside a formula: no $", ask("x的平方", { inMath: true }).insert, "x^{2}");
  eq(";; says it is local", ask("二分之一").hint.includes("不花额度"), true);
  eq(";; a named formula still comes from the library", ask("勾股定理").id, "named-formula");
  eq(";; a structure still comes from the structure words", ask("三阶单位矩阵").id, "intent:identity");
  eq(";; unknown → AI", ask("写一段关于电机的介绍").id, "ask");
}

// ── The same reading in running text (no $ yet) and inside a formula; what you meant kept while you type ──
{

  const app = fakeApp();
  const top = (t: string) => { const r = app.service.candidates({ textBefore: t, lineBefore: t.split("\n").pop()!, lineAfter: "", nextLine: null, pos: t.length, scene: "" })[0]; return r ? [r.id, r.insert] : null; };
  const text: [string, string][] = [
    ["二分之一", "$\\frac{1}{2}$§"], ["三分之二", "$\\frac{2}{3}$§"], ["2分之1", "$\\frac{1}{2}$§"], ["根号二", "$\\sqrt{2}$§"],
    ["三的平方", "$3^{2}$§"], ["x的三次方", "$x^{3}$§"], ["x趋近于0", "$x \\to 0$§"], ["根号下x加一", "$\\sqrt{x + 1}$§"],
    ["x的平方加一", "$x^{2} + 1$§"], ["增长了百分之三十", " $30\\%$§"], ["所以面积是二分之一", " $\\frac{1}{2}$§"],
    ["三分之二乘以x的平方加根号五", "$\\frac{2}{3} \\cdot x^{2} + \\sqrt{5}$§"], ["从0到1积分", "$\\int_{0}^{1} §$"],
    ["xpingfang", "$x^{2}$§"], ["所以xpingfang", " $x^{2}$§"], ["genhao2", "$\\sqrt{2}$§"],
  ];
  eq("text: math said in words, no $ yet", text.map(([t]) => top(t)?.[1] ?? null), text.map(([, w]) => w));
  eq("text: words before stay words (no name dropped in running text)", top("所以xpingfang")?.[1], " $x^{2}$§");
  const inside: [string, string][] = [["$二分之一", "\\frac{1}{2}§"], ["$根号下x加一", "\\sqrt{x + 1}§"], ["$x的平方加一", "x^{2} + 1§"], ["$x的三次方", "x^{3}§"], ["$mu", "\\mu"], ["$pi", "\\pi"]];
  eq("in a formula: the same words, the same answer", inside.map(([t]) => top(t)?.[1] ?? null), inside.map(([, w]) => w));
  eq("halfway (x的平方加): it says to keep going instead of going quiet", [top("x的平方加")?.[0], top("$x的平方加")?.[0]], ["spoken-wait", "spoken-wait"]);
  eq("every step of x的平方加一 has an answer once x的平方 is typed", ["x的平方", "x的平方加", "x的平方加一"].map(t => top(t)?.[0]), ["wrap-math", "spoken-wait", "wrap-math"]);
  const quiet = ["十分之一的人", "我们先加一个", "今天的平方米", "wo de pingfang mi", "误差小于百分之二", "期末复习得分 70/100", "成绩：85/100", "rated 4/5", "二分之一，"];
  eq("text: ordinary words, scores and finished pieces stay quiet", quiet.filter(t => top(t)?.[0] === "wrap-math"), []);
}

// ── 0.4.4: phrases ;; used to send to AI ──
{
  const cases: [string, string][] = [
    ["P(A|B)", "P(A \\mid B)"], ["A发生的条件下B的概率", "P(B \\mid A)"], ["C n k", "\\binom{n}{k}"], ["C_n^k", "\\binom{n}{k}"],
    ["n选k", "\\binom{n}{k}"], ["从n个里选k个", "\\binom{n}{k}"], ["排列数A n m", "A_{n}^{m}"], ["1到n的和", "\\sum_{i=1}^{n} i"],
    ["e的iπ加1等于0", "e^{i\\pi} + 1 = 0"], ["f:A→B", "f\\colon A \\to B"], ["存在x使得f(x)等于0", "\\exists x,\\ f(x) = 0"],
    ["对任意x都有x平方大于等于0", "\\forall x,\\ x^{2} \\geq 0"], ["位移s对时间t的导数", "\\frac{ds}{dt}"], ["y是x的函数", "y = f(x)"], ["x属于0到1", "x \\in [0, 1]"],
  ];
  eq("0.4.4 phrases read locally", cases.map(([t]) => spokenMath(t)), cases.map(([, w]) => w));
  eq("0.4.4: C and A only with a space or _ ^ between (Cab, ABC are words)", [spokenMath("Cab"), spokenMath("ABC")], [null, null]);
}

// Not phrase by phrase: the reader is a grammar (numbers in figures or words, letters, fractions, roots, powers, + - × ÷,
// =). User report (0.4.3): "三的三次方加上2的平方等于50的十次方" gave nothing, and halfway only "2的平方等于5" was
// wrapped, leaving "三的三次方加上" outside. Generated sentences check the grammar as a whole, not a list of them.
{
  eq("user: three cubed plus two squared", spokenMath("三的三次方加上2的平方等于50的十次方"), "3^{3} + 2^{2} = 50^{10}");
  eq("parallel powers are each their own", [spokenMath("x的平方加1的平方"), spokenMath("2的三次方减去3的平方等于负1")], ["x^{2} + 1^{2}", "2^{3} - 3^{2} = -1"]);
  eq("root of a number is clear", [spokenMath("根号二加一"), spokenMath("根号二的立方加上2")], ["\\sqrt{2} + 1", "\\sqrt{2^{3}} + 2"]);
  eq("still unsure: a letter minus a small number squared", [spokenMath("x减1的平方"), spokenMath("根号x平方加y平方")], [null, null]);
  const nums = ["三", "2", "十二", "50", "x", "y", "二分之一", "根号二"], pows = ["", "的平方", "的立方", "的三次方", "的十次方"];
  const ops = ["加上", "加", "减去", "乘以", "除以"], lead = ["所以", "可以得到", "我们有", ""];
  let seed = 11;
  const r = (k: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % k; };
  const term = () => nums[r(nums.length)] + pows[r(pows.length)];
  const first = (line: string) => suggest(line, line, "")[0];
  let read = 0, whole = 0, half = 0, steps = 0;
  const total = 300;
  for (let i = 0; i < total; i++) {
    let e = term();
    for (let j = 0, k = 1 + r(2); j < k; j++) e += ops[r(ops.length)] + term();
    if (r(2)) e += "等于" + term();
    if (spokenMath(e)) read++;
    const pre = lead[r(lead.length)], line = pre + e;
    const s = first(line);
    if (s?.id === "wrap-math" && line.length - (s.pos - s.from) === pre.length) whole++;
    // While it is being typed: a formula from where the math starts, "keep going", or nothing; never a later half
    if (i % 3 === 0) for (let n = 1; n <= e.length; n++) {
      steps++;
      const t = first(pre + e.slice(0, n));
      if (t?.id === "wrap-math" && pre.length + n - (t.pos - t.from) > pre.length) half++;
    }
  }
  eq(`generated: ${total} sentences read (letter ± small number squared is the only unsure kind)`, read >= total * 0.97, true);
  eq("generated: wrapped whole in running text", whole, total);
  eq(`generated: ${steps} typing steps, none wraps half`, half, 0);
}
