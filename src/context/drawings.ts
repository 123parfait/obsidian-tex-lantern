// What is said to AI when a request asks for a drawing (0.5.5 灯笺 ⑨⑩⑫): which form it takes, so that it can be drawn
// and changed by hand afterwards. Nothing is added to a request that asks for none.

const PLAN = /甘特|进度图|时间线|时间轴|排期|\bgantt\b|\btimeline\b|progress chart/i;
const MAP = /思维导图|脑图|导图|mind ?-?map/i;
const SKETCH = /示意图|剖面|截面|剖视|结构图|构造图|原理图|装置图|cross.?section|schematic|\bsketch\b|\billustrat/i;
const DRAW = /^\s*(?:请|帮我|给我|麻烦)*\s*(?:画|绘制)(?!风|面)|(?:画|绘制)(?:一?[个张幅]|出)|\bdraw\b/i;
/** Drawn in other ways: code Obsidian draws, a table, a formula, a curve. */
const OTHER = /流程|时序|组织|类图|状态图|关系图|树状|目录|软件|程序|曲线|函数|折线|柱状|饼图|图表|表格|表$|矩阵|flow ?-?chart|sequence|class diagram|state diagram|\btree\b|\bchart\b|\bgraph\b|\bplot\b|curve|table|matrix|mermaid/i;

export const wantsSvg = (request: string) => !PLAN.test(request) && !MAP.test(request) && !OTHER.test(request) && (SKETCH.test(request) || DRAW.test(request));

export function drawingHint(request: string, today = new Date()): string {
  const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if (PLAN.test(request)) return `If a progress chart or timeline is wanted, reply with one \`\`\`mermaid block, a gantt with "dateFormat YYYY-MM-DD". Every task is one line "name :id, first day, end day", both written as YYYY-MM-DD, the end day being the day after the last one; no "after", no lengths, no "excludes". Ids are short latin words; no colon, comma, # or ; in a name. Add "axisFormat %m-%d", or for a plan longer than three months "axisFormat %Y-%m" and "tickInterval 1month". Today is ${day}.`;
  if (MAP.test(request)) return `If a mind map is wanted, reply with one \`\`\`mermaid block, a mindmap: "root((middle))" and the branches below it, two spaces more for each level, a few words each, no brackets or quotes inside the words.`;
  if (wantsSvg(request)) return `If a drawing of how something looks or is built is wanted, reply with one \`\`\`svg block and nothing else: one complete, well-formed <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 H">, right after it a <title> of a few words in the language of the request that says what is drawn (it becomes the name of the file), simple flat shapes with dark outlines on white, parts in believable proportions. Name the parts with <text> of at least 16 (in the language of the request, each name one <text>), beside the drawing, each with a thin line to its part; names never overlap each other or the drawing, and stay inside the viewBox. No script, style sheet, foreignObject, image or link. (A flowchart is a \`\`\`mermaid block instead.)`;
  return "";
}
