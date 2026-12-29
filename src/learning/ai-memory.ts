// AI answers you accepted, kept on this device so the same request never costs tokens twice.
// "三相交流电压公式" asked once → later "三相电压", "三相交流电", "三相正弦电压" get the same formula locally.
// Matching is light on purpose (no model, no vectors): a cleaned-up phrase compared by the longest run of shared
// characters (or words), and the last word must match too, so "三相电流" never gets the voltage formula.

/**
 * One accepted AI answer. kind: formula = guessed after $; rewrite = messy plain-text math written as a formula;
 * ask = what you asked for after ;; (on = the text it was sent with, as basisOf says it: only there it is given again).
 */
export interface Remembered { intent: string; tex: string; name: string; kind: "formula" | "rewrite" | "ask"; at: number; uses: number; on?: string }

/** The text a request goes with, as a short number (the text itself is not kept; "" = none). One that was changed is another one. */
export function basisOf(text: string): string {
  const s = text.trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return s ? `${h.toString(16)}:${s.length}` : "";
}

export const MAX_REMEMBERED = 300;
/** How close a phrase must be to count as the same request (longest shared run ÷ longer phrase). */
const SAME = 0.6;

// Words around the meaning that change nothing: "由…可得", "…的公式为", "according to…, we get"
const LEADS = /(可以得到|可得|得到|得出|求得|公式为|公式是|表达式为|表示为|写成|满足|定义为|如下|为|是|等于|有)[：:]?\s*$/;
const STARTS = /^(由|根据|按照|按|利用|用|从|对于|对|所以|因此|于是|那么|则|即|这里|其中)|^(according to|by|from|using|so|then|thus|hence)\s+/i;
const FILLER_ZH = /(的|公式|方程式|方程|表达式|关系式|计算式|式子|定律|定理)/g;
const LEADS_EN = /\b(is given by|we get|we have|yields|is defined as|as follows|equals|is|are)\s*:?\s*$/i;
const STOP_EN = new Set(["the", "a", "an", "of", "for", "formula", "equation", "expression", "law", "by", "from", "according", "to", "using", "so", "then", "thus", "hence", "we", "get", "is"]);

/** The phrase a formula was asked for: the last clause before the $, without "由…可得" and the like. */
export function intentOf(context: string): string {
  const clauses = context.replace(/\$[^$]*\$/g, " ").replace(/\s+/g, " ").split(/[。！？；，,;\n]|[.!?] /);
  const clean = (c: string) => {
    let t = c.trim();
    for (let i = 0; i < 3; i++) t = t.replace(LEADS, "").replace(LEADS_EN, "").trim();
    return t.replace(STARTS, "").trim().slice(-40);
  };
  // the last clause, unless it is only "we have" / "可得": then the one before it ("By Newton's law, we have")
  const last = clean(clauses[clauses.length - 1] ?? "");
  return pieces(last).length >= 2 || clauses.length < 2 ? last : clean(clauses[clauses.length - 2]);
}

/** A hyphen between two words ("three-phase") is not a minus; between single letters ("x-y") it is. */
const wordHyphens = (s: string) => s.replace(/([A-Za-z]{2,})-(?=[A-Za-z]{2,})/g, "$1 ");
const words = (s: string) => wordHyphens(s).toLowerCase();

/** Pieces to compare: Chinese characters one by one, English as whole words; filler dropped. */
export function pieces(phrase: string): string[] {
  const t = words(phrase).replace(FILLER_ZH, " ");
  const out: string[] = [];
  // Math symbols are pieces too: "y=x+1" and "y=x-1" are different requests
  for (const m of t.matchAll(/[一-鿿]|[a-z0-9α-ω]+|[+\-×÷/^_=<>≤≥≠*·]/g)) if (!STOP_EN.has(m[0])) out.push(m[0]);
  return out;
}

/** Longest run of pieces both have in the same order (not necessarily next to each other). */
function shared(a: string[], b: string[]): number {
  let prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const row = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) row[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], row[j - 1]);
    prev = row;
  }
  return prev[b.length];
}

/** The word a phrase is about: its last two Chinese characters, or its last English word. */
function head(p: string[]): string[] {
  const last = p[p.length - 1] ?? "";
  return /^[\u4e00-\u9fff]$/.test(last) ? p.slice(-2) : [last];
}

