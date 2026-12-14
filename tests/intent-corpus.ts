// Lines people type to ask for a structure, with what should come out; and ordinary lines that must stay quiet.
// Used by src/features/intents/intents.test.ts, which prints the hit rate and the false-alarm rate.

/** [line, structure id] — id "format:<kind>" for "format the text on this line". */
export const ASKS: [string, string][] = [
  // tables
  ["表格", "table"], ["表", "table"], ["做个表格", "table"], ["帮我做一个表格", "table"], ["来一张表", "table"], ["插入表格", "table"], ["我要一个表格", "table"],
  ["表格三行五列", "table"], ["三行五列的表格", "table"], ["3行5列表格", "table"], ["五列三行的表格", "table"], ["3x5表格", "table"], ["3×5 的表格", "table"],
  ["做一个五行三列表格", "table"], ["帮我做一个三行五列的表格", "table"], ["表格 4行", "table"], ["对比表", "table"], ["biaoge", "table"],
  ["table", "table"], ["a table", "table"], ["make a table", "table"], ["insert a table", "table"], ["3x5 table", "table"], ["table 3 rows 5 cols", "table"],
  ["table with 3 rows and 5 columns", "table"], ["make a 3 by 5 table", "table"], ["i need a table", "table"], ["tabel", "table"], ["spreadsheet", "table"], ["comparison table", "table"],
  // to-dos
  ["待办", "todo"], ["代办", "todo"], ["待办清单", "todo"], ["代办事项", "todo"], ["任务清单", "todo"], ["清单", "todo"], ["购物清单", "todo"], ["今天要做的", "todo"],
  ["列一个待办", "todo"], ["5个待办", "todo"], ["写三个待办", "todo"], ["帮我列个清单吧", "todo"], ["打卡", "todo"], ["复选框", "todo"], ["daiban", "todo"],
  ["todo", "todo"], ["to-do", "todo"], ["to do list", "todo"], ["todo list", "todo"], ["task list", "todo"], ["checklist", "todo"], ["check list", "todo"], ["tasks", "todo"],
  ["waiting list", "todo"], ["wait list", "todo"], ["things to do", "todo"], ["reading list", "todo"], ["shopping list", "todo"], ["5 todos", "todo"],
  ["todo list with 5 items", "todo"], ["make a checklist", "todo"], ["cheklist", "todo"], ["grocery list", "todo"], ["action items", "todo"],
  ["已完成", "task-done"], ["done", "task-done"], ["completed task", "task-done"],
  // lists
  ["编号", "ol"], ["有序列表", "ol"], ["步骤", "ol"], ["列五个步骤", "ol"], ["numbered list", "ol"], ["steps", "ol"], ["ordered list", "ol"], ["5 steps", "ol"],
  ["列表", "ul"], ["要点", "ul"], ["列三个要点", "ul"], ["无序列表", "ul"], ["分点", "ul"], ["list", "ul"], ["bullet points", "ul"], ["bullets", "ul"], ["key points", "ul"], ["3 bullet points", "ul"],
  ["嵌套列表", "nested-list"], ["多级列表", "nested-list"], ["nested list", "nested-list"], ["outline", "nested-list"],
  // headings
  ["标题", "heading"], ["大标题", "heading"], ["三级标题", "heading"], ["3级标题", "heading"], ["写个二级标题", "heading"], ["标题3", "heading"], ["小标题", "heading"],
  ["heading", "heading"], ["h1", "heading"], ["h3", "heading"], ["heading 2", "heading"], ["level 3 heading", "heading"], ["title", "heading"], ["subtitle", "heading"], ["section", "heading"],
  // text style (as a template)
  ["加粗", "bold"], ["粗体", "bold"], ["bold", "bold"], ["bold text", "bold"], ["斜体", "italic"], ["italic", "italic"], ["italics", "italic"],
  ["删除线", "strike"], ["strikethrough", "strike"], ["strike through", "strike"], ["高亮", "highlight"], ["highlight", "highlight"], ["荧光笔", "highlight"],
  ["行内代码", "inline-code"], ["inline code", "inline-code"],
  // code
  ["代码", "code"], ["代码块", "code"], ["python代码块", "code"], ["python 代码", "code"], ["写一段js代码", "code"], ["c++代码", "code"], ["sql代码块", "code"],
  ["code", "code"], ["code block", "code"], ["codeblock", "code"], ["python code", "code"], ["code block in python", "code"], ["bash script", "code"], ["js snippet", "code"], ["c code", "code"],
  // quote and callouts
  ["引用", "quote"], ["名言", "quote"], ["quote", "quote"], ["blockquote", "quote"],
  ["提示框", "callout"], ["警告", "callout"], ["警告提示框", "callout"], ["注意事项", "callout"], ["小贴士", "callout"], ["信息框", "callout"], ["危险提示框", "callout"],
  ["例子提示框", "callout"], ["问题框", "callout"], ["可折叠的提示框", "callout"], ["折叠的警告框", "callout"],
  ["callout", "callout"], ["warning", "callout"], ["warning callout", "callout"], ["tip callout", "callout"], ["info box", "callout"], ["danger callout", "callout"],
  ["example callout", "callout"], ["foldable warning", "callout"], ["collapsible callout", "callout"], ["admonition", "callout"], ["note", "callout"],
  ["折叠框", "fold-callout"], ["spoiler", "fold-callout"],
  // math
  ["公式", "formula"], ["数学公式", "formula"], ["formula", "formula"], ["equation", "formula"], ["math", "formula"],
  ["大公式", "display-math"], ["公式块", "display-math"], ["block equation", "display-math"], ["display math", "display-math"],
  ["多行公式", "aligned"], ["对齐公式", "aligned"], ["推导过程", "aligned"], ["aligned equations", "aligned"], ["derivation", "aligned"],
  ["方程组", "equations"], ["联立方程", "equations"], ["system of equations", "equations"],
  ["矩阵", "matrix"], ["3x3矩阵", "matrix"], ["三阶矩阵", "matrix"], ["2乘3矩阵", "matrix"], ["matrix", "matrix"], ["3x3 matrix", "matrix"], ["2 by 2 matrix", "matrix"],
  ["行列式", "determinant"], ["determinant", "determinant"], ["分段函数", "piecewise"], ["piecewise function", "piecewise"], ["cases", "piecewise"],
  ["分数", "fraction"], ["fraction", "fraction"], ["根号", "sqrt"], ["square root", "sqrt"], ["求和", "sum"], ["summation", "sum"], ["积分", "integral"], ["integral", "integral"], ["极限", "limit"], ["limit", "limit"],
  // links and media
  ["链接", "link"], ["双链", "link"], ["link", "link"], ["wikilink", "link"], ["链接到标题", "heading-link"], ["link to heading", "heading-link"], ["块链接", "block-link"], ["block link", "block-link"],
  ["网址", "url-link"], ["超链接", "url-link"], ["外链", "url-link"], ["url", "url-link"], ["web link", "url-link"], ["hyperlink", "url-link"],
  ["嵌入笔记", "embed"], ["embed", "embed"], ["图片", "image"], ["插一张图片", "image"], ["截图", "image"], ["image", "image"], ["picture", "image"], ["insert an image", "image"],
  ["脚注", "footnote"], ["footnote", "footnote"], ["标签", "tag"], ["tag", "tag"], ["hashtag", "tag"],
  ["分割线", "hr"], ["分隔线", "hr"], ["横线", "hr"], ["divider", "hr"], ["horizontal line", "hr"], ["separator", "hr"],
  ["悄悄话", "comment"], ["隐藏文字", "comment"], ["comment", "comment"], ["hidden text", "comment"],
  ["块id", "block-id"], ["block id", "block-id"], ["换行", "line-break"], ["line break", "line-break"], ["点击展开", "details"], ["details", "details"],
  // diagrams
  ["流程图", "mermaid"], ["画个流程图", "mermaid"], ["flowchart", "mermaid"], ["flow chart", "mermaid"], ["diagram", "mermaid"], ["draw a flowchart", "mermaid"],
  ["时序图", "sequence"], ["sequence diagram", "sequence"], ["甘特图", "gantt"], ["gantt chart", "gantt"], ["饼图", "pie"], ["来个饼图吧", "pie"], ["pie chart", "pie"],
  ["思维导图", "mindmap"], ["画个思维导图", "mindmap"], ["mind map", "mindmap"], ["mindmap", "mindmap"], ["类图", "class-diagram"], ["class diagram", "class-diagram"],
  ["状态图", "state-diagram"], ["state diagram", "state-diagram"], ["er图", "er-diagram"], ["er diagram", "er-diagram"], ["时间线", "timeline"], ["timeline", "timeline"],
  ["搜索结果", "query"], ["search results", "query"],
  // politeness, width, punctuation
  ["请帮我做一个表格。", "table"], ["麻烦来个流程图", "mermaid"], ["ＴＡＢＬＥ", "table"], ["Please make a table", "table"], ["can you add a checklist", "todo"], ["give me a numbered list", "ol"],
  // format the text on the line
  ["123加粗", "format:bold"], ["加粗123", "format:bold"], ["把123加粗", "format:bold"], ["把123变粗", "format:bold"], ["123粗体", "format:bold"], ["重要的事情加粗", "format:bold"],
  ["把结论变成斜体", "format:italic"], ["结论斜体", "format:italic"], ["关键词高亮", "format:highlight"], ["高亮关键词", "format:highlight"], ["旧方案划掉", "format:strike"],
  ["npm install变成代码", "format:inline-code"], ["把第一章变成标题", "format:heading"], ["第一章变成标题", "format:heading"], ["买牛奶变成待办", "format:todo"],
  ["把学而时习之变成引用", "format:quote"], ["x^2变成公式", "format:formula"], ["勾股定理变成链接", "format:link"], ["把123设为标题", "format:heading"],
  ["123 bold", "format:bold"], ["bold 123", "format:bold"], ["make 123 bold", "format:bold"], ["key idea in bold", "format:bold"], ["make the conclusion italic", "format:italic"],
  ["highlight important dates", "format:highlight"], ["npm install as code", "format:inline-code"], ["turn chapter one into a heading", "format:heading"],
  ["buy milk as a todo", "format:todo"], ["old plan crossed out", "format:strike"], ["cross out old plan", "format:strike"],
];

