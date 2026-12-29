// Units: every way one is written, the one form it is compared in, and how the ones of a kind turn into each other
// (3 min = 180 s, 92 ℃ = 197.6 ℉). Used to compare numbers (core/numbers.ts); nothing here is ever a guess: a unit
// this table does not have is simply not a unit. Pure.

/**
 * One unit a row: its spellings (the first is the form it is compared in), and after "=" how many of its base unit it
 * is ("min … =60 s"; "rpm … 转/s": of so many each second; "V … J/s·A": what stands after "/" all divides, so volts
 * times amps are watts). No "=" = it turns into nothing else.
 */
const ROWS = [
  "%=1 %|％", "wt%=1 %|wt.%|wt.-%|wt %|wt. %|质量%", "vol%=1 %|vol.%|vol.-%|vol %|vol. %|v/v%|体积%", "at%=1 %|at.%|at %|at. %", "mol%=1 %|mol.%|mol %", "百分点=1 百分点|个百分点", "‰=0.1 %",
  "°C=1 K|℃|摄氏度", "°F=0.5555555555555556 K|℉|华氏度", "K=1 K|开尔文", "°=1 °", "rad=1 rad|弧度", "度",
  "kg=1000 g|Kg|千克|公斤|kilogram|kilograms", "g=1 g|克|gram|grams", "mg=0.001 g|毫克", "μg=1e-6 g|µg|ug|微克", "ng=1e-9 g|纳克", "pg=1e-12 g|皮克", "t=1e6 g|吨", "斤=500 g",
  "km=1000 m|千米|公里", "m=1 m|米|meter|meters|metre|metres", "cm=0.01 m|厘米", "mm=0.001 m|毫米", "μm=1e-6 m|µm|um|微米", "nm=1e-9 m|纳米",
  "L=0.001 m·m·m|l|升|liter|liters", "mL=1e-6 m·m·m|ml|毫升", "μL=1e-9 m·m·m|µL|uL|μl|µl|ul|微升", "nL=1e-12 m·m·m|nl|纳升",
  "s=1 s|sec|秒|秒钟|second|seconds", "ms=0.001 s|毫秒", "μs=1e-6 s|µs|us|微秒", "ns=1e-9 s|纳秒", "ps=1e-12 s|皮秒", "fs=1e-15 s|飞秒", "min=60 s|mins|分钟|minute|minutes", "h=3600 s|hr|小时|个小时|hour|hours", "d=86400 s|天|day|days",
  "周=604800 s|星期|week|weeks", "个月=1 个月|month|months", "年=12 个月|year|years|yr", "月", "日", "岁",
  "Hz=1 Hz|赫兹", "kHz=1000 Hz", "MHz=1e6 Hz", "GHz=1e9 Hz", "THz=1e12 Hz", "V=1 J/s·A|伏|伏特|volt|volts", "mV=0.001 J/s·A|毫伏", "μV=1e-6 J/s·A|µV|uV|微伏", "kV=1000 J/s·A|千伏", "A=1 A|安|安培|amp|amps", "mA=0.001 A|毫安", "μA=1e-6 A|µA|uA|微安", "nA=1e-9 A|纳安", "pA=1e-12 A|皮安",
  "W=1 J/s|瓦|watt|watts", "mW=0.001 J/s|毫瓦", "μW=1e-6 J/s|µW|uW|微瓦", "kW=1000 J/s|千瓦", "MW=1e6 J/s|兆瓦", "GW=1e9 J/s", "kWh=3.6e6 J|度电", "MWh=3.6e9 J", "Wh=3600 J", "J=1 J|焦|焦耳", "kJ=1000 J|千焦", "MJ=1e6 J", "cal|卡", "kcal|千卡|大卡", "mAh=3.6 A·s|mA h|mA·h", "Ah=3600 A·s",
  "N=1 J/m|牛|牛顿", "kN=1000 J/m", "mN=0.001 J/m", "μN=1e-6 J/m|µN|uN", "N·m|Nm|牛米|牛·米", "Pa=1 J/m·m·m|帕", "mPa=0.001 J/m·m·m|毫帕", "hPa=100 J/m·m·m|百帕", "kPa=1000 J/m·m·m|千帕", "MPa=1e6 J/m·m·m|兆帕", "GPa=1e9 J/m·m·m", "bar=1e5 J/m·m·m",
  "转=1 转|r|rev", "rpm=0.016666666666666666 转/s|r/min|rev/min|转/分|转/分钟|转每分", "T=1 J/A·m·m|特斯拉", "mT=0.001 J/A·m·m", "Wb=1 J/A", "H=1 J/A·A", "mH=0.001 J/A·A", "μH=1e-6 J/A·A|µH|uH", "F=1 A·A·s·s/J", "mF=0.001 A·A·s·s/J", "μF=1e-6 A·A·s·s/J|µF|uF", "nF=1e-9 A·A·s·s/J", "pF=1e-12 A·A·s·s/J",
  "Ω=1 J/s·A·A|Ω|欧|欧姆|ohm|ohms", "mΩ=0.001 J/s·A·A|毫欧", "kΩ=1000 J/s·A·A|千欧", "MΩ=1e6 J/s·A·A|兆欧", "S=1 A·A·s/J|西门子", "mS=0.001 A·A·s/J|毫西门子", "μS=1e-6 A·A·s/J|µS|uS|微西门子", "VA=1 VA", "kVA=1000 VA", "var=1 var", "kvar=1000 var",
  "lx=1 lx|lux|勒克斯", "klx=1000 lx|klux", "lm=1 lm|流明", "cd=1 cd|坎德拉", "ppm=1 ppm", "ppb=0.001 ppm", "Bq=1 Bq", "Gy=1 Gy|戈瑞", "cGy=0.01 Gy|厘戈瑞", "mGy=0.001 Gy|毫戈瑞", "μGy=1e-6 Gy|µGy|uGy", "kGy=1000 Gy", "Sv=1 Sv", "mSv=0.001 Sv", "μSv=1e-6 Sv|µSv|uSv", "eV=1 eV|电子伏特|电子伏", "meV=0.001 eV", "keV=1000 eV|千电子伏特|千电子伏", "MeV=1e6 eV|兆电子伏特|兆电子伏", "GeV=1e9 eV", "atm=101325 J/m·m·m", "mmHg=133.322 J/m·m·m", "psi=6894.76 J/m·m·m", "°Brix|Brix", "dB", "mol=1 mol|摩尔", "mmol=0.001 mol|毫摩尔", "μmol=1e-6 mol|µmol|umol|微摩尔", "nmol=1e-9 mol", "pmol=1e-12 mol", "M=1000 mol/m·m·m", "mM=1 mol/m·m·m", "μM=0.001 mol/m·m·m|µM|uM", "nM=1e-6 mol/m·m·m", "pM=1e-9 mol/m·m·m",
  "C=1 C|库仑", "U=1 U", "mU=0.001 U", "kU=1000 U", "IU=1 IU|国际单位", "Da=1 Da", "kDa=1000 Da", "cells/mL=1 cells/mL|cells/ml|cell/mL|个/mL|个/ml|个/毫升|个细胞/mL|个细胞/毫升", "cells/cm²=1 cells/cm²|cells/cm2|个/cm²|个/cm2|个细胞/cm²", "CFU/mL=1 CFU/mL|CFU/ml|cfu/mL",  "px|像素", "fps|帧", "KB|kB", "MB", "GB", "TB", "bit",
  "倍|times", "次", "人", "篇", "元=1 元|块|块钱|yuan", "万元=1e4 元", "亿元=1e8 元", "美元|USD", "万=1e4 个", "亿=1e8 个", "thousand=1000 个", "million=1e6 个", "billion=1e9 个", "trillion=1e12 个",
];
interface Row { form: string; factor?: number; base?: string }
const KNOWN = new Map<string, Row>();
for (const row of ROWS) {
  const [head, ...more] = row.split("|"), [form, turns] = head.split("="), [factor, base] = (turns ?? "").split(" ");
  const r: Row = { form, ...(turns ? { factor: Number(factor), base } : {}) };
  // (N·m is made of N and m: only its other spellings are looked up)
  for (const w of form.includes("·") ? more : [form, ...more]) KNOWN.set(w, r);
}
/** Counted, not measured ("再试 3 次"): these say little by themselves. */
const COUNTS = new Set(["次", "人", "篇", "倍", "周", "个月", "年", "月", "日", "岁", "d", "万", "亿", "thousand", "million", "billion", "trillion"]);
/** 110 亿 and 11 billion say how many of a thing, as 11,000,000,000 does: that number (undefined = no such unit). */
export const howMany = (value: number, unit: string | undefined) => (unit && KNOWN.get(unit)?.base === "个" ? value * KNOWN.get(unit)!.factor! : undefined);
/** How many of something there are, or how often: what is left when an amount is divided by another of its kind ("27 次"). */
export const HOW_MANY = "次|人|篇";
/** …also in a word this table does not have ("袋", "杯"): any word of one character that is no unit says how many. */
export const isCounter = (unit: string) => isHowMany(unit) || (/^\p{Script=Han}$/u.test(unit) && !KNOWN.has(unit));
export const isHowMany = (unit: string | undefined) => !!unit && HOW_MANY.split("|").includes(unit);
export const isCount = (unit: string | undefined) => !!unit && COUNTS.has(unit);

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
/** What a letter is no unit before: 3M 胶带, 3C 产品, 7 M 参数 (million). */
const NOT_BEFORE: Record<string, string> = { M: "(?!\\s?(?:胶|公司|个|条|张|参数|param|token|image|sample|user|word))", C: "(?!\\s?(?:产品|认证|数码|级))" };
// Longest first; one in Latin letters ends where the letters end ("5 m", never "5 more")
const WORD = `(?:${[...KNOWN.keys()].sort((a, b) => b.length - a.length).map(u => esc(u).replace(/ /g, "\\s{1,9}") + (/[A-Za-z]$/.test(u) ? "(?![A-Za-z])" : "") + (NOT_BEFORE[u] ?? "")).join("|")})`;
/** "g⁻¹", "m^-2", in a PDF "m−2": divided by it. By itself ("1450 cm⁻¹") a plain minus says too little ("20 h−2 h"). */
const NEG = "⁻[¹²³]|\\^\\{?[-−–⁻][123]\\}?", MINUS = "[-−–][123](?!\\d|\\.\\d|[A-Za-z])", ONCE = "[−–]1(?![\\d.]|\\s?(?:[A-Za-zμµΩ°℃%]|小时|分钟|秒|天|周|年|米|克))";
/** "Wm⁻²", "mAcm⁻²", written as one word: what stands above, and what it is divided by. */
const ABOVE = "mAh|mmol|μmol|µmol|mol|mW|μW|µW|kW|W|kJ|J|kN|mN|N|mA|μA|µA|A|mV|kV|V|mg|μg|µg|ng|kg|g", BELOW = "cm|mm|nm|μm|µm|m|kg|mg|g|mL|L|s|h|K", GLUED = `(?:${ABOVE})(?=(?:${BELOW})(?:${NEG}|${MINUS}))`;
/**
 * A unit as it is written, also a product or a quotient ("N·m", "g/L", "A/mm²", "mA g⁻¹", "Ω cm²"): the source of a RegExp.
 * The long list stands in it twice, never more: past some size a RegExp is no longer compiled, and is 30 times as slow.
 */
