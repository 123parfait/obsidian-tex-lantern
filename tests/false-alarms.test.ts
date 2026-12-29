// Right sentences AI may well write about a note, on many subjects: how many of them get an orange mark for nothing
// (0.5.5, user 12-27: too many warnings were wrong)? At most 3 in 100. Written before the checker was tried on them.
import { eq } from "./harness";
import { readTags } from "../src/context/cite";
import { checkAnswer, piecesWithTags } from "../src/services/answer-check";

/** A note, and answers about it. 「…」 behind | = the sentence quoted; = … is a <calc>. */
const CASES: [string, string[]][] = [
  ["周一跑步 5.2 km，用时 31 分钟，平均心率 148 次/分。\n周三跑步 8 km，用时 50 分钟，平均心率 152 次/分。\n周六骑车 32 km，用时 1 小时 20 分钟。", [
    "周一跑了 5.2 km|周一跑步 5.2 km，用时 31 分钟，平均心率 148 次/分。", "周三的心率比周一高 4 次/分|周一跑步 5.2 km，用时 31 分钟，平均心率 148 次/分。|周三跑步 8 km，用时 50 分钟，平均心率 152 次/分。",
    "两次跑步一共 13.2 km|周一跑步 5.2 km，用时 31 分钟，平均心率 148 次/分。|周三跑步 8 km，用时 50 分钟，平均心率 152 次/分。=5.2 km + 8 km = 13.2 km", "周六骑车用了 80 分钟|周六骑车 32 km，用时 1 小时 20 分钟。",
    "骑车的平均速度是 24 km/h|周六骑车 32 km，用时 1 小时 20 分钟。=32 km / 80 分钟 = 24 km/h", "周一那次每公里约 6 分钟|周一跑步 5.2 km，用时 31 分钟，平均心率 148 次/分。=31 / 5.2 = 5.96 分钟", "周三跑了将近一小时|周三跑步 8 km，用时 50 分钟，平均心率 152 次/分。",
    "周六骑了 30 多公里|周六骑车 32 km，用时 1 小时 20 分钟。", "三次里骑车距离最长，有 32 km|周六骑车 32 km，用时 1 小时 20 分钟。", "周三比周一多跑 2.8 km|周一跑步 5.2 km，用时 31 分钟，平均心率 148 次/分。|周三跑步 8 km，用时 50 分钟，平均心率 152 次/分。"]],
  ["| 品种 | 株高 (cm) | 结果数 | 单果重 (g) |\n|---|---|---|---|\n| 红樱 | 142 | 86 | 18 |\n| 黄梨 | 128 | 64 | 25 |\n| 黑珠 | 155 | 71 | 22 |", [
    "红樱的株高是 142 cm|| 红樱 | 142 | 86 | 18 |", "黑珠最高，有 155 cm|| 黑珠 | 155 | 71 | 22 |", "黄梨的单果重 25 g，是三种里最重的|| 黄梨 | 128 | 64 | 25 |",
    "红樱每株约 1548 g|| 红樱 | 142 | 86 | 18 |=86 * 18 = 1548 g", "黄梨比黑珠矮 27 cm|| 黄梨 | 128 | 64 | 25 ||| 黑珠 | 155 | 71 | 22 |=155-128 = 27 cm", "三种的平均株高约 141.7 cm|| 红樱 | 142 | 86 | 18 ||| 黄梨 | 128 | 64 | 25 ||| 黑珠 | 155 | 71 | 22 |=(142+128+155)/3 = 141.7 cm",
    "红樱结果最多，单果却最轻，只有 18 g|| 红樱 | 142 | 86 | 18 |", "黑珠的单果重 22 g，比红樱重 4 g|| 黑珠 | 155 | 71 | 22 ||| 红樱 | 142 | 86 | 18 |", "株高都在 120 cm 以上|| 黄梨 | 128 | 64 | 25 |", "黄梨和黑珠的单果重分别是 25 g 和 22 g|| 黄梨 | 128 | 64 | 25 ||| 黑珠 | 155 | 71 | 22 |"]],
  ["房租每月 3200 元，水电约 180 元，网费 60 元。\n上个月餐饮花了 1450 元，这个月 1620 元。\n工资到账 9800 元。", [
    "每月固定支出是 3440 元|房租每月 3200 元，水电约 180 元，网费 60 元。=3200+180+60 = 3440 元", "餐饮这个月比上个月多 170 元|上个月餐饮花了 1450 元，这个月 1620 元。", "餐饮涨了约 12%|上个月餐饮花了 1450 元，这个月 1620 元。=(1620-1450)/1450*100 = 11.7%",
    "房租一年是 38400 元|房租每月 3200 元，水电约 180 元，网费 60 元。=3200*12 = 38400 元", "房租占工资的 32.7%|房租每月 3200 元，水电约 180 元，网费 60 元。|工资到账 9800 元。=3200/9800*100 = 32.7%", "两个月的餐饮合计 3070 元|上个月餐饮花了 1450 元，这个月 1620 元。",
    "工资是房租的 3 倍左右|工资到账 9800 元。|房租每月 3200 元，水电约 180 元，网费 60 元。=9800/3200 = 3.06", "网费最便宜，每月 60 元|房租每月 3200 元，水电约 180 元，网费 60 元。", "上个月餐饮不到 1500 元|上个月餐饮花了 1450 元，这个月 1620 元。", "假设每月都花 1620 元，一年餐饮要 19440 元|上个月餐饮花了 1450 元，这个月 1620 元。=1620*12 = 19440 元"]],
  ["The sample was heated to 450 °C at 10 °C/min and held for 2 h.\nMass before: 12.40 g. Mass after: 11.78 g.\nThe control lost 0.05 g.", [
    "The sample was held at 450 °C for 2 h.|The sample was heated to 450 °C at 10 °C/min and held for 2 h.", "It lost 0.62 g.|Mass before: 12.40 g. Mass after: 11.78 g.=12.40 - 11.78 = 0.62 g", "That is a loss of 5%.|Mass before: 12.40 g. Mass after: 11.78 g.=(12.40-11.78)/12.40*100 = 5%",
    "The control lost only 0.05 g.|The control lost 0.05 g.", "It was held for 120 min.|The sample was heated to 450 °C at 10 °C/min and held for 2 h.", "The heating rate was 10 °C/min.|The sample was heated to 450 °C at 10 °C/min and held for 2 h.", "The sample lost more than 0.6 g.|Mass before: 12.40 g. Mass after: 11.78 g.",
    "The final mass was about 11.8 g.|Mass before: 12.40 g. Mass after: 11.78 g.", "The control lost 50 mg.|The control lost 0.05 g.", "The sample lost over 12 times as much as the control.|Mass before: 12.40 g. Mass after: 11.78 g.|The control lost 0.05 g.=(12.40-11.78)/0.05 = 12.4"]],
  ["第 1 组服药 20 mg，每天 2 次，共 7 天，有效 18 人，无效 6 人。\n第 2 组服安慰剂，有效 9 人，无效 15 人。\n平均年龄 46.3 岁。", [
    "第 1 组的有效率是 75%|第 1 组服药 20 mg，每天 2 次，共 7 天，有效 18 人，无效 6 人。=18/(18+6)*100 = 75%", "第 2 组的有效率是 37.5%|第 2 组服安慰剂，有效 9 人，无效 15 人。=9/(9+15)*100 = 37.5%", "第 1 组每人每天服药 40 mg|第 1 组服药 20 mg，每天 2 次，共 7 天，有效 18 人，无效 6 人。=20*2 = 40 mg",
    "疗程内每人共服 280 mg|第 1 组服药 20 mg，每天 2 次，共 7 天，有效 18 人，无效 6 人。=20*2*7 = 280 mg", "两组各有 24 人|第 1 组服药 20 mg，每天 2 次，共 7 天，有效 18 人，无效 6 人。|第 2 组服安慰剂，有效 9 人，无效 15 人。", "第 1 组有效人数是第 2 组的 2 倍|第 1 组服药 20 mg，每天 2 次，共 7 天，有效 18 人，无效 6 人。|第 2 组服安慰剂，有效 9 人，无效 15 人。=18/9 = 2",
    "疗程为一周，即 7 天|第 1 组服药 20 mg，每天 2 次，共 7 天，有效 18 人，无效 6 人。", "受试者平均年龄 46.3 岁|平均年龄 46.3 岁。", "平均年龄 46 岁左右|平均年龄 46.3 岁。", "用药组的有效率高出 37.5 个百分点|第 1 组服药 20 mg，每天 2 次，共 7 天，有效 18 人，无效 6 人。|第 2 组服安慰剂，有效 9 人，无效 15 人。=18/24*100 - 9/24*100 = 37.5 个百分点"]],
  ["电池标称 3.7 V，容量 2600 mAh。\n常温放电 4.8 小时，低温放电 3.1 小时。\n充电从 20% 到 80% 用了 45 分钟。", [
    "电池的能量约 9.62 Wh|电池标称 3.7 V，容量 2600 mAh。=3.7 V * 2600 mAh = 9.62 Wh", "低温下少用了 1.7 小时|常温放电 4.8 小时，低温放电 3.1 小时。", "低温续航只有常温的 65% 左右|常温放电 4.8 小时，低温放电 3.1 小时。=3.1/4.8*100 = 64.6%", "45 分钟充进了 60% 的电|充电从 20% 到 80% 用了 45 分钟。=80%-20% = 60%",
    "容量是 2.6 Ah|电池标称 3.7 V，容量 2600 mAh。", "常温能用将近 5 小时|常温放电 4.8 小时，低温放电 3.1 小时。", "充到 80% 不到一小时，只要 45 分钟|充电从 20% 到 80% 用了 45 分钟。", "常温放电的平均电流约 542 mA|电池标称 3.7 V，容量 2600 mAh。|常温放电 4.8 小时，低温放电 3.1 小时。=2600/4.8 = 541.7 mA",
    "低温放电时间为 3.1 小时，即 186 分钟|常温放电 4.8 小时，低温放电 3.1 小时。", "续航下降了 35%|常温放电 4.8 小时，低温放电 3.1 小时。=(4.8-3.1)/4.8*100 = 35%"]],
  ["2023 年全馆借阅 12,480 册次，2024 年 15,600 册次。\n其中 2024 年小说占 42%。\n开放时间为 8:30–21:00。", [
    "2024 年比 2023 年多借 3120 册次|2023 年全馆借阅 12,480 册次，2024 年 15,600 册次。=15600-12480 = 3120 册次", "增长了 25%|2023 年全馆借阅 12,480 册次，2024 年 15,600 册次。=(15600-12480)/12480*100 = 25%", "2024 年小说约 6552 册次|2023 年全馆借阅 12,480 册次，2024 年 15,600 册次。|其中 2024 年小说占 42%。=15600*42% = 6552 册次",
    "每天开放 12.5 小时|开放时间为 8:30–21:00。=21-8.5 = 12.5 小时", "小说占比超过四成，为 42%|其中 2024 年小说占 42%。", "非小说类占 58%|其中 2024 年小说占 42%。=100%-42% = 58%", "2024 年平均每月借出 1300 册次|2023 年全馆借阅 12,480 册次，2024 年 15,600 册次。=15600/12 = 1300 册次",
    "两年合计 28,080 册次|2023 年全馆借阅 12,480 册次，2024 年 15,600 册次。", "2023 年借阅 12480 册次|2023 年全馆借阅 12,480 册次，2024 年 15,600 册次。", "2024 年借阅超过 1.5 万册次|2023 年全馆借阅 12,480 册次，2024 年 15,600 册次。"]],
  ["面团：面粉 500 g，水 325 g，盐 10 g，酵母 3 g。\n第一次发酵 90 分钟，第二次 40 分钟。\n烤箱预热到 230 ℃，烤 25 分钟，中途降到 210 ℃。", [
    "含水量是 65%|面团：面粉 500 g，水 325 g，盐 10 g，酵母 3 g。=325/500*100 = 65%", "盐是面粉的 2%|面团：面粉 500 g，水 325 g，盐 10 g，酵母 3 g。=10/500 = 2%", "两次发酵共 130 分钟|第一次发酵 90 分钟，第二次 40 分钟。", "发酵总共要两个多小时，即 130 分钟|第一次发酵 90 分钟，第二次 40 分钟。=90+40 = 130 分钟",
    "中途温度降低 20 ℃|烤箱预热到 230 ℃，烤 25 分钟，中途降到 210 ℃。", "面团总重 838 g|面团：面粉 500 g，水 325 g，盐 10 g，酵母 3 g。=500+325+10+3 = 838 g", "如果面粉改成 1 kg，水要 650 g|面团：面粉 500 g，水 325 g，盐 10 g，酵母 3 g。=325*2 = 650 g", "第一次发酵 1.5 小时|第一次发酵 90 分钟，第二次 40 分钟。",
    "先用 230 ℃ 烤，再降到 210 ℃|烤箱预热到 230 ℃，烤 25 分钟，中途降到 210 ℃。", "从发酵到出炉约 155 分钟|第一次发酵 90 分钟，第二次 40 分钟。|烤箱预热到 230 ℃，烤 25 分钟，中途降到 210 ℃。=90+40+25 = 155 分钟"]],
  ["### 甲地\n年降水量 620 mm，年均气温 11.4 ℃。\n### 乙地\n年降水量 1480 mm，年均气温 17.9 ℃。", [
    "甲地的年降水量是 620 mm|年降水量 620 mm，年均气温 11.4 ℃。", "乙地比甲地暖 6.5 ℃|年降水量 620 mm，年均气温 11.4 ℃。|年降水量 1480 mm，年均气温 17.9 ℃。", "乙地的降水是甲地的 2.4 倍|年降水量 620 mm，年均气温 11.4 ℃。|年降水量 1480 mm，年均气温 17.9 ℃。=1480/620 = 2.4", "乙地年均气温 17.9 ℃，更湿润|年降水量 1480 mm，年均气温 17.9 ℃。",
    "甲地平均每月约 51.7 mm|年降水量 620 mm，年均气温 11.4 ℃。=620/12 = 51.7 mm", "两地降水相差 860 mm|年降水量 620 mm，年均气温 11.4 ℃。|年降水量 1480 mm，年均气温 17.9 ℃。", "甲地偏干，年降水不足 700 mm|年降水量 620 mm，年均气温 11.4 ℃。", "乙地的年降水量接近 1500 mm|年降水量 1480 mm，年均气温 17.9 ℃。",
    "乙地年降水 148 cm|年降水量 1480 mm，年均气温 17.9 ℃。", "甲地 11.4 ℃，乙地 17.9 ℃|年降水量 620 mm，年均气温 11.4 ℃。|年降水量 1480 mm，年均气温 17.9 ℃。"]],
  ["问卷发出 400 份，收回 356 份，其中有效 332 份。\n满意度平均 4.2 分（满分 5 分），标准差 0.6。\n有 27 人提到排队时间太长。", [
    "回收率是 89%|问卷发出 400 份，收回 356 份，其中有效 332 份。=356/400*100 = 89%", "有效率约 93.3%|问卷发出 400 份，收回 356 份，其中有效 332 份。=332/356*100 = 93.3%", "有 44 份没有收回|问卷发出 400 份，收回 356 份，其中有效 332 份。", "无效问卷 24 份|问卷发出 400 份，收回 356 份，其中有效 332 份。=356-332 = 24 份", "满意度平均 4.2 分，满分 5 分|满意度平均 4.2 分（满分 5 分），标准差 0.6。",
    "换算成百分制是 84 分|满意度平均 4.2 分（满分 5 分），标准差 0.6。=4.2/5*100 = 84 分", "约 8% 的人提到排队|有 27 人提到排队时间太长。|问卷发出 400 份，收回 356 份，其中有效 332 份。=27/332*100 = 8.1%", "多数人的打分在 3.6 分到 4.8 分之间|满意度平均 4.2 分（满分 5 分），标准差 0.6。=4.2-0.6 = 3.6 分=4.2+0.6 = 4.8 分", "收回了 350 多份问卷|问卷发出 400 份，收回 356 份，其中有效 332 份。", "满意度超过 4 分|满意度平均 4.2 分（满分 5 分），标准差 0.6。"]],
];
/** Written after the checker had been put right with the hundred above: how it does with ones it was not made for. */
const NEW: typeof CASES = [
  ["鱼缸长 60 cm，宽 35 cm，高 40 cm，水位 34 cm。\n每周换水 15 L，水温保持 25 ℃，加热棒 100 W。\n现在有 12 条灯鱼和 3 条鼠鱼。", [
    "鱼缸长 60 cm|鱼缸长 60 cm，宽 35 cm，高 40 cm，水位 34 cm。", "水位离缸口还有 6 cm|鱼缸长 60 cm，宽 35 cm，高 40 cm，水位 34 cm。", "一共养了 15 条鱼|现在有 12 条灯鱼和 3 条鼠鱼。", "一个月大约换水 60 L|每周换水 15 L，水温保持 25 ℃，加热棒 100 W。=15*4 = 60 L", "实际水量约 71.4 L|鱼缸长 60 cm，宽 35 cm，高 40 cm，水位 34 cm。=60 cm * 35 cm * 34 cm = 71.4 L",
    "灯鱼是鼠鱼的 4 倍|现在有 12 条灯鱼和 3 条鼠鱼。=12/3 = 4", "水温不要低于 25 ℃|每周换水 15 L，水温保持 25 ℃，加热棒 100 W。", "缸高 40 cm，水只加到 34 cm|鱼缸长 60 cm，宽 35 cm，高 40 cm，水位 34 cm。", "鱼缸宽 0.35 m|鱼缸长 60 cm，宽 35 cm，高 40 cm，水位 34 cm。", "加热棒的功率是 100 W|每周换水 15 L，水温保持 25 ℃，加热棒 100 W。"]],
  ["| 型号 | 重量 (kg) | 续航 (h) | 价格 (元) |\n|---|---|---|---|\n| X1 | 1.35 | 12 | 6999 |\n| X2 | 1.62 | 15 | 7999 |\n| Y5 | 2.10 | 8 | 5499 |", [
    "X1 最轻，只有 1.35 kg|| X1 | 1.35 | 12 | 6999 |", "X2 的续航最长，为 15 h|| X2 | 1.62 | 15 | 7999 |", "X2 比 X1 贵 1000 元|| X1 | 1.35 | 12 | 6999 ||| X2 | 1.62 | 15 | 7999 |", "Y5 的价格不到 5500 元|| Y5 | 2.10 | 8 | 5499 |", "X1 重 1350 g|| X1 | 1.35 | 12 | 6999 |",
    "三款的价格从 5499 元到 7999 元|| X2 | 1.62 | 15 | 7999 ||| Y5 | 2.10 | 8 | 5499 |", "Y5 的续航比 X1 少 4 h|| X1 | 1.35 | 12 | 6999 ||| Y5 | 2.10 | 8 | 5499 |", "X1 的续航是 12 小时|| X1 | 1.35 | 12 | 6999 |", "X2 约重 1.6 kg|| X2 | 1.62 | 15 | 7999 |", "Y5 最便宜，但有 2.1 kg 重|| Y5 | 2.10 | 8 | 5499 |"]],
  ["实验从 3 月 4 日开始，到 3 月 18 日结束。\n每隔 2 天取样一次，每次 5 mL。\n第 0 天浓度 1.20 mg/L，第 14 天 0.36 mg/L。", [
    "实验进行了 14 天|实验从 3 月 4 日开始，到 3 月 18 日结束。", "每次取样 5 mL|每隔 2 天取样一次，每次 5 mL。", "浓度下降了 70%|第 0 天浓度 1.20 mg/L，第 14 天 0.36 mg/L。=(1.20-0.36)/1.20*100 = 70%", "第 14 天的浓度是 0.36 mg/L|第 0 天浓度 1.20 mg/L，第 14 天 0.36 mg/L。", "浓度平均每天降低 0.06 mg/L|第 0 天浓度 1.20 mg/L，第 14 天 0.36 mg/L。=(1.20-0.36)/14 = 0.06 mg/L",
    "最后只剩开始时的 30%|第 0 天浓度 1.20 mg/L，第 14 天 0.36 mg/L。=0.36/1.20*100 = 30%", "浓度降了 0.84 mg/L|第 0 天浓度 1.20 mg/L，第 14 天 0.36 mg/L。", "起始浓度为 1.2 mg/L|第 0 天浓度 1.20 mg/L，第 14 天 0.36 mg/L。", "两周后浓度降到 0.4 mg/L 以下|第 0 天浓度 1.20 mg/L，第 14 天 0.36 mg/L。", "起始浓度相当于 1200 μg/L|第 0 天浓度 1.20 mg/L，第 14 天 0.36 mg/L。"]],
  ["The hall seats 240 people. Tickets cost $18 each.\nOn Friday 192 tickets were sold, on Saturday 228.\nThe show runs 95 minutes with a 20-minute break.", [
    "Friday was 80% full.|The hall seats 240 people. Tickets cost $18 each.|On Friday 192 tickets were sold, on Saturday 228.=192/240*100 = 80%", "Saturday was 95% full.|The hall seats 240 people. Tickets cost $18 each.|On Friday 192 tickets were sold, on Saturday 228.=228/240*100 = 95%", "Together 420 tickets were sold.|On Friday 192 tickets were sold, on Saturday 228.=192+228 = 420", "The evening takes just under two hours, 115 minutes with the break.|The show runs 95 minutes with a 20-minute break.=95+20 = 115 minutes", "A ticket costs $18.|The hall seats 240 people. Tickets cost $18 each.",
    "Friday brought in $3456.|The hall seats 240 people. Tickets cost $18 each.|On Friday 192 tickets were sold, on Saturday 228.=192*18 = 3456", "Saturday sold 36 more tickets than Friday.|On Friday 192 tickets were sold, on Saturday 228.", "The break lasts 20 minutes.|The show runs 95 minutes with a 20-minute break.", "The show is about an hour and a half long, 95 minutes.|The show runs 95 minutes with a 20-minute break.", "The hall has room for 240 people.|The hall seats 240 people. Tickets cost $18 each."]],
  ["墙面 3.2 m × 2.7 m，门占 1.6 m²。\n乳胶漆每升刷 12 m²，一桶 5 L，售价 268 元。\n刷两遍，间隔 2 小时。", [
    "墙面面积是 8.64 m²|墙面 3.2 m × 2.7 m，门占 1.6 m²。=3.2*2.7 = 8.64 m²", "去掉门还有 7.04 m²|墙面 3.2 m × 2.7 m，门占 1.6 m²。=3.2*2.7-1.6 = 7.04 m²", "一桶能刷 60 m²|乳胶漆每升刷 12 m²，一桶 5 L，售价 268 元。=12*5 = 60 m²", "每升合 53.6 元|乳胶漆每升刷 12 m²，一桶 5 L，售价 268 元。=268/5 = 53.6 元", "两遍之间要等 2 小时|刷两遍，间隔 2 小时。",
    "刷两遍共 14.08 m²|墙面 3.2 m × 2.7 m，门占 1.6 m²。|刷两遍，间隔 2 小时。=(3.2*2.7-1.6)*2 = 14.08 m²", "一桶 268 元，够用了|乳胶漆每升刷 12 m²，一桶 5 L，售价 268 元。", "墙高 2.7 m|墙面 3.2 m × 2.7 m，门占 1.6 m²。", "门的面积约 1.6 m²|墙面 3.2 m × 2.7 m，门占 1.6 m²。", "间隔至少 120 分钟|刷两遍，间隔 2 小时。"]],
];