/** Ordinary lines: nothing may be suggested. */
export const QUIET: string[] = [
  "我今天写了个表格", "这里需要加粗处理", "这里需要加粗", "我觉得这段应该加粗", "表格里的数据不对", "待办事项太多了做不完", "今天的任务完成了吗", "这个列表还要再改改",
  "老师说标题要居中", "代码写完了但是有bug", "我把公式抄错了", "第一章 绪论", "今天天气不错", "会议纪要", "我们讨论了三个问题", "下周一交报告",
  "流程图我明天再画", "这张图片很好看", "引用别人的话要注明出处", "图表显示销量上升", "我想想怎么写", "先这样吧", "明天继续", "参考了很多资料才写完",
  "这段代码运行很慢", "高亮显示很重要", "标签太多了", "分割线上面是摘要", "链接打不开", "这个矩阵是可逆的", "积分的结果是2", "求和公式推导如下",
  "三行代码就能解决", "表格三行五列太大了", "加粗的地方是重点", "用斜体表示变量", "把握重点", "这个方程组有唯一解", "我画了一个流程图给你看", "根号下面不能是负数",
  "I made a list of reasons", "Table 3 shows the results", "The table below lists the results", "We need to bold the title later", "This is bold", "Be bold",
  "Let me think about it", "The code is broken", "I wrote a script yesterday", "My shopping list is long", "Here is the plan for today", "The quote is from Einstein",
  "Notes from the meeting", "The matrix is invertible", "This equation has two roots", "Check the link below", "I took a screenshot", "The diagram shows the flow",
  "Tasks for the week are done", "A list of things I like", "Steps were taken to fix it", "The heading is too long", "Highlights of the trip", "Bold moves pay off",
  "Summary of the results", "In this section we discuss", "Hello world", "Dear John", "Thanks for your help", "See you tomorrow",
  "The integral converges", "Make sure to call mom", "Make it work", "Turn left at the corner", "Quote of the day", "Link to the paper is broken",
  "We should highlight the risks", "The text should be italic", "It is done when it is done", "Lists are useful", "Tables are hard", "Write more tests",
  "math is fun", "Formula One race", "The pie was delicious", "Timeline slipped by a week", "Search engines are useful", "Embed codes are long",
  "把这句话变成斜体", "把这段变成引用", "收到", "好的", "谢谢", "是的", "没问题", "我同意", "第二节", "附录", "参考文献如下", "致谢",
  "今天学了矩阵乘法", "这个公式我不会推", "他在黑板上画了个饼图", "清单上的东西都买了", "步骤一 打开软件", "编号要连续", "截图发我一下", "网址发你了",
];
