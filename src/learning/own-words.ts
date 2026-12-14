// Your own words for formulas, like an input method's user dictionary:
//   own formulas  you wrote the same formula right after the same words (e.g. "三相功率 $P=\sqrt{3}UI\cos\varphi$")
//                 on two different lines → typing those words again offers it (also right after $)
//   shortcuts     you taught a short letter word once with ";;sxgl 就是三相功率" → typing sxgl offers what it stands for
// Only what you wrote yourself or taught on purpose; nothing is guessed from a dictionary. All of it stays in the
// habits (data.json on this device), capped, visible and removable in "My habits". No Obsidian here.
import type { Suggestion } from "../core";
import { T } from "../i18n";

export interface OwnFormula {
  name: string;      // the words before the formula ("三相功率", "ohm's law")
  tex: string;       // the formula, without $
  sep: string;       // what you put between the words and the $ (" ", "：", "为 ")
  lines: string[];   // small fingerprints of the different lines it was written on (2 = learned)
  t: number;         // last time written
}

/** Written after the same words on this many different lines before it is offered. */
export const OWN_AFTER = 2;
const MAX_OWN = 200;
const MAX_SHORT = 200;

const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

const LEAD_ZH = /^(?:由|根据|按照|利用|代入|对于|其中|即|则|所以|因此|故|又|而|且|设|令|把|将|用|所以说|可知)/;
const TAIL_ZH = /(?:[:：=＝]|为|是|等于|可写成|写成|如下|可得|得到|得出|即|的公式|的表达式)$/;
const LEAD_EN = /^(?:by|from|using|use|the|so|then|thus|and|where|with|here|now)\s+/i;
const TAIL_EN = /(?:\s+(?:is given by|is|are|equals|gives|reads|becomes)|\s*[:=])$/i;

/**
 * The words that name what comes next, from the text right before a formula on its line: the last clause, without
 * list / heading marks, linking words ("由…可得", "is given by") or formatting. "" when it is no name (too long, math…).
 * end = where those words end in text (what follows them up to the $ is the separator).
 */
