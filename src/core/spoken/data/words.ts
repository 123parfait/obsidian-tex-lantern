// Words for math said in plain language (src/features/math/spoken.ts), Chinese and English.
// Each list: what people write → the LaTeX. Longer words are tried first, so "大于等于" wins over "大于".

/** Greek letters by name (English names and the usual Chinese readings). */
export const GREEK: Record<string, string> = {
  alpha: "\\alpha", beta: "\\beta", gamma: "\\gamma", delta: "\\delta", epsilon: "\\epsilon", varepsilon: "\\varepsilon",
  zeta: "\\zeta", eta: "\\eta", theta: "\\theta", vartheta: "\\vartheta", iota: "\\iota", kappa: "\\kappa", lambda: "\\lambda",
  mu: "\\mu", nu: "\\nu", pi: "\\pi", rho: "\\rho", sigma: "\\sigma", tau: "\\tau", upsilon: "\\upsilon",
  phi: "\\phi", varphi: "\\varphi", chi: "\\chi", psi: "\\psi", omega: "\\omega",
  Gamma: "\\Gamma", Delta: "\\Delta", Theta: "\\Theta", Lambda: "\\Lambda", Pi: "\\Pi", Sigma: "\\Sigma",
  Phi: "\\Phi", Psi: "\\Psi", Omega: "\\Omega",
  阿尔法: "\\alpha", 阿尔发: "\\alpha", 贝塔: "\\beta", 贝它: "\\beta", 伽马: "\\gamma", 伽玛: "\\gamma", 嘎马: "\\gamma",
  德尔塔: "\\delta", 德尔它: "\\delta", 得尔塔: "\\delta", 艾普西龙: "\\varepsilon", 伊普西龙: "\\varepsilon", 埃普西隆: "\\varepsilon",
  泽塔: "\\zeta", 截塔: "\\zeta", 伊塔: "\\eta", 艾塔: "\\eta", 西塔: "\\theta", 希塔: "\\theta", 塞塔: "\\theta", 西它: "\\theta",
  约塔: "\\iota", 卡帕: "\\kappa", 拉姆达: "\\lambda", 兰姆达: "\\lambda", 兰布达: "\\lambda", 拉姆他: "\\lambda",
  缪: "\\mu", 谬: "\\mu", 米尤: "\\mu", 纽: "\\nu", 克西: "\\xi", 派: "\\pi", 圆周率: "\\pi", 柔: "\\rho", 肉: "\\rho",
  西格玛: "\\sigma", 希格玛: "\\sigma", 西格马: "\\sigma", 陶: "\\tau", 宇普西龙: "\\upsilon", 斐: "\\varphi", 法伊: "\\varphi",
  佛爱: "\\varphi", 凯: "\\chi", 普西: "\\psi", 普赛: "\\psi", 欧米伽: "\\omega", 欧米茄: "\\omega", 奥米伽: "\\omega", 欧米加: "\\omega",
  大德尔塔: "\\Delta", 大写德尔塔: "\\Delta", 大西格玛: "\\Sigma", 大写西格玛: "\\Sigma", 大欧米伽: "\\Omega", 大写欧米伽: "\\Omega",
  "α": "\\alpha", "β": "\\beta", "γ": "\\gamma", "δ": "\\delta", "ε": "\\varepsilon", "ζ": "\\zeta", "η": "\\eta", "θ": "\\theta",
  "λ": "\\lambda", "μ": "\\mu", "ν": "\\nu", "ξ": "\\xi", "ρ": "\\rho", "σ": "\\sigma", "τ": "\\tau", "φ": "\\varphi", "ϕ": "\\phi",
  "χ": "\\chi", "ψ": "\\psi", "ω": "\\omega", "Γ": "\\Gamma", "Δ": "\\Delta", "Θ": "\\Theta", "Λ": "\\Lambda", "Σ": "\\Sigma",
  "Φ": "\\Phi", "Ψ": "\\Psi", "Ω": "\\Omega",
  大斐: "\\Phi", 大写斐: "\\Phi", 大伽马: "\\Gamma", 大拉姆达: "\\Lambda",
};

/** Things that stand alone: infinity, number sets, the empty set… */
export const ATOMS: Record<string, string> = {
  正无穷大: "+\\infty", 正无穷: "+\\infty", 负无穷大: "-\\infty", 负无穷: "-\\infty", 无穷大: "\\infty", 无穷: "\\infty", 无限大: "\\infty",
  infinity: "\\infty", "plus infinity": "+\\infty", "minus infinity": "-\\infty", "π": "\\pi", "∞": "\\infty",
  实数集: "\\mathbb{R}", 实数: "\\mathbb{R}", 自然数集: "\\mathbb{N}", 自然数: "\\mathbb{N}", 整数集: "\\mathbb{Z}", 整数: "\\mathbb{Z}",
  有理数集: "\\mathbb{Q}", 有理数: "\\mathbb{Q}", 复数集: "\\mathbb{C}", 复数: "\\mathbb{C}", 空集: "\\varnothing",
  "real numbers": "\\mathbb{R}", "natural numbers": "\\mathbb{N}", integers: "\\mathbb{Z}", "empty set": "\\varnothing",
  虚数单位: "i", 自然常数: "e", 正态分布: "N(\\mu, \\sigma^2)", 标准正态分布: "N(0, 1)",
};

