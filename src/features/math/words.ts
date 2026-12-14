// Plain words typed inside a formula → LaTeX (Tab replaces the word). Entries: [word, LaTeX, what it looks like].

// Chinese words typed inside a formula → LaTeX (Tab replaces the word).
export const ZH: [string, string, string][] = [
  ["阿尔法", "\\alpha", "α"], ["贝塔", "\\beta", "β"], ["伽马", "\\gamma", "γ"],
  ["德尔塔", "\\delta", "δ"], ["艾普西龙", "\\varepsilon", "ε"], ["西塔", "\\theta", "θ"],
  ["拉姆达", "\\lambda", "λ"], ["缪", "\\mu", "μ"], ["圆周率", "\\pi", "π"], ["派", "\\pi", "π"],
  ["西格玛", "\\sigma", "σ"], ["欧米伽", "\\omega", "ω"], ["菲", "\\varphi", "φ"],
  ["分数", "\\frac{§}{}", "分数 \\frac{分子}{分母}"], ["根号", "\\sqrt{§}", "根号 \\sqrt{}"],
  ["平方", "^{2}§", "平方 ^{2}"], ["立方根", "\\sqrt[3]{§}", "立方根 \\sqrt[3]{}"], ["平方根", "\\sqrt{§}", "平方根 \\sqrt{}"], ["开根号", "\\sqrt{§}", "开根号 \\sqrt{}"], ["立方", "^{3}§", "立方 ^{3}"],
  ["上标", "^{§}", "上标 ^{}"], ["下标", "_{§}", "下标 _{}"],
  ["求和", "\\sum_{§}^{}", "求和 \\sum_{下}^{上}"], ["连乘", "\\prod_{§}^{}", "连乘 \\prod"],
  ["积分", "\\int_{§}^{}", "积分 \\int_{下}^{上}"], ["极限", "\\lim_{§ \\to }", "极限 \\lim_{x\\to 0}"],
  ["无穷", "\\infty", "∞"], ["偏导", "\\partial", "∂"], ["梯度", "\\nabla", "∇"],
  ["大于等于", "\\geq", "≥"], ["小于等于", "\\leq", "≤"], ["不等于", "\\neq", "≠"],
  ["约等于", "\\approx", "≈"], ["正比于", "\\propto", "∝"], ["正负", "\\pm", "±"],
  ["加上", "+", "+"], ["减去", "-", "−"], ["乘以", "\\times", "×"], ["除以", "\\div", "÷"], ["等于", "=", "="],
  ["点乘", "\\cdot", "·"], ["乘", "\\times", "×"], ["除", "\\div", "÷"],
  ["属于", "\\in", "∈"], ["不属于", "\\notin", "∉"], ["任意", "\\forall", "∀"], ["存在", "\\exists", "∃"],
  ["推出", "\\Rightarrow", "⇒"], ["等价", "\\Leftrightarrow", "⇔"], ["趋向", "\\to", "→"],
  ["向量", "\\vec{§}", "向量 \\vec{}"], ["估计", "\\hat{§}", "估计值 \\hat{}"],
  ["平均", "\\bar{§}", "平均 \\bar{}"], ["粗体", "\\mathbf{§}", "粗体 \\mathbf{}"],
  ["实数集", "\\mathbb{R}", "ℝ"], ["期望", "\\mathbb{E}[§]", "期望 \\mathbb{E}[]"],
  ["对数", "\\log", "log"], ["自然对数", "\\ln", "ln"], ["正弦", "\\sin", "sin"], ["余弦", "\\cos", "cos"],
  ["省略号", "\\cdots", "⋯"], ["文字", "\\text{§}", "公式里写文字 \\text{}"],
  ["括号", "\\left( § \\right)", "自动变大的括号"],
  ["矩阵", "\\begin{pmatrix}\n§ & \\\\\n & \n\\end{pmatrix}", "矩阵：& 分列，\\\\ 分行"],
  ["分段", "\\begin{cases}\n§ & \\text{if } \\\\\n & \\text{otherwise}\n\\end{cases}", "分段函数"],
  ["对齐", "\\begin{aligned}\n§ &= \\\\\n&= \n\\end{aligned}", "多行对齐：& 对齐，\\\\ 换行"],
];


