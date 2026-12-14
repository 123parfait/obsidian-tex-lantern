import type { Suggestion } from "../core";
import { T } from "../i18n";
import { Style, detectStyle, styleMarks } from "./style";

type Counts = Map<string, number>;
/** How many characters a Chinese phrase completion adds at most. */
const PHRASE_LEN = 4;
/** What one note contributes; kept per file so an edit only re-reads that file. */
interface NoteStats { formulas: Counts; words: Counts; keys: Counts; tags: Counts; cmds: Counts; phrases: Counts; ctx: Counts; style: Counts }

const bump = (map: Counts, k: string, by = 1) => {
  const n = (map.get(k) ?? 0) + by;
  if (n > 0) map.set(k, n); else map.delete(k);
};

/** Reads one note: formulas (+ each right-hand side), long English words, property names, tags, \\commands. */
function readNote(text: string): NoteStats {
  const st: NoteStats = { formulas: new Map(), words: new Map(), keys: new Map(), tags: new Map(), cmds: new Map(), phrases: new Map(), ctx: new Map(), style: new Map() };
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (fm) {
    let inTags = false;
    for (const line of fm[1].split(/\r?\n/)) {
      const kv = line.match(/^([\w-]+):\s*(.*)$/);
      if (kv) {
        bump(st.keys, kv[1]);
        inTags = /^tags$/i.test(kv[1]);
        if (inTags && kv[2]) kv[2].replace(/[[\]]/g, "").split(/[,\s]+/).filter(Boolean).forEach(t => bump(st.tags, t.replace(/^#/, "")));
      } else if (inTags) {
        const item = line.match(/^\s*-\s*(.+)$/);
        if (item) bump(st.tags, item[1].trim().replace(/^#/, ""));
      }
    }
  }
  for (const t of text.match(/(?:^|\s)#[\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*/gu) ?? []) bump(st.tags, t.trim().slice(1));
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const f = (m[1] ?? m[2]).trim();
    for (const c of f.match(/\\[a-zA-Z]+/g) ?? []) bump(st.cmds, c.slice(1));
    for (const [k, n] of Object.entries(styleMarks(f))) bump(st.style, k, n);
    if (f.length > 300) continue;
    // the whole formula, plus each right-hand side so "y = \frac{1}{N}..." also completes after any "="
    for (const p of [f, ...rightHandSides(f)]) if (p.length >= 4) bump(st.formulas, p);
    // words just before the formula, so "由电压方程可得 $" can bring back the formula you wrote after those words
    if (f.length >= 4 && f.length <= 200) for (const t of contextTokens(text.slice(Math.max(0, m.index - 60), m.index))) bump(st.ctx, t + "|" + f);
  }
  const prose = text.replace(re, " ");
  for (const w of prose.match(/[A-Za-z][A-Za-z-]{5,}/g) ?? []) bump(st.words, w);
  // Chinese: for every 2 characters, what usually comes next (up to 4 characters, within one clause)
  for (const run of prose.match(/[\u4e00-\u9fff]{3,}/g) ?? [])
    for (let i = 0; i + 2 < run.length; i++) bump(st.phrases, run.slice(i, i + 2) + "|" + run.slice(i + 2, i + 2 + PHRASE_LEN));
  return st;
}

/** Learns formulas and long words from the user's own notes, for longer local ghost text. */
export class Learner {
  private notes = new Map<string, NoteStats>();
  private formulas: Counts = new Map();
  private words: Counts = new Map();
  private keys: Counts = new Map();   // property names used in notes
  private tags: Counts = new Map();   // tags used anywhere
  cmds: Counts = new Map();           // how often each \\command appears in your formulas
  private styleCounts: Counts = new Map(); // \\dfrac vs \\frac, \\mathrm{d}x vs dx… (see style.ts)
  private phrases = new Map<string, Counts>(); // last 2 Chinese characters → what came next, how often
  private ctx = new Map<string, Counts>();     // a word → formulas written right after it

  clear() { this.styleCounts.clear(); this.ctx.clear(); this.phrases.clear(); this.notes.clear(); this.cmds.clear(); this.formulas.clear(); this.words.clear(); this.keys.clear(); this.tags.clear(); }

  private apply(st: NoteStats, sign: 1 | -1) {
    for (const k of ["formulas", "words", "keys", "tags", "cmds"] as const)
      for (const [w, n] of st[k]) bump(this[k], w, n * sign);
    for (const [w, n] of st.style) bump(this.styleCounts, w, n * sign);
    for (const [src, dst] of [[st.phrases, this.phrases], [st.ctx, this.ctx]] as const)
      for (const [kc, n] of src) {
        const cut = kc.indexOf("|");
        const key = kc.slice(0, cut);
        let m = dst.get(key);
        if (!m) { if (sign < 0) continue; m = new Map(); dst.set(key, m); }
        bump(m, kc.slice(cut + 1), n * sign);
        if (!m.size) dst.delete(key);
      }
  }

  /** Add or replace one file's contribution (called when a note is created or edited). */
  setNote(path: string, text: string) {
    this.removeNote(path);
    const st = readNote(text);
    this.notes.set(path, st);
    this.apply(st, 1);
  }

  removeNote(path: string) {
    const old = this.notes.get(path);
    if (old) { this.apply(old, -1); this.notes.delete(path); }
  }

  renameNote(from: string, to: string) {
    const st = this.notes.get(from);
    if (st) { this.notes.delete(from); this.notes.set(to, st); }
  }

  has(path: string) { return this.notes.has(path); }
  get noteCount() { return this.notes.size; }

  /** Add text that has no file (tests). */
  addNote(text: string) { this.setNote(`#${this.notes.size}`, text); }

  get size() { return this.formulas.size; }

  /** Formula written before that starts with what is being typed (whole formula or the part after = , or space). */
  math(content: string, pos: number): Suggestion[] {
    const starts = new Set<string>([content.trimStart()]);
    const cut = content.search(/[=,]\s*[^=,]*$/);
    if (cut >= 0) starts.add(content.slice(cut + 1).trimStart());
    const out: { s: Suggestion; n: number }[] = [];
    const seen = new Set<string>();
    for (const typed of starts) {
      if (typed.length < 2) continue;
      for (const [f, n] of this.formulas) {
        if (f.length <= typed.length || !f.startsWith(typed)) continue;
        const rest = f.slice(typed.length);
        if (seen.has(rest)) continue;
        seen.add(rest);
        out.push({ n: n * 100 + typed.length, s: { id: "learned-math", from: pos, pos, insert: rest, replace: false, hint: T("你以前在笔记里写过这个公式", "You wrote this formula before in your notes"), math: true } });
      }
    }
    return out.sort((a, b) => b.n - a.n).slice(0, 4).map(o => o.s);
  }

  /** Property names in the note's properties block (first lines between ---). */
  propertyKey(typed: string, pos: number): Suggestion[] {
    const common = ["tags", "aliases", "date", "cssclasses"];
    const all = new Map(this.keys);
    common.forEach((k, i) => all.set(k, (all.get(k) ?? 0) + 0.5 - i * 0.1));
    return [...all].filter(([k]) => k.toLowerCase().startsWith(typed.toLowerCase()) && k !== typed)
      .sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([k]) => ({ id: "prop-key:" + k, from: pos - typed.length, pos, insert: k + ": ", replace: false, hint: "", math: false, label: k }))
      .map(s => ({ ...s, from: pos, insert: s.insert.slice(typed.length) }));
  }

  /** Tags used before, for the tags property. */
  tag(typed: string, pos: number): Suggestion[] {
    return [...this.tags].filter(([t]) => t.toLowerCase().startsWith(typed.toLowerCase()) && t !== typed)
      .sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([t]) => ({ id: "prop-tag:" + t, from: pos, pos, insert: t.slice(typed.length), replace: false, hint: "", math: false, label: t }));
  }

  /**
   * Continue a Chinese phrase you often write ("电机" → "控制"): from the last 2 characters, follow the most
   * common next character while at least half of what you wrote there agrees (and it was seen at least twice).
   */
  phrase(lineBefore: string, pos: number): Suggestion[] {
    const m = lineBefore.match(/[\u4e00-\u9fff]{2}$/);
    const conts = m && this.phrases.get(m[0]);
    if (!conts) return [];
    let total = 0;
    for (const n of conts.values()) total += n;
    const need = Math.max(2, total / 2);
    let out = "";
    while (out.length < PHRASE_LEN) {
      const next = new Map<string, number>();
      for (const [c, n] of conts) if (c.length > out.length && c.startsWith(out)) bump(next, c[out.length], n);
      const best = [...next].sort((a, b) => b[1] - a[1])[0];
      if (!best || best[1] < need) break;
      out += best[0];
    }
    return out.length >= 1 ? [{ id: "learned-phrase", from: pos, pos, insert: out, replace: false, hint: "", math: false }] : [];
  }

  /** Formulas you wrote after similar words before (at least two matching words), best first. */
  /** How you like to write formulas, from all your notes (clear preferences only). */
  style(): Style { return detectStyle(this.styleCounts); }

  guess(textBefore: string, limit = 2): { tex: string; score: number }[] {
    const score = new Map<string, number>();
    for (const t of contextTokens(textBefore.slice(-80))) for (const [f, n] of this.ctx.get(t) ?? []) bump(score, f, n);
    return [...score].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([tex, score]) => ({ tex, score }));
  }

  /** Complete a long English word used before in the vault. */
  word(lineBefore: string, pos: number): Suggestion[] {
    const m = lineBefore.match(/(?:^|[^A-Za-z-])([A-Za-z][A-Za-z-]{2,})$/);
    if (!m) return [];
    const typed = m[1];
    const hits = [...this.words].filter(([w]) => w.length > typed.length + 1 && w.startsWith(typed))
      .sort((a, b) => b[1] - a[1]).slice(0, 3);
    return hits.map(([w]) => ({ id: "learned-word", from: pos, pos, insert: w.slice(typed.length), replace: false, hint: "", math: false }));
  }
}

/** Words that describe what a formula is about: Chinese character pairs and English words of 4+ letters. */
export function contextTokens(text: string): string[] {
  const out = new Set<string>();
  for (const run of text.match(/[\u4e00-\u9fff]{2,}/g) ?? []) for (let i = 0; i + 2 <= run.length; i++) out.add(run.slice(i, i + 2));
  for (const w of text.toLowerCase().match(/[a-z]{4,}/g) ?? []) out.add(w);
  return [...out];
}

/** Parts after each top-level "=" (not the ones inside braces like \sum_{i=1}). */
function rightHandSides(f: string): string[] {
  const out: string[] = [];
  let depth = 0;
  for (let i = 0; i < f.length; i++) {
    const c = f[i];
    if (c === "{") depth++;
    else if (c === "}") depth = Math.max(0, depth - 1);
    else if (c === "=" && depth === 0) out.push(f.slice(i + 1).trim());
  }
  return out;
}