export const UNIT = `(?:${WORD}(?:${NEG}|${ONCE}|\\^?[23²³](?!\\d))?|${GLUED})(?:\\s{0,24}(?:[/·⋅]\\s{0,24}|(?=[A-Za-zμµΩ]{1,4}(?:${NEG}|${MINUS}|\\^?[23²³](?!\\d))))${WORD}(?:${NEG}|${MINUS}|\\^?[23²³](?!\\d))?)*`;

/** One way to write it: spaces and minus powers gone ("mA g⁻¹" → "mA/g", "Ω cm²" → "Ω·cm²"). */
function flatUnit(raw: string): string {
  const s = raw.trim().replace(/\s+/g, " ").replace(/ ?[/·⋅] ?/g, m => (m.includes("/") ? "/" : "·"));
  if (!/[-−–⁻\s]/.test(s) || KNOWN.has(s)) return s.replace(/\s+/g, "");
  const up: string[] = [], down: string[] = [];
  let below = false;
  for (const p of s.split(/([/·]|\s+)/)) {
    if (p === "/") { below = true; continue; }
    const m = /^(.*?)(?:\^?\{?[-−–⁻]([123¹²³])\}?)?$/.exec(p)!, one = m[2] && !KNOWN.has(m[1]) ? new RegExp(`^(${ABOVE})(${BELOW})$`).exec(m[1]) : null, n = m[2] ? "¹²³".indexOf(m[2]) + 1 || Number(m[2]) : 0;
    if (!m[1].trim() || p === "·") continue;
    if (one) (below ? down : up).push(one[1]);
    (m[2] || below ? down : up).push((one?.[2] ?? m[1]) + (n > 1 ? "^" + n : ""));
  }
  return (up.join("·") || "1") + (down.length ? "/" + down.join("·") : "");
}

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
  const flat = flatUnit(raw).replace(/(^|[/·])(mA|A|W|kW|MW)·h(?![A-Za-z])/g, "$1$2h"), whole = KNOWN.get(flat) ?? KNOWN.get(raw.trim());
  if (whole) return whole.form;
  return partsOf(flat).map(p => { if (p === "/" || p === "·" || p === "1") return p; const { row, pow } = split(p); return row.form + (pow > 1 ? "^" + pow : ""); }).join("");
}