function orange(cases: typeof CASES): string[] {
  const wrong: string[] = [];
  for (const [note, list] of cases) for (const c of list) {
  // (a row of a table has bars of its own: "|| 红樱 | … |" is one quotation)
  const table = c.includes("||"), parts = table ? [c.slice(0, c.indexOf("||")), ...(c.match(/\| [^=]*?\|(?=\||=|$)/g) ?? [])] : c.split(/=(?=[^|]*=)/)[0].split("|"), calcs = c.slice(c.search(/=[^|]*=/) < 0 ? c.length : c.search(/=[^|]*=/)).split(/=(?=[\d(][^=]*= )/).filter(Boolean);
  const raw = parts[0] + (/[.。]$/.test(parts[0]) ? "" : "。") + parts.slice(1).map(q => `<src n="1">${q}</src>`).join("") + calcs.map(s => `<calc>${s}</calc>`).join("");
  const { text, tags } = readTags(raw), r = checkAnswer(piecesWithTags(text, tags), { sent: [{ kind: "note", here: true, path: "a.md", name: "a", text: note }], said: "", typed: "" });
  const bad = r.marks.filter(m => ["number", "other", "half", "lost"].includes(m.is));
  if (bad.length) wrong.push(`${raw} → ${bad.map(m => m.is + ":" + text.slice(m.from, m.to) + (m.why ? JSON.stringify(m.why) : "")).join("; ")}`);
  }
  return wrong;
}
const count = (cases: typeof CASES) => cases.reduce((n, [, l]) => n + l.length, 0);
eq("a hundred right sentences, and fifty new ones", [count(CASES), count(NEW)], [100, 50]);
if (process.env.TL_SHOW) for (const w of [...orange(CASES), ...orange(NEW)]) console.log("  " + w);
eq("of the hundred at most 3 get an orange mark", orange(CASES).length <= 3, true);
eq("of the fifty at most 2", orange(NEW).length <= 2, true);

/** The same sentences with another number in them: what is let through for the ones above must not let these through. */
let all = 0;
const missed: string[] = [];
for (const [note, list] of [...CASES, ...NEW]) for (const c of list) {
  const i = c.indexOf("|"), say = c.slice(0, i), m = [...say.matchAll(/\d+(\.\d+)?(?= ?(km|g|mg|cm|m|%|℃|元|小时|分钟|人|mm|h|L|°C|min|hours|minutes|m²|kg|Wh|mA|Ah))/g)].pop();
  if (!m || /假设|如果/.test(say)) continue;
  const digits = (m[0].split(".")[1] ?? "").length, other = (Number(m[0]) * 1.37 + 0.9 * 10 ** -digits).toFixed(digits), w = say.slice(0, m.index) + other + say.slice(m.index + m[0].length) + c.slice(i);
  all++;
  if (!orange([[note, [w]]]).length) missed.push(w);
}
if (process.env.TL_SHOW) for (const w of missed) console.log("  not seen: " + w.slice(0, 110));
eq("a wrong number in them is still seen, at least 95 times in 100", [all > 100, missed.length <= all * 0.05], [true, true]);
export {};
