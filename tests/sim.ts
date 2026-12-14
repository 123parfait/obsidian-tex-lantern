// A small stand-in for the editor: types text one character at a time, shows what gray text would appear after
// every keystroke (the plugin's own SuggestionService, minus what is learned from the vault and AI), and presses
// Tab / Backspace the way src/editor/keys.ts and math-assist.ts do. Used by the end-to-end test.
import { Suggestion, mathContext } from "../src/core";
import { fakeApp } from "./fake-app";
import { emptyPairAt, tabOutSkip } from "../src/features/math/edit";
import { linkTabOutSkip } from "../src/features/markdown";
import { leftoverItems, stopsAfter } from "../src/editor/slots";

export interface Shown { at: number; typed: string; line: string; id: string; insert: string; hint: string }

export class Sim {
  doc = "";
  cur = 0;
  slots: number[] = [];
  /** Every gray text that appeared while typing (one entry per keystroke that showed one). */
  log: Shown[] = [];
  /** Obsidian's own "auto pair brackets": ( [ { typed → the closing one is added after the cursor. */
  constructor(private autoPair = false) {}

  get before() { return this.doc.slice(0, this.cur); }
  get after() { return this.doc.slice(this.cur); }
  get line() { const b = this.before; return b.slice(b.lastIndexOf("\n") + 1); }
  get lineAfter() { const a = this.after; const i = a.indexOf("\n"); return i < 0 ? a : a.slice(0, i); }

  /** The plugin's own pipeline (SuggestionService), with nothing learned and no AI: what would show now. */
  app = fakeApp();
  compute(): Suggestion[] {
    const lineAfter = this.lineAfter;
    const rest = this.after.slice(lineAfter.length + 1);
    const nextLine = this.after.includes("\n") ? rest.split("\n")[0] : null;
    return this.app.service.candidates({ textBefore: this.before, lineBefore: this.line, lineAfter, nextLine, pos: this.cur, scene: "" }).filter(s => s.insert);
  }
  top(): Suggestion | undefined { return this.compute()[0]; }

  private insertAt(text: string) {
    this.doc = this.before + text + this.after;
    this.slots = this.slots.map(s => s > this.cur ? s + text.length : s);
    this.cur += text.length;
  }

  /** Type text one character at a time (a chunk in « » arrives at once, like a word from the input method). */
  type(text: string) {
    const parts = text.split(/(«[^»]*»)/).flatMap(p => p.startsWith("«") ? [p.slice(1, -1)] : [...p]);
    for (const ch of parts) {
      const closing: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
      if (this.autoPair && closing[ch] === undefined && ch.length === 1 && ")]}".includes(ch) && this.after.startsWith(ch)) { this.cur++; }
      else if (this.autoPair && closing[ch]) { this.insertAt(ch); this.doc = this.before + closing[ch] + this.after; }
      else this.insertAt(ch);
      const s = this.top();
      if (s) this.log.push({ at: this.cur, typed: ch, line: this.line, id: s.id, insert: s.insert, hint: s.hint });
    }
    return this;
  }

  /** Tab: take the gray text, else jump to the next empty box, else (in a formula) hop over a closing bracket. */
  tab(): string {
    const s = this.top();
    if (s) {
      const caret = s.insert.indexOf("§");
      const text = s.insert.replace(/§/g, "");
      const at = caret < 0 ? text.length : caret;
      const to = s.to ?? s.pos;
      this.doc = this.doc.slice(0, s.from) + text + this.doc.slice(to);
      const delta = text.length - (to - s.from);
      this.slots = this.slots.map(p => p >= to ? p + delta : p);
      const boxes = stopsAfter(text, at).map(p => s.from + p);
      this.cur = s.from + at;
      this.slots = boxes; // a new template replaces the boxes of the last one (as in keys.ts)
      return s.id;
    }
    if (this.slots.length) { this.cur = this.slots.shift()!; return "jump"; }
    const zone = mathContext(this.before).zone;
    const link = zone === "text" ? linkTabOutSkip(this.line, this.lineAfter) : null;
    if (link !== null) { this.cur += link; return "tab-out"; }
    if (zone === "math") {
      const n = tabOutSkip(this.after);
      if (n !== null) { this.cur += n; return "tab-out"; }
    }
    this.insertAt("\t");
    return "tab-char";
  }

  /** Backspace (an empty pair goes away together). */
  backspace() {
    const n = emptyPairAt(this.before, this.after);
    if (n) { this.doc = this.doc.slice(0, this.cur - n) + this.doc.slice(this.cur + n); this.cur -= n; return this; }
    this.doc = this.doc.slice(0, this.cur - 1) + this.after;
    this.cur--;
    return this;
  }

  /**
   * Enter, like Obsidian: in a list item the list goes on ("2. ", "- [ ] "), on an empty item the marker goes away.
   * A list from a template loses its own empty items below (as the watcher does in the editor).
   */
  enter() {
    const line = this.line, rest = this.lineAfter;
    if (!rest && /^\s*(?:[-*+] (?:\[[ xX]\] )?|\d+[.)] )$/.test(line)) { // empty item: end the list
      this.doc = this.doc.slice(0, this.cur - line.length) + this.after; this.cur -= line.length; this.slots = []; return this;
    }
    let next = "\n";
    const num = line.match(/^(\s*)(\d+)([.)]) \S/), task = line.match(/^(\s*)[-*+] \[[ xX]\] \S/), bullet = line.match(/^(\s*)([-*+]) \S/);
    if (!rest && num) next += `${num[1]}${Number(num[2]) + 1}${num[3]} `;
    else if (!rest && task) next += `${task[1]}- [ ] `;
    else if (!rest && bullet) next += `${bullet[1]}${bullet[2]} `;
    this.insertAt(next);
    const lineEnd = this.cur + this.lineAfter.length;
    for (const r of leftoverItems(this.doc, this.slots, lineEnd).reverse()) this.doc = this.doc.slice(0, r.from) + this.doc.slice(r.to);
    this.slots = [];
    return this;
  }
  /** Move the cursor just past the next `text` (clicking or arrowing there). */
  past(text: string) { this.cur = this.doc.indexOf(text, this.cur) + text.length; this.slots = []; return this; }
  /** Move the cursor to the end of the current line (End key). */
  end() { this.cur += this.lineAfter.length; this.slots = []; return this; }
}