/** "元/月", "每日": of how long that is said, not of which one ("3 月"). */
const EACH_FORM: Record<string, string> = { 月: "个月", 日: "d" };

/** The units one is written with, and their powers ("g/m²·s" → g 1, m −2, s −1: what stands after "/" all divides). */
export function powers(unit: string): Map<string, number> {
  const out = new Map<string, number>();
  let up = true;
  for (const p of KNOWN.has(unit) ? [unit] : partsOf(unit)) {
    if (p === "/") { up = false; continue; }
    if (p === "·" || p === "1" || !p) continue;
    const { row, pow } = split(p), form = up ? row.form : EACH_FORM[row.form] ?? row.form;
    out.set(form, (out.get(form) ?? 0) + (up ? pow : -pow));
  }
  return out;
}
/** Written again in that form, nothing twice and nothing that cancels ("" = no unit is left). */
export function writtenOf(ps: ReadonlyMap<string, number>): string {
  const side = (up: boolean) => [...ps].filter(([, n]) => (up ? n > 0 : n < 0)).map(([u, n]) => (Math.abs(n) > 1 ? `${u}^${Math.abs(n)}` : u)).join("·");
  const below = side(false);
  return below ? `${side(true) || "1"}/${below}` : side(true);
}

/** A unit, said of each of these too ("次" and d → 次/d). */
export function withEach(unit: string, each: readonly string[]): string {
  const ps = powers(unit);
  for (const e of each) if (!ps.has(e)) ps.set(e, -1);
  return writtenOf(ps);
}

