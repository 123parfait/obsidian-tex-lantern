// Format the text already on the line: "123加粗", "把123变成斜体", "bold 123", "make 123 italic".
// verbs: may follow the text directly ("123加粗"). nouns: need a "变成 / as / into" word first ("123变成标题"),
// because "论文标题" on its own is just text.
export interface FormatWords { zhVerbs: string[]; zhNouns: string[]; enVerbs: string[]; enAfter: string[]; enNouns: string[] }
export const FORMAT_WORDS: Record<string, FormatWords> = {
  bold: { zhVerbs: ["加粗", "变粗", "粗体", "加黑", "黑体", "弄粗", "标粗"], zhNouns: ["粗体", "粗体字", "加粗"], enVerbs: ["bold", "embolden"], enAfter: ["bold", "in bold", "bolded"], enNouns: ["bold"] },
  italic: { zhVerbs: ["斜体", "变斜", "倾斜", "弄斜"], zhNouns: ["斜体", "斜体字"], enVerbs: ["italicize", "italicise", "italic"], enAfter: ["italic", "italics", "in italics", "in italic", "italicized"], enNouns: ["italic", "italics"] },
  highlight: { zhVerbs: ["高亮", "标亮", "标黄", "荧光", "涂黄"], zhNouns: ["高亮"], enVerbs: ["highlight"], enAfter: ["highlighted", "highlight"], enNouns: ["highlighted", "highlight"] },
  strike: { zhVerbs: ["划掉", "删除线", "加删除线", "划线", "作废"], zhNouns: ["删除线"], enVerbs: ["strike", "strikethrough", "strike through", "cross out"], enAfter: ["struck through", "strikethrough", "crossed out"], enNouns: ["strikethrough", "crossed out"] },
  "inline-code": { zhVerbs: [], zhNouns: ["行内代码", "代码", "代码字体", "代码格式", "等宽"], enVerbs: [], enAfter: ["as code", "in code", "as inline code"], enNouns: ["code", "inline code"] },
  link: { zhVerbs: ["加链接", "加双链"], zhNouns: ["链接", "双链", "内部链接"], enVerbs: ["link"], enAfter: ["as a link", "as link"], enNouns: ["a link", "link"] },
  heading: { zhVerbs: [], zhNouns: ["标题", "大标题", "小标题"], enVerbs: [], enAfter: ["as a heading", "as heading", "as a title", "as title"], enNouns: ["a heading", "heading", "a title", "title"] },
  todo: { zhVerbs: [], zhNouns: ["待办", "代办", "任务"], enVerbs: [], enAfter: ["as a todo", "as todo", "as a task", "as a to do"], enNouns: ["a todo", "todo", "a task", "a to do", "a checkbox"] },
  quote: { zhVerbs: [], zhNouns: ["引用", "引言"], enVerbs: ["quote"], enAfter: ["as a quote", "as quote"], enNouns: ["a quote", "quote"] },
  formula: { zhVerbs: [], zhNouns: ["公式", "数学公式"], enVerbs: [], enAfter: ["as math", "as a formula", "as formula"], enNouns: ["math", "a formula", "formula"] },
};
/** Words that turn the text into the next thing ("变成", "into"). */
export const ZH_INTO = ["变成", "改成", "弄成", "换成", "转成", "做成", "设成", "设为", "设置成", "作为", "当作", "当成", "变为", "改为", "转为", "加上", "标成", "标为"];
export const EN_MAKE = ["make", "turn", "set", "format", "mark", "change", "convert"];
/** Endings that show the line is a sentence about formatting, not a command ("这里需要加粗"). */
export const ZH_NOT_TEXT_END = ["需要", "应该", "要", "可以", "想", "得", "再", "也", "都", "不", "没", "没有", "会", "能", "了", "着", "过", "的", "地", "就", "还", "怎么", "如何", "怎样", "去", "来", "被", "给", "该", "必须", "不用", "别"];
export const ZH_NOT_TEXT_START = ["用", "把", "将", "这", "那", "请", "要", "了", "的", "得", "着", "过", "是", "很", "都", "也", "处理", "显示", "效果", "一下", "功能", "按钮", "怎么", "吗"];
export const EN_NOT_TEXT_END = ["is", "are", "was", "were", "be", "been", "being", "should", "must", "very", "too", "so", "and", "or", "the", "a", "an", "to", "not", "can", "will", "would", "could", "it's", "looks", "seems"];
export const EN_NOT_TEXT_START = ["of", "is", "was", "are", "and", "to", "for", "in", "on", "at", "with", "it", "this", "that", "these", "those", "them", "text", "the text", "everything", "all"];
