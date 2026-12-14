// Words around a request that don't change what is asked ("帮我做一个…", "make a …"), and the words that
// fill in a detail: callout colors, code languages. Plain data; parse.ts uses it.

/** Said before the thing itself. Longest first is not needed: parse.ts sorts them. */
export const LEAD_ZH = [
  "请你", "请", "麻烦你", "麻烦", "帮我", "帮忙", "替我", "给我", "我要", "我想要", "我想", "我需要", "需要", "想要", "要",
  "来一个", "来一张", "来一段", "来个", "弄一个", "弄个", "搞一个", "搞个", "做一个", "做一张", "做个", "写一个", "写一段", "写个",
  "画一个", "画一张", "画个", "画", "加一个", "加一条", "加一段", "加个", "加上", "添加一个", "添加", "插入一个", "插入一张", "插入", "插一个", "插一张", "插个",
  "新建一个", "新建", "建一个", "建个", "生成一个", "生成", "列一个", "列个", "列出", "放一个", "放个", "整一个", "整个",
  "一个", "一张", "一段", "一条", "一份", "一组", "个", "张", "段", "份",
];
/** Verbs that may sit right before a number ("列三个要点", "写5个待办"). */
export const VERB_BEFORE_NUMBER_ZH = ["列", "写", "做", "画", "加", "插", "来", "弄", "搞", "建", "放", "添", "整"];
export const TRAIL_ZH = ["吧", "呗", "一下", "呀", "啊", "哈", "哦", "嘛", "啦", "谢谢", "出来", "给我"];

export const LEAD_EN = [
  "please", "pls", "can you", "could you", "would you", "i need", "i want", "i'd like", "id like", "i would like", "give me", "gimme",
  "let's", "lets", "let me", "make", "create", "add", "insert", "new", "write", "draw", "start", "build", "put", "type", "need", "want", "generate",
  "a", "an", "the", "some", "me", "my", "another", "quick", "simple", "basic", "empty", "blank",
];
export const TRAIL_EN = ["please", "pls", "thanks", "thank you", "for me", "here", "now"];

/** Callout colors (Obsidian's callout types) and the words people use for them. */
export const CALLOUT_KINDS: Record<string, { zh: string; en: string; words: string[] }> = {
  note: { zh: "备注", en: "note", words: ["note", "notes", "笔记", "备注", "便签"] },
  abstract: { zh: "摘要", en: "summary", words: ["abstract", "summary", "tldr", "tl;dr", "摘要", "概要", "总结", "小结"] },
  info: { zh: "信息", en: "info", words: ["info", "information", "信息", "说明", "提醒"] },
  todo: { zh: "待办", en: "to-do", words: ["todo", "待办", "任务"] },
  tip: { zh: "小贴士", en: "tip", words: ["tip", "tips", "hint", "important", "小贴士", "贴士", "技巧", "提示", "重要", "窍门"] },
  success: { zh: "完成", en: "success", words: ["success", "check", "done", "成功", "完成", "正确"] },
  question: { zh: "问题", en: "question", words: ["question", "help", "faq", "问题", "疑问", "提问", "常见问题"] },
  warning: { zh: "警告", en: "warning", words: ["warning", "caution", "attention", "警告", "警示", "注意", "注意事项", "小心"] },
  failure: { zh: "失败", en: "failure", words: ["failure", "fail", "missing", "失败", "缺失", "错误示范"] },
  danger: { zh: "危险", en: "danger", words: ["danger", "error", "危险", "错误", "严重"] },
  bug: { zh: "bug", en: "bug", words: ["bug", "缺陷", "故障"] },
  example: { zh: "例子", en: "example", words: ["example", "examples", "例子", "示例", "举例", "例题", "样例"] },
  quote: { zh: "引用", en: "quote", words: ["quote", "cite", "引用", "名言"] },
};
/** Kinds that may stand alone as the whole request ("警告" alone = a warning box). */
export const BARE_KINDS = ["warning", "caution", "attention", "danger", "tip", "tips", "警告", "警示", "注意", "注意事项", "危险", "小贴士", "贴士", "技巧", "提示", "备注", "note", "info box"];
/** Words that make a callout foldable. */
export const FOLD_WORDS = ["可折叠的", "可折叠", "能折叠的", "能折叠", "折叠的", "折叠", "能收起的", "能收起", "收起", "foldable", "collapsible", "collapsed", "folded", "fold"];

/** Code languages: what to write after ``` and the name shown in the hint. */
export const CODE_LANGS: Record<string, { tag: string; name: string }> = {
  python: { tag: "python", name: "Python" }, py: { tag: "python", name: "Python" }, "派森": { tag: "python", name: "Python" },
  javascript: { tag: "javascript", name: "JavaScript" }, js: { tag: "js", name: "JavaScript" },
  typescript: { tag: "ts", name: "TypeScript" }, ts: { tag: "ts", name: "TypeScript" },
  java: { tag: "java", name: "Java" }, "c++": { tag: "cpp", name: "C++" }, cpp: { tag: "cpp", name: "C++" }, "c#": { tag: "csharp", name: "C#" },
  csharp: { tag: "csharp", name: "C#" }, c: { tag: "c", name: "C" }, go: { tag: "go", name: "Go" }, golang: { tag: "go", name: "Go" },
  rust: { tag: "rust", name: "Rust" }, ruby: { tag: "ruby", name: "Ruby" }, php: { tag: "php", name: "PHP" }, swift: { tag: "swift", name: "Swift" },
  kotlin: { tag: "kotlin", name: "Kotlin" }, sql: { tag: "sql", name: "SQL" }, bash: { tag: "bash", name: "Bash" }, shell: { tag: "bash", name: "Shell" },
  sh: { tag: "bash", name: "Shell" }, powershell: { tag: "powershell", name: "PowerShell" }, cmd: { tag: "bat", name: "CMD" },
  html: { tag: "html", name: "HTML" }, css: { tag: "css", name: "CSS" }, json: { tag: "json", name: "JSON" }, yaml: { tag: "yaml", name: "YAML" },
  xml: { tag: "xml", name: "XML" }, markdown: { tag: "markdown", name: "Markdown" }, latex: { tag: "latex", name: "LaTeX" },
  r: { tag: "r", name: "R" }, matlab: { tag: "matlab", name: "MATLAB" }, lua: { tag: "lua", name: "Lua" }, dart: { tag: "dart", name: "Dart" },
  scala: { tag: "scala", name: "Scala" }, haskell: { tag: "haskell", name: "Haskell" }, julia: { tag: "julia", name: "Julia" },
};