// English plain words typed inside a formula → LaTeX (same idea as ZH).
export const EN: [string, string, string][] = [
  ["squared", "^{2}§", "^{2}"], ["cubed", "^{3}§", "^{3}"], ["to the power", "^{§}", "^{}"],
  ["fraction", "\\frac{§}{}", "\\frac{}{}"], ["divided by", "\\div", "÷"],
  ["square root", "\\sqrt{§}", "\\sqrt{}"], ["root", "\\sqrt{§}", "\\sqrt{}"],
  ["subscript", "_{§}", "_{}"], ["superscript", "^{§}", "^{}"],
  ["summation", "\\sum_{§}^{}", "∑"], ["sum of", "\\sum_{§}^{}", "∑"], ["integral", "\\int_{§}^{}", "∫"],
  ["product of", "\\prod_{§}^{}", "∏"], ["limit", "\\lim_{§ \\to }", "lim"], ["infinity", "\\infty", "∞"],
  ["partial", "\\partial", "∂"], ["gradient", "\\nabla", "∇"],
  ["less than or equal", "\\leq", "≤"], ["greater than or equal", "\\geq", "≥"], ["not equal", "\\neq", "≠"],
  ["approximately", "\\approx", "≈"], ["proportional to", "\\propto", "∝"], ["plus minus", "\\pm", "±"],
  ["plus or minus", "\\pm", "±"], ["times", "\\times", "×"], ["dot product", "\\cdot", "·"],
  ["belongs to", "\\in", "∈"], ["element of", "\\in", "∈"], ["not in", "\\notin", "∉"],
  ["for all", "\\forall", "∀"], ["for every", "\\forall", "∀"], ["there exists", "\\exists", "∃"],
  ["implies", "\\Rightarrow", "⇒"], ["if and only if", "\\Leftrightarrow", "⇔"], ["tends to", "\\to", "→"],
  ["goes to", "\\to", "→"], ["vector", "\\vec{§}", "\\vec{}"], ["estimate", "\\hat{§}", "\\hat{}"],
  ["mean of", "\\bar{§}", "\\bar{}"], ["average", "\\bar{§}", "\\bar{}"], ["bold", "\\mathbf{§}", "\\mathbf{}"],
  ["real numbers", "\\mathbb{R}", "ℝ"], ["expectation", "\\mathbb{E}[§]", "𝔼[]"], ["expected value", "\\mathbb{E}[§]", "𝔼[]"],
  ["natural log", "\\ln", "ln"], ["logarithm", "\\log", "log"], ["sine", "\\sin", "sin"], ["cosine", "\\cos", "cos"],
  ["dots", "\\cdots", "⋯"], ["brackets", "\\left( § \\right)", "( )"],
  ["matrix", "\\begin{pmatrix}\n§ & \\\\\n & \n\\end{pmatrix}", "matrix"],
  ["piecewise", "\\begin{cases}\n§ & \\text{if } \\\\\n & \\text{otherwise}\n\\end{cases}", "cases"],
  ["align", "\\begin{aligned}\n§ &= \\\\\n&= \n\\end{aligned}", "aligned"],
];

// Pinyin typed with the input method still in English mode ("xpingfang") → the same as the Chinese word.
// Matched only as a whole pinyin word at the end (it may stick to a letter before it, like x).
export const PINYIN: [string, string][] = [
  ["pingfang", "平方"], ["lifang", "立方"], ["fenshu", "分数"], ["genhao", "根号"], ["qiuhe", "求和"],
  ["jifen", "积分"], ["jixian", "极限"], ["wuqiong", "无穷"], ["dayudengyu", "大于等于"],
  ["xiaoyudengyu", "小于等于"], ["budengyu", "不等于"], ["yuedengyu", "约等于"], ["shangbiao", "上标"],
  ["xiabiao", "下标"], ["xiangliang", "向量"], ["juzhen", "矩阵"], ["afa", "阿尔法"], ["aerfa", "阿尔法"],
];
