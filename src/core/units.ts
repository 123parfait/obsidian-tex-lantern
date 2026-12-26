// Units: every way one is written, the one form it is compared in, and how the ones of a kind turn into each other
// (3 min = 180 s, 92 ℃ = 197.6 ℉). Used to compare numbers (core/numbers.ts); nothing here is ever a guess: a unit
// this table does not have is simply not a unit. Pure.

/**
 * One unit a row: its spellings (the first is the form it is compared in), and after "=" how many of its base unit it
 * is ("min … =60 s"). No "=" = it turns into nothing else.
 */
const ROWS = [
  "%=1 %|％", "百分点=1 百分点|个百分点", "‰=0.1 %",
  "°C=1 °C|℃|摄氏度", "°F=1 °F|℉|华氏度", "K=1 K|开尔文", "°=1 °", "rad=1 rad|弧度", "度",
  "kg=1000 g|千克|公斤|kilogram|kilograms", "g=1 g|克|gram|grams", "mg=0.001 g|毫克", "μg=1e-6 g|µg|ug|微克", "t=1e6 g|吨", "斤=500 g",
  "km=1000 m|千米|公里", "m=1 m|米|meter|meters|metre|metres", "cm=0.01 m|厘米", "mm=0.001 m|毫米", "μm=1e-6 m|µm|um|微米", "nm=1e-9 m|纳米",
  "L=1000 mL|l|升|liter|liters", "mL=1 mL|ml|毫升",
  "s=1 s|sec|秒|秒钟|second|seconds", "ms=0.001 s|毫秒", "μs=1e-6 s|µs|us|微秒", "ns=1e-9 s|纳秒", "min=60 s|mins|分钟|minute|minutes", "h=3600 s|hr|小时|个小时|hour|hours", "d=86400 s|天|day|days",
  "周|星期|week|weeks", "个月|month|months", "年|year|years|yr", "月", "日", "岁",
  "Hz=1 Hz|赫兹", "kHz=1000 Hz", "MHz=1e6 Hz", "GHz=1e9 Hz", "V=1 V|伏|伏特|volt|volts", "mV=0.001 V|毫伏", "kV=1000 V|千伏", "A=1 A|安|安培|amp|amps", "mA=0.001 A|毫安", "μA=1e-6 A|µA|uA",
  "W=1 W|瓦|watt|watts", "mW=0.001 W", "kW=1000 W|千瓦", "MW=1e6 W", "kWh=3.6e6 J|度电", "Wh=3600 J", "J=1 J|焦|焦耳", "kJ=1000 J|千焦", "MJ=1e6 J", "cal|卡", "kcal|千卡|大卡", "mAh=0.001 Ah", "Ah=1 Ah",
  "N=1 N|牛|牛顿", "kN=1000 N", "mN=0.001 N", "Pa=1 Pa|帕", "kPa=1000 Pa|千帕", "MPa=1e6 Pa|兆帕", "GPa=1e9 Pa", "bar=1e5 Pa",
  "rpm=1 rpm|r/min|rev/min|转/分|转/分钟|转每分", "转", "r", "T=1 T|特斯拉", "mT=0.001 T", "Wb", "H=1 H", "mH=0.001 H", "μH=1e-6 H|µH|uH", "F=1 F", "μF=1e-6 F|µF|uF", "nF=1e-9 F", "pF=1e-12 F",
  "Ω=1 Ω|Ω|欧|欧姆|ohm|ohms", "mΩ=0.001 Ω|毫欧", "kΩ=1000 Ω", "dB", "mol=1 mol", "mmol=0.001 mol", "px|像素", "fps|帧", "KB|kB", "MB", "GB", "TB", "bit",
  "倍|times", "次", "人", "篇", "元=1 元|块|块钱|yuan", "万元=1e4 元", "亿元=1e8 元", "美元|USD", "万", "亿",
];
interface Row { form: string; factor?: number; base?: string }
const KNOWN = new Map<string, Row>();
for (const row of ROWS) {
  const [head, ...more] = row.split("|"), [form, turns] = head.split("="), [factor, base] = (turns ?? "").split(" ");
  const r: Row = { form, ...(turns ? { factor: Number(factor), base } : {}) };
  for (const w of [form, ...more]) KNOWN.set(w, r);
}
/** Counted, not measured ("再试 3 次"): these say little by themselves. */
const COUNTS = new Set(["次", "人", "篇", "倍", "周", "个月", "年", "月", "日", "岁", "d", "万", "亿"]);
export const isCount = (unit: string | undefined) => !!unit && COUNTS.has(unit);

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
// Longest first; one in Latin letters ends where the letters end ("5 m", never "5 more")
const ONE = `(?:${[...KNOWN.keys()].sort((a, b) => b.length - a.length).map(u => esc(u) + (/[A-Za-z]$/.test(u) ? "(?![A-Za-z])" : "")).join("|")})(?:\\^?[23²³])?`;
/** A unit as it is written, also a product or a quotient ("N·m", "g/L", "A/mm²"): the source of a RegExp. */
export const UNIT = `${ONE}(?:\\s?[/·⋅]\\s?${ONE})*`;