/** Does `list` contain `run` right next to each other? */
function hasRun(list: string[], run: string[]): boolean {
  for (let i = 0; i + run.length <= list.length; i++) if (run.every((x, k) => list[i + k] === x)) return true;
  return false;
}

/** 0…1: how much two phrases ask for the same thing. 0 when what they are about differs. */
export function similarity(a: string, b: string): number {
  const pa = pieces(a), pb = pieces(b);
  if (pa.length < 2 || pb.length < 2) return pa.length && pa.join("") === pb.join("") ? 1 : 0;
  // what the shorter one is about must appear in the longer one ("电压" in "三相交流电压", not "电流")
  const [short, long] = pa.length <= pb.length ? [pa, pb] : [pb, pa];
  if (!hasRun(long, head(short))) return 0;
  return shared(pa, pb) / Math.max(pa.length, pb.length);
}

/**
 * Has numbers or math (operators, brackets, a decimal point): then only the very same request counts, letter for
 * letter ("1.5x" is not "15x", "x-y" is not "xy", "(x+1)^2" is not "x+1^2"). Better one more request than a wrong answer.
 */
export const hasMath = (s: string) => /[0-9+\-×÷/^_=<>≤≥≠*·().]/.test(wordHyphens(s));
/** The request letter for letter: only spaces and full-width brackets/commas are evened out, case is kept. */
const mathKey = (s: string) => s.replace(/\s+/g, "").replace(/（/g, "(").replace(/）/g, ")").replace(/，/g, ",").replace(/[。.]$/, "");
/** What makes two requests the same: math letter for letter, words by their pieces. */
export const requestKey = (s: string) => hasMath(s) ? "m:" + mathKey(s) : "p:" + pieces(s).join("");

/** Messy math compared exactly (numbers must match), ignoring spaces and full-width punctuation. */
const sameMath = (a: string, b: string) => a.replace(/[\s，,。]/g, "") === b.replace(/[\s，,。]/g, "");

export class AiMemory {
  constructor(public list: Remembered[]) {}

  /** Keep an accepted answer (the same request again replaces the old answer). */
  remember(kind: Remembered["kind"], intent: string, tex: string, name = "", now = Date.now(), on = "") {
    intent = intent.trim();
    if (!tex.trim() || (kind === "formula" ? pieces(intent).length < 2 : intent.length < (kind === "ask" ? 2 : 4))) return false;
    const i = this.list.findIndex(r => r.kind === kind && (kind === "rewrite" ? sameMath(r.intent, intent) : requestKey(r.intent) === requestKey(intent) && (r.on ?? "") === on));
    if (i >= 0) this.list.splice(i, 1);
    this.list.push({ intent, tex, name, kind, at: now, uses: 0, ...(on ? { on } : {}) });
    if (this.list.length > MAX_REMEMBERED) this.list.splice(0, this.list.length - MAX_REMEMBERED);
    return true;
  }

  /**
   * The remembered answer for a request, or null. For formulas, the phrase is tried as a whole and from each later
   * starting point ("所以 a 的三相电压" → "三相电压"), so words in front of it do not matter.
   */
  find(kind: Remembered["kind"], text: string, on = ""): Remembered | null {
    if (kind === "rewrite") return [...this.list].reverse().find(r => r.kind === "rewrite" && sameMath(r.intent, text)) ?? null;
    if (kind === "ask") { const k = requestKey(text); return k.length > 2 ? [...this.list].reverse().find(r => r.kind === "ask" && (r.on ?? "") === on && requestKey(r.intent) === k) ?? null : null; }
    const intent = intentOf(text);
    if (pieces(intent).length < 2) return null;
    // Numbers or math symbols in it: only the very same request counts (close is not good enough for math)
    if (hasMath(intent)) { const k = requestKey(intent); return [...this.list].reverse().find(r => r.kind === "formula" && requestKey(r.intent) === k) ?? null; }
    let best: Remembered | null = null, bestScore = 0;
    const starts = [...intent].map((_, i) => intent.slice(i)).filter(s => pieces(s).length >= 2);
    for (const r of this.list) {
      if (r.kind !== "formula" || hasMath(r.intent)) continue; // an answer for math is only for that very math
      const v = Math.max(...starts.map(s => similarity(r.intent, s)));
      if (v >= SAME && (v > bestScore || (v === bestScore && best && r.at > best.at))) { best = r; bestScore = v; }
    }
    return best;
  }

  /** Count a use (the list shows how often each answer saved a request). */
  used(r: Remembered) { r.uses++; }
}
