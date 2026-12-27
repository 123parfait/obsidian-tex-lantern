// Units in a sum: multiplied and divided by their powers, never by joining the words. So the order does not matter
// (3 g/s × 10 s, 10 s × 3 g/s), what cancels is gone, and a wrong result is still wrong.
import { eq } from "./harness";
import { type Num, bareNumbers, numbersIn } from "../src/core/numbers";
import { checkSum } from "../src/core/sum-check";
import { combined, convert } from "../src/core/units";

/** "ok" or why not; the numbers of the sum are all in the text, with the units they have in it. */
const sum = (s: string, text = s.split("=")[0]) => {
  const has = [...numbersIn(text), ...bareNumbers(text)], find = (n: Num) => has.find(x => x.value === n.value && (!n.unit || !x.unit || convert(1, n.unit, x.unit) !== null));
  const r = checkSum(s, find);
  return "bad" in r ? r.bad : r.shown;
};
const ok = (s: string, text?: string) => !["form", "from", "value"].includes(sum(s, text));

for (const s of [
  "3 g/s * 10 s = 30 g", "10 s * 3 g/s = 30 g", "6 L/min * 10 min = 60 L", "10 min * 6 L/min = 60 L", "60 km/h * 2 h = 120 km", "2 h * 60 km/h = 120 km",
  "6 L/min * 30 s = 3 L", "60 km/h * 30 min = 30 km", "2 g/mL * 30 mL = 60 g", "2 g/mL * 1 L = 2 kg", "5 元/斤 * 3 斤 = 15 元", "5 元/斤 * 500 g = 5 元",
  "120 km / 60 km/h = 2 h", "120 km / 60 km/h = 2 小时", "60 g / 2 g/mL = 30 mL", "30 g / 3 g/s = 10 s", "300 rpm * 2 min = 600 转", "2 ℃/min * 5 min = 10 ℃",
  "12 V * 3 A = 36 W", "3 A * 12 V = 36 W", "2 kW * 3 h = 6 kWh", "12 V / 4 Ω = 3 A", "10 N * 2 m = 20 J", "100 N / 2 m² = 50 Pa", "120 m / 60 s = 2 m/s", "120 m / 60 s * 30 s = 60 m",
  "6 m * 2 m = 12 m²", "2 m * 3 m * 0.1 m = 600 L", "3 g/s * 10 s / 2 = 15 g",
]) eq(`right: ${s}`, ok(s), true);

for (const s of ["6 L/min * 10 min = 80 L", "6 L/min * 10 min = 60 g", "6 L/min * 10 s = 60 L", "3 g/s * 10 s = 30 s", "120 km / 60 km/h = 2 min", "12 V * 3 A = 36 J", "2 kW * 3 h = 6 kW", "6 m * 2 m = 12 m", "3 g/s * 10 s = 30 mg", "5 元/斤 * 3 斤 = 15 斤"])
  eq(`wrong: ${s}`, sum(s), "value");

eq("units AI left out are taken from the text", [ok("5 * 3 = 15 元", "5 元/斤，买了 3 斤"), ok("6 * 10 = 60 L", "6 L/min，10 min"), ok("6 * 10 = 60 g", "6 L/min，10 min")], [true, true, false]);
eq("two amounts, one through the other", [ok("30 g / 3 g/s / 60 = 0.17 min", "30 g 3 g/s 60 s")], [false]);
eq("a product written with · : the dot in a unit stays", [ok("2 N·m * 3.5 = 7 N·m", "2 N·m 3.5"), ok("3 g/s · 10 s = 30 g"), ok("3 g/s \\cdot 10 s = 30 g")], [true, true, true]);
eq("so many each minute, each day, each time: said in words", [ok("6*10 = 60 L", "每分钟 6 L，流了 10 分钟。"), ok("5*6 = 30 km", "每天跑 5 km，跑了 6 天。"), ok("2*15 = 30 g", "每天 2 次，每次 15 g。"), ok("2*15 = 30 g", "共 2 次，每次 15 g。"), ok("2*10 = 20 ℃", "每分钟升 2 ℃，过了 10 分钟。"), ok("5*6 = 30 km", "每天跑 5 km，每周跑 6 天。"), ok("5*6 = 35 km", "每天跑 5 km，每周跑 6 天。"), ok("6*10 = 80 L", "每分钟 6 L，流了 10 分钟。"), ok("6*10 = 60 L", "每分钟 6 L，等了 10 秒。")],
  [true, true, true, true, true, true, false, false, false]);
eq("100 stands for itself only in a percentage", [ok("2*100+30 = 230 秒", "2 分 30 秒"), sum("3/15*100 = 20 %", "3 g 15 g"), ok("(18-15)/15*100 = 20 %", "15 g 18 g"), ok("15*20/100 = 3 g", "15 g 20 %"), ok("15*20/100 = 3 g", "15 g 20 %"), ok("15*20 = 300 g", "15 g 20 %"), ok("15*100 = 1500 g", "15 g"), ok("15*100 = 1500 g", "15 g 100")], [false, "3 g ÷ 15 g × 100 = 20 %", true, true, true, false, false, true]);
eq("powers", [combined("g/s", "s", 1), combined("s", "g/s", 1), combined("L/min", "s", 1), combined("km", "km/h", -1), combined("m", "m", 1), combined("g/s", "g/min", -1), combined("", "s", -1), combined("1/s", "s", 1)],
  [{ unit: "g", factor: 1 }, { unit: "g", factor: 1 }, { unit: "L", factor: 1 / 60 }, { unit: "h", factor: 1 }, { unit: "m^2", factor: 1 }, { unit: "", factor: 60 }, { unit: "1/s", factor: 1 }, { unit: "", factor: 1 }]);
eq("kinds that are not the same stay apart", [convert(1, "g", "mL"), convert(1, "V", "A"), convert(1, "次", "人"), convert(1, "W", "J"), convert(1, "Hz", "转/s")], [null, null, null, null, null]);
eq("and the same kind turns into each other", [convert(1, "L", "mL"), convert(1, "kPa", "Pa"), convert(1, "Ah", "mAh"), convert(3, "kWh", "MJ")].map(v => Math.round((v ?? 0) * 1e6) / 1e6), [1000, 1000, 1000, 10.8]);
