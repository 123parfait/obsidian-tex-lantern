// Well-known formulas, found by name in the text right before you type $ ("由勾股定理可得 $" → a^2+b^2=c^2).
// [names (Chinese and English, lower case), LaTeX]
export const FORMULAS: [string[], string][] = [
  [["勾股定理", "毕达哥拉斯", "pythagorean", "pythagoras"], "a^2 + b^2 = c^2"],
  [["求根公式", "一元二次方程", "quadratic formula"], "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}"],
  [["欧拉公式", "euler's formula", "euler formula"], "e^{i\\theta} = \\cos\\theta + i\\sin\\theta"],
  [["欧拉恒等式", "euler's identity"], "e^{i\\pi} + 1 = 0"],
  [["质能方程", "mass-energy", "mass energy"], "E = mc^2"],
  [["牛顿第二定律", "newton's second law", "second law"], "F = ma"],
  [["万有引力", "gravitation", "gravity law"], "F = G\\frac{m_1 m_2}{r^2}"],
  [["欧姆定律", "ohm's law", "ohm law"], "V = IR"],
  [["电功率", "electric power"], "P = VI"],
  [["动能", "kinetic energy"], "E_k = \\frac{1}{2}mv^2"],
  [["正态分布", "高斯分布", "normal distribution", "gaussian distribution"], "f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}"],
  [["贝叶斯", "bayes"], "P(A \\mid B) = \\frac{P(B \\mid A)\\,P(A)}{P(B)}"],
  [["期望", "数学期望", "expected value", "expectation"], "\\mathbb{E}[X] = \\sum_i x_i\\, p_i"],
  [["方差", "variance"], "\\mathrm{Var}(X) = \\mathbb{E}[X^2] - (\\mathbb{E}[X])^2"],
  [["傅里叶变换", "fourier transform"], "F(\\omega) = \\int_{-\\infty}^{\\infty} f(t)\\, e^{-i\\omega t}\\, dt"],
  [["拉普拉斯变换", "laplace transform"], "F(s) = \\int_{0}^{\\infty} f(t)\\, e^{-st}\\, dt"],
  [["传递函数", "transfer function"], "G(s) = \\frac{Y(s)}{U(s)}"],
  [["导数的定义", "导数定义", "definition of the derivative", "derivative definition"], "f'(x) = \\lim_{h \\to 0} \\frac{f(x+h) - f(x)}{h}"],
  [["泰勒展开", "泰勒公式", "taylor series", "taylor expansion"], "f(x) = \\sum_{n=0}^{\\infty} \\frac{f^{(n)}(a)}{n!}(x-a)^n"],
  [["等差数列求和", "arithmetic series"], "S_n = \\frac{n(a_1 + a_n)}{2}"],
  [["等比数列求和", "geometric series"], "S_n = \\frac{a_1(1 - q^n)}{1 - q}"],
  [["二项式定理", "binomial theorem"], "(a+b)^n = \\sum_{k=0}^{n} \\binom{n}{k} a^{n-k} b^k"],
  [["圆的面积", "圆面积", "area of a circle"], "S = \\pi r^2"],
  [["余弦定理", "law of cosines"], "c^2 = a^2 + b^2 - 2ab\\cos C"],
  [["理想气体", "ideal gas"], "pV = nRT"],
  [["高斯定律", "gauss's law", "麦克斯韦方程", "maxwell"], "\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}"],
  [["法拉第", "电磁感应定律", "faraday"], "\\mathcal{E} = -\\frac{d\\Phi_B}{dt}"],
  [["均方误差", "mean squared error", "mse"], "\\mathrm{MSE} = \\frac{1}{n}\\sum_{i=1}^{n}(y_i - \\hat{y}_i)^2"],
  [["softmax"], "\\mathrm{softmax}(z_i) = \\frac{e^{z_i}}{\\sum_j e^{z_j}}"],
  [["交叉熵", "cross entropy", "cross-entropy"], "H(p, q) = -\\sum_i p_i \\log q_i"],
  [["电磁转矩", "electromagnetic torque"], "T_e = \\frac{3}{2} p \\left( \\psi_f i_q + (L_d - L_q) i_d i_q \\right)"],
];

/** Formulas whose name appears in the text before $, nearest name first (at most 3). */
export function formulasNamedIn(textBefore: string): { name: string; tex: string }[] {
  // Only the words since the last formula or paragraph: a name already used for an earlier formula is not this one
  const recent = textBefore.slice(Math.max(textBefore.lastIndexOf("$") + 1, textBefore.lastIndexOf("\n\n") + 2, 0));
  const tail = recent.slice(-200).toLowerCase();
  const hits: { name: string; tex: string; at: number }[] = [];
  for (const [names, tex] of FORMULAS) {
    let best = -1, bestName = "";
    for (const n of names) {
      let at = tail.lastIndexOf(n);
      // English names must be whole words ("mse" is not inside "himself")
      while (at >= 0 && /^[a-z]/.test(n) && (/[a-z]/.test(tail[at - 1] ?? "") || /[a-z]/.test(tail[at + n.length] ?? ""))) at = tail.lastIndexOf(n, at - 1);
      if (at > best) { best = at; bestName = n; }
    }
    if (best >= 0) hits.push({ name: bestName, tex, at: best });
  }
  return hits.sort((a, b) => b.at - a.at).slice(0, 3);
}