/** (Worked out once: a long table asks for the same few a million times.) */
const MADE_OF = new Map<string, { factor: number; base: string }>();
/** What a unit is made of, and how many of that ("km/h" → m/s, 0.2778). One that turns into nothing else is made of itself. */
function based(unit: string): { factor: number; base: string } {
  const known = MADE_OF.get(unit);
  if (known) return known;
  let factor = 1;
  const dims = new Map<string, number>();
  for (const [form, pow] of powers(unit)) {
    const row = KNOWN.get(form);
    factor *= (row?.factor ?? 1) ** pow;
    (row?.base ?? form).split("/").forEach((side, i) => side.split("·").forEach(u => dims.set(u, (dims.get(u) ?? 0) + (i ? -pow : pow))));
  }
  if (MADE_OF.size > 500) MADE_OF.clear();
  const made = { factor, base: [...dims].filter(([, n]) => n).sort(([a], [b]) => (a < b ? -1 : 1)).map(([u, n]) => u + n).join("·") };
  MADE_OF.set(unit, made);
  return made;
}

/**
 * The unit of one amount times (`dir` 1) or divided by (−1) another, and what the result is multiplied by for it:
 * worked out by powers, so the order never matters (g/s · s = g = s · g/s), and units of one kind go together
 * (L/min · s = L, 1/60). "" = none is left.
 */
