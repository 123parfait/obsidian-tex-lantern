import type { Suggestion } from "../core";
import { T } from "../i18n";
import { Style, detectStyle } from "./style";
import { Counts, MAX_PER_WORD, NEAR, NoteStats, PHRASE_LEN, SavedStats, bump, contextTokens, emptyStats, fromSaved, readNote, readSteps } from "./note-stats";
export type { SavedStats } from "./note-stats";
export { contextTokens } from "./note-stats";
import { Slicing, runSliced } from "./slices";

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
  private common = new Set<string>();         // words before too many different formulas to tell them apart

  clear() { this.styleCounts.clear(); this.ctx.clear(); this.common.clear(); this.phrases.clear(); this.notes.clear(); this.cmds.clear(); this.formulas.clear(); this.words.clear(); this.keys.clear(); this.tags.clear(); }

  private apply(st: NoteStats, sign: 1 | -1) {
    const steps = this.applySteps(st, sign);
    while (!steps.next().done) { /* all at once */ }
  }

  /** Add (or take away) one note's numbers, yielding every few hundred entries (see slices.ts). */
  private *applySteps(st: NoteStats, sign: 1 | -1): Generator<void> {
    let i = 0;
    for (const k of ["formulas", "words", "keys", "tags", "cmds"] as const)
      for (const [w, n] of st[k]) { bump(this[k], w, n * sign); if (++i % 500 === 0) yield; }
    for (const [w, n] of st.style) bump(this.styleCounts, w, n * sign);
    const add = (dst: Map<string, Counts>, key: string, what: string, n: number) => {
      let m = dst.get(key);
      if (!m) { if (sign < 0) return; m = new Map(); dst.set(key, m); }
      bump(m, what, n * sign);
      if (!m.size) dst.delete(key);
    };
    for (const [kc, n] of st.phrases) { const cut = kc.indexOf("|"); add(this.phrases, kc.slice(0, cut), kc.slice(cut + 1), n); if (++i % 500 === 0) yield; }
    for (const [kc, n] of st.near) {
      const cut = kc.indexOf(NEAR), f = kc.slice(cut + 1);
      for (const t of contextTokens(kc.slice(0, cut))) {
        if (this.common.has(t)) continue;
        // a word that comes before hundreds of different formulas ("可得", "where") says nothing about which one:
        // drop it (keeps memory bounded and each table small)
        const m = this.ctx.get(t);
        if (sign > 0 && m && m.size >= MAX_PER_WORD && !m.has(f)) { this.ctx.delete(t); this.common.add(t); continue; }
        add(this.ctx, t, f, n);
      }
      if (++i % 50 === 0) yield;
    }
  }

  /**
   * Learn one note in slices (a big note never holds the editor up for long, slices.ts). stop() true while the note
   * is being read: given up, nothing changed (later, see putSliced).
   */
  async setNoteSliced(path: string, text: string, s: Slicing, stop?: () => boolean): Promise<boolean> {
    const st = emptyStats();
    if (!(await runSliced(readSteps(text, st), s, stop))) return false;
    return this.putSliced(path, st, s, stop);
  }

  /** A note's numbers kept on disk, put back in slices (see restore). */
  restoreSliced(path: string, saved: SavedStats, s: Slicing, stop?: () => boolean): Promise<boolean> {
    return this.putSliced(path, fromSaved(saved), s, stop);
  }

  /**
   * Swap a note's numbers in, in slices. stop() true halfway leaves them half in: only for when everything is
   * about to be thrown away anyway (the caller clears the learner then).
   */
  private async putSliced(path: string, st: NoteStats, s: Slicing, stop?: () => boolean): Promise<boolean> {
    const old = this.notes.get(path);
    this.notes.set(path, st);
    if (old && !(await runSliced(this.applySteps(old, -1), s, stop))) return false;
    return runSliced(this.applySteps(st, 1), s, stop);
  }

  /** One note's numbers, to keep on disk (big tables trimmed to what counts most). */
  saved(path: string): SavedStats | null {
    const st = this.notes.get(path);
    if (!st) return null;
    const top = (m: Counts, max: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, max);
    return { formulas: top(st.formulas, 150), words: top(st.words, 80), keys: top(st.keys, 40), tags: top(st.tags, 40), cmds: top(st.cmds, 100),
      phrases: top(st.phrases, 150), near: top(st.near, 60), style: top(st.style, 40) };
  }

  /** A note's numbers kept on disk from an earlier session: used as they are, the note is not read again. */
  restore(path: string, saved: SavedStats) {
    this.removeNote(path);
    const st = fromSaved(saved);
    this.notes.set(path, st);
    this.apply(st, 1);
  }

  /** Paths of the notes learned from. */
  paths() { return [...this.notes.keys()]; }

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
   * Continue a Chinese phrase you often write ("读书" → "笔记"): from the last 2 characters, follow the most
   * common next character while at least half of what you wrote there agrees (and it was seen at least twice), and
   * no other next character was seen as often.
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
      const [best, second] = [...next].sort((a, b) => b[1] - a[1]);
      // Two ways to go on, seen as often: no clear winner, so nothing is guessed (and the order notes were read in never decides)
      if (!best || best[1] < need || (second && second[1] === best[1])) break;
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