/** Functions written before their argument. */
export const FUNCS: Record<string, string> = {
  sin: "\\sin", cos: "\\cos", tan: "\\tan", cot: "\\cot", sec: "\\sec", csc: "\\csc", arcsin: "\\arcsin", arccos: "\\arccos",
  arctan: "\\arctan", sinh: "\\sinh", cosh: "\\cosh", tanh: "\\tanh", ln: "\\ln", lg: "\\lg", log: "\\log", exp: "\\exp",
  max: "\\max", min: "\\min", det: "\\det",
  正弦: "\\sin", 余弦: "\\cos", 正切: "\\tan", 余切: "\\cot", 反正弦: "\\arcsin", 反余弦: "\\arccos", 反正切: "\\arctan",
  自然对数: "\\ln", 对数: "\\log", 最大值: "\\max", 最小值: "\\min", 行列式: "\\det",
};

/** Between two sides of a formula. */
export const RELATIONS: Record<string, string> = {
  大于或等于: "\\geq", 大于等于: "\\geq", 不小于: "\\geq", 小于或等于: "\\leq", 小于等于: "\\leq", 不大于: "\\leq",
  不等于: "\\neq", 约等于: "\\approx", 近似等于: "\\approx", 约为: "\\approx", 恒等于: "\\equiv", 等于: "=", 远大于: "\\gg", 远小于: "\\ll",
  大于: ">", 小于: "<", 正比于: "\\propto", 不属于: "\\notin", 属于: "\\in", 真包含于: "\\subset", 包含于: "\\subseteq", 包含: "\\supseteq",
  趋于: "\\to", 趋向于: "\\to", 趋近于: "\\to", 服从: "\\sim", "tends to": "\\to", "goes to": "\\to",
  推出: "\\Rightarrow", 能推出: "\\Rightarrow", 等价于: "\\Leftrightarrow", 当且仅当: "\\Leftrightarrow", 垂直于: "\\perp", 平行于: "\\parallel",
  "<=": "\\leq", ">=": "\\geq", "!=": "\\neq", "=>": "\\Rightarrow", "<=>": "\\Leftrightarrow", "≈": "\\approx",
  "=": "=", "<": "<", ">": ">",
  "is greater than or equal to": "\\geq", "is less than or equal to": "\\leq", "is not equal to": "\\neq", "is approximately": "\\approx",
  "approximately equals": "\\approx", "is equal to": "=", equals: "=", "is greater than": ">", "is less than": "<", "greater than": ">",
  "less than": "<", "belongs to": "\\in", "is in": "\\in", implies: "\\Rightarrow", "if and only if": "\\Leftrightarrow", "is proportional to": "\\propto",
};

/** A symbol asked for by itself (";;约等于", ";;属于"). */
export const SYMBOLS: Record<string, string> = {
  ...RELATIONS,
  正负: "\\pm", 正负号: "\\pm", 加减: "\\pm", 负正: "\\mp", 乘号: "\\times", 叉乘: "\\times", 点乘: "\\cdot", 除号: "\\div",
  并集: "\\cup", 并: "\\cup", 交集: "\\cap", 交: "\\cap", 补集: "^{\\complement}", 任意: "\\forall", 对任意: "\\forall", 对于任意: "\\forall",
  存在: "\\exists", 不存在: "\\nexists", 因为: "\\because", 所以: "\\therefore", 箭头: "\\rightarrow", 右箭头: "\\rightarrow", 左箭头: "\\leftarrow",
  双箭头: "\\Rightarrow", 趋于: "\\to", 映射到: "\\mapsto", 角: "\\angle", 角度: "\\angle", 度: "^\\circ", 度数: "^\\circ", 摄氏度: "^\\circ\\mathrm{C}",
  垂直: "\\perp", 平行: "\\parallel", 相似: "\\sim", 全等: "\\cong", 偏导: "\\partial", 偏导符号: "\\partial", 梯度: "\\nabla", 散度: "\\nabla \\cdot", 旋度: "\\nabla \\times", 拉普拉斯算子: "\\nabla^2", 概率: "P(§)", 期望符号: "\\mathbb{E}", 求和符号: "\\sum", 倒三角: "\\nabla",
  求和号: "\\sum", 积分号: "\\int", 二重积分: "\\iint", 三重积分: "\\iiint", 环路积分: "\\oint", 曲线积分: "\\oint", 省略号: "\\cdots",
  欧姆: "\\Omega", 千欧: "\\mathrm{k}\\Omega", 微法: "\\mu\\mathrm{F}", 毫安: "\\mathrm{mA}", 微秒: "\\mu\\mathrm{s}", 微米: "\\mu\\mathrm{m}",
  导数: "\\frac{dy}{dx}", 一阶导数: "\\frac{dy}{dx}", 二阶导数: "\\frac{d^{2}y}{dx^{2}}", 微分: "\\mathrm{d}", 上标: "^{§}", 下标: "_{§}", 撇: "'", 向量: "\\vec{§}", 平均值: "\\bar{§}", 估计值: "\\hat{§}", 绝对值: "\\left|§\\right|", 范数: "\\|§\\|",
  "plus or minus": "\\pm", "for all": "\\forall", "there exists": "\\exists", therefore: "\\therefore", because: "\\because",
  union: "\\cup", intersection: "\\cap", "right arrow": "\\rightarrow", degrees: "^\\circ", "degree celsius": "^\\circ\\mathrm{C}",
  nabla: "\\nabla", partial: "\\partial", ohm: "\\Omega", perpendicular: "\\perp", parallel: "\\parallel",
};