/** One unit and its power ("mm²" → mm, 2). */
function split(p: string): { row: Row; pow: number } {
  const whole = KNOWN.get(p);
  if (whole) return { row: whole, pow: 1 };
  const m = /^(.*?)\^?([23²³])$/.exec(p);
  return { row: KNOWN.get(m?.[1] ?? p) ?? { form: m?.[1] ?? p }, pow: m ? ({ "²": 2, "³": 3 } as Record<string, number>)[m[2]] ?? Number(m[2]) : 1 };
}
const partsOf = (raw: string) => raw.replace(/\s+/g, "").replace(/⋅/g, "·").split(/([/·])/);

/** A unit in the one form it is compared in ("分钟" → "min", "g / 升" → "g/L"). */
export function unitOf(raw: string): string {
  const flat = raw.replace(/\s+/g, ""), whole = KNOWN.get(flat);
  if (whole) return whole.form;
  return partsOf(flat).map(p => { if (p === "/" || p === "·") return p; const { row, pow } = split(p); return row.form + (pow > 1 ? "^" + pow : ""); }).join("");
}

/** What a unit is made of, and how many of that ("km/h" → m/s, 0.2778); null = it turns into nothing else. */
function based(unit: string): { factor: number; base: string } | null {
  let factor = 1, up = true;
  const dims = new Map<string, number>();
  for (const p of KNOWN.has(unit) ? [unit] : partsOf(unit)) {
    if (p === "/") { up = false; continue; }
    if (p === "·") continue;
    const { row, pow } = split(p);
    if (!row.factor || !row.base) return null;
    const k = up ? pow : -pow;
    factor *= row.factor ** k;
    dims.set(row.base, (dims.get(row.base) ?? 0) + k);
  }
  return { factor, base: [...dims].filter(([, n]) => n).sort(([a], [b]) => (a < b ? -1 : 1)).map(([u, n]) => u + n).join("·") };
}

/** `value` of one unit in another ("180 s" in min → 3); null = they are not of one kind. */
export function convert(value: number, from: string, to: string): number | null {
  if (from === to) return value;
  const heat: Record<string, [(v: number) => number, (c: number) => number]> = { "°C": [v => v, c => c], "°F": [v => (v - 32) / 1.8, c => c * 1.8 + 32], K: [v => v - 273.15, c => c + 273.15] };
  if (heat[from] && heat[to]) return heat[to][1](heat[from][0](value));
  const a = based(from), b = based(to);
  return a && b && a.base === b.base ? value * a.factor / b.factor : null;
}

/** 度 is said of heat and of angles: it fits either. */
export const sameUnit = (a: string, b: string) => a === b || (a === "度" && (b === "°C" || b === "°")) || (b === "度" && (a === "°C" || a === "°")) || (a === "转" && b === "rpm") || (b === "转" && a === "rpm");