export function combined(a: string, b: string, dir: 1 | -1): { unit: string; factor: number } {
  const out = powers(a);
  let factor = 1;
  for (const [form, pow] of powers(b)) {
    // (of how much each is: 10 ℃ warmer is 10 K warmer, whatever 10 ℃ is in K)
    const mine = based(form), kin = out.has(form) ? form : [...out.keys()].find(u => based(u).base === mine.base) ?? form;
    if (kin !== form) factor *= (mine.factor / based(kin).factor) ** (dir * pow);
    out.set(kin, (out.get(kin) ?? 0) + dir * pow);
    if (!out.get(kin)) out.delete(kin);
  }
  const unit = writtenOf(out), left = based(unit);
  return left.base ? { unit, factor } : { unit: "", factor: factor * left.factor };
}

/** One meaning of a sign: `times` of a unit this table knows. */
export interface Reading { unit: string; times: number }
/** Signs that mean something only next to a unit of their kind (core/compound.ts): alone, 分 may be a score and ′ a quotation mark. */
const NEXT_TO: Record<string, Reading[]> = (() => {
  const s: Reading = { unit: "s", times: 1 }, min: Reading = { unit: "min", times: 1 }, h: Reading = { unit: "h", times: 1 }, of = (unit: string, times: number): Reading => ({ unit, times });
  const one = [min, of("°", 1 / 60)], two = [s, of("°", 1 / 3600)];
  return { 个钟头: [h], 钟头: [h], 时: [h], 点: [h], 分: [min, of("元", 0.01), of("°", 1 / 60)], 秒: [of("°", 1 / 3600)], 角: [of("元", 0.1)], 毛: [of("元", 0.1)], 两: [of("g", 50)], 度: [of("°", 1)], 岁: [of("年", 1)], 万: [of("万元", 1)], 亿: [of("亿元", 1)], m: [min], "'": one, "′": one, "’": one, '"': two, "″": two, "”": two, "''": two, "′′": two, "’’": two };
})();
export const NEARBY = Object.keys(NEXT_TO).filter(k => !KNOWN.has(k)).sort((a, b) => b.length - a.length).join("|");
/** What a unit or such a sign can mean, the usual meaning first. */
export const readingsOf = (raw: string): Reading[] => [...(KNOWN.has(raw) || /[/·⋅^²³]/.test(raw) ? [{ unit: unitOf(raw), times: 1 }] : []), ...(NEXT_TO[raw] ?? [])];

/** So much of the weight, of the volume…: "5 %" may be said of each, one is never the other. */
const SHARE_OF = new Set(["wt%", "vol%", "at%", "mol%"]);

/** `value` of one unit in another ("180 s" in min → 3); null = they are not of one kind. */
export function convert(value: number, from: string, to: string, /** A difference: 6 ℃ warmer is 6 K warmer, not 279 K. */ more?: boolean): number | null {
  if (from === to) return value;
  if (SHARE_OF.has(from) && SHARE_OF.has(to)) return null; // 5 wt% is not 5 vol%
  const heat: Record<string, [(v: number) => number, (c: number) => number]> = { "°C": [v => v, c => c], "°F": [v => (v - 32) / 1.8, c => c * 1.8 + 32], K: [v => v - 273.15, c => c + 273.15] };
  if (!more && heat[from] && heat[to]) return heat[to][1](heat[from][0](value));
  const a = based(from), b = based(to);
  return a.base === b.base ? value * a.factor / b.factor : null;
}