export function nameBefore(text: string): { name: string; end: number } {
  let start = 0;
  for (let i = text.length - 1; i >= 0; i--) if (/[，。；！？,;!?（）()【】[\]、$]/.test(text[i])) { start = i + 1; break; }
  let clause = text.slice(start);
  const mark = /^\s*(?:#{1,6}\s+|[-*+]\s+(?:\[.\]\s+)?|\d+[.)]\s+|>\s*)*/.exec(clause)?.[0] ?? "";
  start += mark.length;
  clause = clause.slice(mark.length);
  let end = start + clause.length;
  for (let n = 0; n < 4; n++) {
    const trimmed = clause.replace(/\s+$/, "");
    const tail = /[一-鿿]/.test(trimmed) ? TAIL_ZH.exec(trimmed) : TAIL_EN.exec(trimmed);
    end -= clause.length - trimmed.length + (tail ? tail[0].length : 0);
    clause = tail ? trimmed.slice(0, -tail[0].length) : trimmed;
    if (!tail) break;
  }
  let name = clause.replace(/\*\*|__|==/g, "").trim();
  if (/[一-鿿]/.test(name)) {
    name = name.replace(LEAD_ZH, "");
    const ok = /^[一-鿿A-Za-z0-9'’ -]{2,12}$/.test(name) && (name.match(/[一-鿿]/g)?.length ?? 0) >= 2;
    return ok ? { name, end } : { name: "", end };
  }
  for (let n = 0; n < 3 && LEAD_EN.test(name); n++) name = name.replace(LEAD_EN, "");
  name = name.toLowerCase();
  const words = name.split(/\s+/);
  const ok = /^[a-z][a-z'’ -]*[a-z]$/.test(name) && name.length >= 4 && words.length <= 5;
  return ok ? { name, end } : { name: "", end };
}

/** The formulas on one line with the words before each one ("三相功率 $…$", "Ohm's law: $$V = IR$$"). */
export function namedOnLine(line: string): { name: string; tex: string; sep: string }[] {
  const text = line.replace(/`[^`]*`/g, m => " ".repeat(m.length)); // `code` is not a formula
  const out: { name: string; tex: string; sep: string }[] = [];
  const re = /\$\$([^$]+)\$\$|\$([^$\s][^$]*?)\$/g;
  let m: RegExpExecArray | null, prev = 0;
  while ((m = re.exec(text))) {
    const tex = (m[1] ?? m[2]).trim(), before = text.slice(prev, m.index);
    prev = m.index + m[0].length;
    if (tex.length < 2 || tex.length > 300 || m[1] != null) continue; // a $$ block in a line is rare: only inline ones
    const { name, end } = nameBefore(before);
    if (name) out.push({ name, tex, sep: before.slice(end) });
  }
  return out;
}

/** Same words, or one says it with a little more ("三相功率" / "三相有功功率" are different; "电压方程" / "由电压方程" the same). */
const similar = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 2 && (a.endsWith(b) || b.endsWith(a)));

/** A line you finished: remember its named formulas. True when something changed. */
export function learnOwn(mine: OwnFormula[], line: string, now = Date.now()): boolean {
  let changed = false;
  const h = hash(line.trim());
  for (const f of namedOnLine(line)) {
    const e = mine.find(x => x.tex === f.tex && similar(x.name, f.name));
    if (!e) { mine.push({ name: f.name, tex: f.tex, sep: f.sep, lines: [h], t: now }); changed = true; continue; }
    if (f.name.length < e.name.length) e.name = f.name; // the shorter words are the name
    e.sep = f.sep; e.t = now;
    if (!e.lines.includes(h)) { e.lines = [...e.lines, h].slice(-4); changed = true; }
  }
  if (mine.length > MAX_OWN) { mine.sort((a, b) => a.t - b.t); mine.splice(0, mine.length - MAX_OWN); }
  return changed;
}

/** Your formulas for the words before a $ (written there at least twice), most recent first. */
export function ownFor(mine: OwnFormula[], textBefore: string): OwnFormula[] {
  const { name } = nameBefore(textBefore);
  if (!name) return [];
  return mine.filter(e => e.lines.length >= OWN_AFTER && similar(e.name, name)).sort((a, b) => b.t - a.t);
}

/** ";;sxgl 就是三相功率", ";;sxgl = 三相功率", ";;ohm means Ohm's law": a shortcut to keep, or null. */
export function shortcutIn(request: string): { abbr: string; to: string } | null {
  const m = /^(?:以后|今后|from now on)?\s*([A-Za-z][A-Za-z0-9]{1,9})\s*(?:就是|是|代表|表示|指的是|=|＝|→|->)\s*(.+)$/i.exec(request.trim())
    ?? /^([A-Za-z][A-Za-z0-9]{1,9})\s+(?:means|stands for|is short for)\s+(.+)$/i.exec(request.trim());
  if (!m) return null;
  const to = m[2].trim().replace(/[。.]$/, "");
  return to && to.length <= 300 && to.toLowerCase() !== m[1].toLowerCase() ? { abbr: m[1].toLowerCase(), to } : null;
}

/** Keep a shortcut (newest wins; at most MAX_SHORT, oldest go first). */
export function addShortcut(short: Record<string, string>, abbr: string, to: string) {
  delete short[abbr];
  short[abbr] = to;
  const keys = Object.keys(short);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_SHORT))) delete short[k];
}

export interface OwnInput {
  lineBefore: string; lineAfter: string; pos: number;
  zone: "text" | "math"; inFormula: boolean;
  mine: OwnFormula[]; short: Record<string, string>;
  /** A well-known formula with this name (the local list), or null. */
  byName(name: string): string | null;
}

/** Gray text from your own words: a shortcut you taught, or your formula after the words you write it after. */
export function ownItems(o: OwnInput): Suggestion[] {
  const out: Suggestion[] = [];
  // A shortcut: the whole short word right before the cursor
  const ab = /(?:^|[^A-Za-z0-9\\])([A-Za-z][A-Za-z0-9]{1,9})$/.exec(o.lineBefore);
  const to = ab && !/^[A-Za-z0-9]/.test(o.lineAfter) ? o.short[ab[1].toLowerCase()] : undefined;
  if (ab && to) {
    const from = o.pos - ab[1].length;
    const given = /^\$+([^$]+)\$+$/.exec(to)?.[1].trim();
    const tex = given ?? o.mine.find(e => similar(e.name, to.toLowerCase()) || similar(e.name, to))?.tex ?? o.byName(to);
    const hint = T(`你教的缩写：${ab[1]} → ${to}`, `Your shortcut: ${ab[1]} → ${to}`);
    if (tex) out.push({ id: "shortcut", from, pos: o.pos, insert: o.inFormula ? tex + "§" : "$" + tex + "$§", replace: true, math: o.inFormula, label: tex, hint, sure: 96, cand: "shortcut:" + ab[1].toLowerCase(), preview: { tex, display: false } });
    if (!o.inFormula && !given) out.push({ id: "shortcut-words", from, pos: o.pos, insert: to + "§", replace: true, math: false, label: to, hint, sure: tex ? 94 : 96, cand: "shortcut-words:" + ab[1].toLowerCase() });
    if (out.length) return out;
  }
  // Your formula, right after the words you write it after (in running text, at the end of the line)
  if (o.zone !== "text" || o.inFormula || o.lineAfter.trim() || /^\s*#/.test(o.lineBefore)) return out; // not in a title
  const { name, end } = nameBefore(o.lineBefore);
  if (!name) return out;
  const typed = o.lineBefore.slice(end);
  for (const e of ownFor(o.mine, o.lineBefore).slice(0, 2)) {
    const sep = !typed ? e.sep : e.sep.startsWith(typed) ? e.sep.slice(typed.length) : /\s$/.test(typed) ? "" : " ";
    out.push({ id: "own-formula", from: o.pos, pos: o.pos, insert: sep + "$" + e.tex + "$§", replace: false, math: false, label: e.tex, sure: 80, cand: "own:" + e.tex,
      hint: T(`你在「${e.name}」后面写过这条公式`, `You wrote this formula after “${e.name}” before`), preview: { tex: e.tex, display: false } });
  }
  return out;
}
