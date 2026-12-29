// Each piece of a sentence needs its own source (0.5.5, user 12-27: three cups nobody spoke of).
import { eq } from "./harness";
import { factsOf } from "../src/core/facts";

const look = (say: string, ...sources: string[]) => factsOf(say, sources).filter(f => f.missing.length).map(f => `${f.text.replace(/[，。,.]$/, "").trim()}: ${f.missing.join("/")}`);
const RUNS = "Each run was repeated five times with a thermocouple in the middle of the cup.";
eq("three cups stand nowhere, the rest does", look("3 只杯子，热电偶测温，每组重复 5 次。", RUNS), ["3 只杯子: 3"]);
// user 12-28: no lists of wordings. 三个参数 (named one by one in the source), 二次回归, 去掉首尾两天 and an invented 三只 look alike to a program
eq("…written in words it is not questioned here: that is for the second look by AI", [look("三只杯子，热电偶测温，每组重复 5 次。", RUNS), look("变化三个参数，共 19 组试验", "Speed, temperature and layer height were varied in 19 runs."), look("用二次回归模型拟合", "A quadratic regression model was fitted."), look("去掉首尾两天，取其余 7 天", "The first and last day were removed and the remaining 7 days averaged.")], [[], [], [], []]);
eq("one of a unit is said by naming it", [look("每增 1 h，OR 0.772", "each hour increment correlated with reduced odds (OR, 0.772)"), look("每增 1 h，OR 0.772", "each increment correlated with reduced odds (OR, 0.772)"), look("每升 1 g", "每升水里加了盐"), look("加热 2 h", "heated for hours")], [[], ["每增 1 h: 1 h"], ["每升 1 g: 1 g"], ["加热 2 h: 2 h"]]);
eq("a mark of a note glued to a unit is no power of it; a rate by its name", [look("用 90 °C 的水", "100 ml of hot water (90 °C26) were poured"), look("面积 5 mm2", "an area of 5 mm2"), look("测 C/10 至 3C 的倍率性能", "C-rate capability at C/10, C/5, C/3, 1C, and 3C was assessed"), look("测 C/20 的容量", "C-rate capability at C/10 and 3C was assessed")], [[], [], [], ["测 C/20 的容量: C/20"]]);
eq("…the pieces, to leave one out", factsOf("三只杯子，热电偶测温，每组重复 5 次。", [RUNS]).map(f => f.text), ["三只杯子，", "热电偶测温，", "每组重复 5 次。"]);
eq("…with another sentence that says it", [look("三只杯子，每组重复 5 次。", RUNS, "Three identical cups were used."), look("3 只杯子", RUNS, "We used 3 cups.")], [[], []]);
eq("changed by hand", look("每组重复 8 次。", RUNS), ["每组重复 8 次: 8 次"]);
eq("Chinese sources, digits and words", [look("分两组，每组 3 次。", "实验分为 2 组，每组重复三次。"), look("分 4 组。", "实验分为 2 组。")], [[], ["分 4 组: 4"]]);
eq("measured: with its unit", [look("降温 9 ℃，用时 600 s。", "the water cooled by 9 °C in ten minutes"), look("降温 9 ℃。", "9 cups of water"), look("用了 5 g。", RUNS)], [[], ["降温 9 ℃: 9 ℃"], ["用了 5 g: 5 g"]]);
eq("twice, triplicate", [look("重复 2 次", "measured twice"), look("测 3 次", "All samples were run in triplicate.")], [[], []]);
eq("no numbers", look("一种新方法，十分简单，第三组最好，万一失败就停。", RUNS), []);
eq("1,200 is one number", look("共 1,200 份样品，都合格。", "1200 samples"), []);
