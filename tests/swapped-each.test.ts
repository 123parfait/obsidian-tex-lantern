// A rewrite that says a number of something else, or lets two numbers change places (from the code review of t-patch
// 0114). named = the change is listed before it goes in; quiet = nothing is listed (only that the order changed, if so).
import { eq } from "./harness";
import { numberChanges } from "../src/core/number-changes";

const PAIRS: ["named" | "quiet", string, string, string?][] = [
  ["named", "每公斤 10 元，每斤包装费 2 元。", "每斤 10 元，每公斤包装费 2 元。"], ["named", "每天跑 5 km，每周骑 20 km。", "每周跑 5 km，每天骑 20 km。"], ["named", "每天跑 5 km，每周骑 20 km。", "每天跑 5 km，骑 20 km。"],
  ["named", "每天跑 5 km，每周骑 20 km。", "每天跑 5 km，每天骑 20 km。"], ["named", "每天跑 5 km，每周骑 20 km。", "每周跑 5 km，每周骑 20 km。"], ["named", "每天喝 2 L，每次 200 mL。", "每次喝 2 L，每天 200 mL。"],
  ["named", "每天 2 次，每次 15 g。", "每次 2 次，每天 15 g。"], ["named", "每天 2 次，每次 15 g。", "每天 2 次，每天 15 g。"], ["named", "每天 2 次，每次 15 g。", "每天 2 次，15 g。"], ["named", "每次 15 g。", "每天 15 g。"],
  ["named", "每次 15 g。", "一共 15 g。"], ["named", "每人 80 元，每桌 800 元。", "每桌 80 元，每人 800 元。"], ["named", "每天跑 5 km，周末骑 20 km。", "跑 5 km，每天骑 20 km。"], ["named", "每天跑 5 km，总共 20 km。", "总共 5 km，每天 20 km。"],
  ["named", "每天跑 5 km，总共 20 km。", "每天跑 5 km，每天 20 km。"], ["named", "每天跑 5 km；总共 20 km。", "总共 5 km；每天 20 km。"], ["named", "流速 6 L/min，每小时补 10 L。", "流速 6 L/h，每分钟补 10 L。"],
  ["named", "流速 6 L/min，每小时补 10 L。", "流速 6 L，每小时每分钟补 10 L。"], ["named", "6 L/min", "6 L/h"], ["named", "5 mg/kg", "5 mg"], ["named", "5 mg/kg", "5 mg/天"], ["named", "日均 5 km。", "周均 5 km。"],
  ["named", "人均 80 元。", "一共 80 元。"], ["named", "每两天 5 km。", "每天 5 km。"], ["named", "每隔一天 5 km。", "每天 5 km。"], ["named", "每 2 天 5 km。", "每 3 天 5 km。"], ["named", "每 100 g 含糖 5 g。", "含糖 5 g。"],
  ["named", "每半小时 5 km。", "每小时 5 km。"], ["named", "每天跑五公里。", "每周跑五公里。"], ["named", "每天 5000 步。", "每周 5000 步。"], ["named", "每天 3000。", "每月 3000。"], ["named", "一天 5 km。", "一周 5 km。"],
  ["named", "一天跑 5 km。", "一小时跑 5 km。"], ["named", "5 km a day", "5 km a week"], ["named", "每公斤 10 元，每斤 5 元。", "每斤 10 元，每公斤 5 元。"], ["named", "每公斤 10 元，运费 2 元。", "运费 10 元，每公斤 2 元。", "语气正式一点"],
  ["named", "每公斤 10 元，运费每单 8 元。", "每单 10 元，运费每公斤 8 元。", "把每单的写清楚"], ["named", "每公斤 10 元，每单 8 元。", "每单 10 元，每单 8 元。", "每单的说清楚一点"], ["named", "| 每天 | 5 km |", "| 每周 | 5 km |"],
  ["named", "| 距离（km/天） |\n| 5 |", "| 距离（km/周） |\n| 5 |"], ["quiet", "每天跑 5 km，每周骑 20 km。", "每天跑 5 km，每周还骑 20 km。"], ["quiet", "每天跑 5 km，每周骑 20 km。", "每周骑 20 km，每天跑 5 km。"],
  ["quiet", "每公斤 10 元，运费 2 元。", "运费 2 元，每公斤 10 元。"], ["quiet", "每天 2 次，每次 15 g。", "每天分 2 次吃，每次吃 15 g。"], ["quiet", "跑步：每天 5 km。", "每天坚持跑步，距离是 5 km。"],
  ["quiet", "每天早上粉 15 g，水 240 g。", "每天早上用 15 g 粉和 240 g 水。"], ["named", "每周总结一次。", "每月总结一次。"], ["quiet", "每周总结一次。", "每月总结一次。", "改成每月"], ["quiet", "| 每天 | 5 km |", "| 每日 | 5 km |"],
  ["quiet", "| 每天 | 5 km |\n| 每周 | 20 km |", "| 每周 | 20 km |\n| 每天 | 5 km |"], ["quiet", "每个步骤都写清楚。", "每一步都写清楚。"], ["named", "每公斤 10 元，每斤 5 元，运费 3 元。", "每公斤 10 元，每斤 3 元，运费 5 元。"],
  ["quiet", "每分钟流出 6 L，一共 60 L。", "每秒流出 100 mL，一共 60 L。"],
  // the unit in the head of a table, and a 每天 in one of its rows (code review of t-patch 0115); "moved" is seen too
  ["named", "每公斤 10 元，每单 8 元。", "每单 10 元，每单 8 元。", "每单的说清楚一点"], ["named", "每公斤 10 元。", "每斤 10 元。", "把每公斤的价钱说清楚"], ["named", "每天跑 5 km。每周骑 20 km。", "每周跑 5 km。每天骑 20 km。"],
  ["named", "每天跑 5 km。每周骑 20 km。", "每天跑 5 km。每天骑 20 km。"], ["named", "每天跑 5 km。\n每天骑 20 km。", "每天跑 5 km。\n每周骑 20 km。"], ["named", "| 每天 | 5 km |\n| 每周 | 20 km |", "| 每周 | 5 km |\n| 每天 | 20 km |"],
  ["named", "| 每天 | 5 km |\n| 每周 | 20 km |", "| 每天 | 5 km |\n| 每天 | 20 km |"], ["named", "| 距离（km/天） | 时间（min/周） |\n| 5 | 30 |", "| 距离（km/周） | 时间（min/天） |\n| 5 | 30 |"],
  ["named", "| 质量（mg） |\n| 5 |", "| 质量（g） |\n| 5 |"], ["named", "| 流速（L/min） |\n| 5 |", "| 流速（L/h） |\n| 5 |"], ["named", "| 流速（L/min） |\n| 5 |", "| 流速（mL/min） |\n| 5 |"],
  ["named", "| 流速（L/min） |\n| 5 |", "| 流量（L） |\n| 5 |"], ["named", "每两天 5 km。", "每天 5 km。"], ["named", "每两天 5 km。", "每两周 5 km。"], ["named", "每两 5 元。", "每斤 5 元。"], ["named", "每三天 5 km。", "每两天 5 km。"],
  ["named", "每天跑 5 km，每周骑 20 km，每月游 2 km。", "每周跑 5 km，每月骑 20 km，每天游 2 km。"], ["named", "每天跑 5 km，每周跑 5 km。", "每周跑 5 km，每周跑 5 km。"], ["named", "每天用粉 15 g，每次 15 g。", "每次用粉 15 g，每次 15 g。"],
  ["named", "每天跑 5 km，改成 6 km。", "每周跑 5 km，改成 6 km。", "把 6 km 写明白"], ["named", "每天跑 5 km。", "每周跑 6 km。", "把 5 改成 6"], ["named", "每天跑 5 km，骑 20 km。", "每周跑 6 km，骑 20 km。", "把 5 改成 6"],
  ["named", "每天 2 杯，每杯 15 g。", "每杯 2 杯，每天 15 g。"], ["named", "每小时 60 km。", "60 km/天。"], ["named", "粉 15 g，每天喝。", "粉 15 g，每周喝。"], ["named", "每天喝咖啡，粉 15 g，水 240 g。", "每周喝咖啡，粉 15 g，水 240 g。"],
  ["named", "每天喝咖啡，粉 15 g，水 240 g。", "每天喝咖啡，粉 16 g，水 240 g。"], ["named", "每天喝咖啡，粉 15 g。", "每周喝咖啡，粉 16 g。", "把 15 g 改成 16 g"], ["quiet", "每天跑 5 km。", "每日跑 5 km。"], ["quiet", "每星期跑 5 km。", "每周跑 5 km。"],
  ["quiet", "每个月 3000 元。", "每月 3000 元。"], ["quiet", "每天跑 5 km，共 6 天。", "每天跑 5 km，一共跑了 6 天。"], ["quiet", "每天都要跑步，每天 5 km。", "每天跑步 5 km。"], ["quiet", "跑步每天 5 km，每天坚持。", "跑步每天 5 km，天天坚持。"],
  ["quiet", "| 每天 | 5 km |", "| 每天 | 5 km | 跑步 |"], ["named", "| 质量（mg） | 体积（mL） |\n| 5 | 6 |", "| 质量（mL） | 体积（mg） |\n| 5 | 6 |"], ["quiet", "| 质量（mg） |\n| 5 |", "| 质量 (mg) | 备注 |\n| 5 | 早上 |"],
  ["quiet", "| 质量（mg） |\n| 5 |", "| 重量（mg） |\n|---|\n| 5 |"], ["named", "| 早上 | 质量（mg） |\n|---|---|\n| 粉 | 5 |", "| 早上 | 质量（g） |\n|---|---|\n| 粉 | 5 |"],
  ["quiet", "| 早上 | 质量（mg） |\n|---|---|\n| 粉 | 5 |", "| 早上 | 质量（g） |\n|---|---|\n| 粉 | 0.005 |"], ["named", "| 早上 | 质量（mg） |\n|---|---|\n| 粉 | 5 |", "| 早上 | 质量 |\n|---|---|\n| 粉 | 5 |"],
  ["quiet", "| 早上 | 质量（mg） |\n|---|---|\n| 粉 | 5 |", "| 早上 | 质量 |\n|---|---|\n| 粉 | 5 mg |"], ["quiet", "| 时间 | 粉 (g) |\n|---|---|\n| 早上 | 15 |\n| 下午 | 18 |", "早上粉 15 g，下午粉 18 g。"],
  ["quiet", "早上粉 15 g，下午粉 18 g。", "| 时间 | 粉 (g) |\n|---|---|\n| 早上 | 15 |\n| 下午 | 18 |"], ["named", "萃取率（%）：19.8", "萃取率（‰）：19.8"],
];
for (const [want, old, neu, asked] of PAIRS) {
  const r = numberChanges(old, neu, asked);
  eq(`${want}: ${old} → ${neu}${asked ? ` (${asked})` : ""}`, r && (r.gone.length + r.came.length > 0 || (r.moved && want === "named")) ? "named" : "quiet", want);
}
eq("a 每天 in a table, away from its number, is shown as it is written", numberChanges("| 每天 | 5 km |", "| 每周 | 5 km |"), { gone: ["每天"], came: ["每周"], moved: false });