const TIMES = [...KNOWN].filter(([, r]) => r.base === "s" || r.base === "个月").map(([w]) => w).concat("月", "日", Object.keys(NEXT_TO).filter(k => NEXT_TO[k].some(r => r.unit === "h" || r.unit === "min"))).sort((a, b) => b.length - a.length).map(esc).join("|");
const EACH = new RegExp(`(?:每\\s*一?|per\\s+|each\\s+|every\\s+)(${TIMES})(?![A-Za-z])`, "iu"), EACH_BEFORE = new RegExp(EACH.source + "[^\\d\\n，。；、,.;:：|]{0,8}$", "iu"), EACH_AFTER = new RegExp("^\\s*" + EACH.source, "iu");
const formEach = (w: string) => EACH_FORM[w] ?? KNOWN.get(w)?.form ?? readingsOf(w)[0]?.unit;
/** "每秒 50 转", "50 转每秒", "50 g per second": of so many in what time ("s"), from the words around a number. */
export function eachTime(before: string, after: string): string | undefined {
  const w = (EACH_AFTER.exec(after) ?? EACH_BEFORE.exec(before))?.[1];
  return w && formEach(w);
}
// "一天跑 5 km" is so much a day as well (not "第一天", "十一天", and not a word that may be something else: 一点, 一分)
const ONE_OF = [...KNOWN].filter(([w, r]) => (r.base === "s" || r.base === "个月") && !/[A-Za-z]/.test(w)).map(([w]) => esc(w)).join("|");
// (每隔 2 小时 and 每当 say when, not of what; 每两天 is of two days, not of each)
const EVERY = new RegExp(`(?:(?:每\\s*[一个]?|per\\s+|each\\s+|every\\s+)(${TIMES}|${UNIT}|(?![隔当逢次一二两三四五六七八九十百几半])\\p{Script=Han})|(?:(?:^|\\s)an?\\s+)(${TIMES})|(${TIMES}|人)(?:均|(?=\\p{Script=Han}{0,3}量))|(?:^|[^第零〇一二两三四五六七八九十百千万几\\d])一\\s*(?:(${ONE_OF}|${HOW_MANY})|(\\p{Script=Han})))(?![A-Za-z])`, "giu");
/**
 * All it is said of, also how many times, people or bags ("每人每天喝 2 L" → 人, d): what a sum has to come out in.
 * `ones` = "一袋", which is one of so many bags only if the sum speaks of bags ("一共" looks the same).
 */
export function eachOf(before: string, after: string): { each: string[]; ones: string[] } {
  after = after.replace(/^\s*[/／]\s*(?=\p{Script=Han})/u, "每"); // 15 g/杯
  const near = /[^\d\n，。；、,.;:：|]*$/.exec(before)![0], all = [...near.matchAll(EVERY)], last = all[all.length - 1], next = /^\s*(?:每|per\s|each\s|every\s|an?\s)[^\d\n，。；、,.;:：|]*/iu.exec(after)?.[0] ?? "";
  const found = [...(last && near.length - last.index - last[0].length <= 8 ? all : []), ...next.matchAll(EVERY)], uniq = (w: (string | undefined)[]) => [...new Set(w.filter((x): x is string => !!x))];
  return { each: uniq(found.map(eachIn)), ones: uniq(found.map(m => m[5])) };
}
const wordIn = (m: RegExpMatchArray) => m[1] ?? m[2] ?? m[3] ?? m[4];
const eachIn = (m: RegExpMatchArray) => { const w = wordIn(m); return w && (formEach(w) ?? (isCounter(w) ? w : undefined)); };
/** Every "每…" of a text, wherever it stands. */
export const everyIn = (text: string): string[] => [...text.matchAll(EVERY)].flatMap(m => eachIn(m) || []);
/** …of a time or a unit, with "km/天" and as it is written, whether a number stands beside it or not ("| 每天 | 5 km |"): form → word. */
export const everyWord = (text: string): Map<string, string> => new Map([...text.replace(/[/／]\s*(?=\p{Script=Han})/gu, "每").matchAll(EVERY)].flatMap(m => {
  const e = eachIn(m), w = wordIn(m);
  return e && KNOWN.has(e) ? [[e, /^[A-Za-z]/.test(w) ? "/" + w : "每" + w] as const] : [];
}));
/** A unit that says how much in a time ("g/s", "rpm"). */
export const isRate = (unit: string) => /\/(?!.*\/)/.test(unit) ? KNOWN.get(unit.slice(unit.lastIndexOf("/") + 1))?.base === "s" : !!KNOWN.get(unit)?.base?.endsWith("/s");

/** 度 is said of heat and of angles: it fits either. "40.5 years" is 40.5 岁. */
export const sameUnit = (a: string, b: string) => a === b || (a === "岁" && b === "年") || (a === "年" && b === "岁") || (a === "度" && (b === "°C" || b === "°")) || (b === "度" && (a === "°C" || a === "°")) || (a === "转" && b === "rpm") || (b === "转" && a === "rpm");
