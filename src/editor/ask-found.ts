// The passages of other notes found for a question (「会读」, user 12-22), listed under the request box before it is
// sent: each one goes along unless you take it out with ×. Looked for again a moment after you stop typing, and once
// more right before sending when the question changed since (so what goes is always what the question says now).
import { setTooltip } from "obsidian";
import { type FoundPart, partName } from "../context/find-parts";
import type { RefScope } from "../context/scope";
import { T } from "../i18n";

export interface FoundOpts {
  find(text: string, scope: RefScope): Promise<FoundPart[]>;
  where(part: FoundPart): string;
  /** The list changed (the line above it says how many go). */
  changed(): void;
}

export interface FoundRows {
  /** A note you put on it yourself (📎): goes along whatever the question says, unless you take it out. */
  add(part: FoundPart): void;
  /** The ones that go now (taken out ones never). */
  list(): FoundPart[];
  /** The question or the range changed: look again a moment later (now = right away). */
  update(text: string, scope: RefScope, now?: boolean): void;
  /** Looked for with this question and range already? */
  ready(text: string, scope: RefScope): boolean;
  /** Look now if not yet (at most `ms`), then go on. */
  /** False = the search took too long: nothing found goes (the list is empty now). */
  ensure(text: string, scope: RefScope, ms?: number): Promise<boolean>;
}

/** How long after the last key the notes are looked in. */
export const FIND_WAIT = 450;
/** At most this many notes put on a request yourself. */
const OWN_MAX = 3;

export function foundRows(parent: HTMLElement, o: FoundOpts): FoundRows {
  const el = parent.createDiv({ cls: "tl-askbox-found" });
  let own: FoundPart[] = [], parts: FoundPart[] = [], forKey = "", seq = 0, timer = 0;
  const dropped = new Set<string>();
  const keyOf = (text: string, scope: RefScope) => scope + "\n" + text.trim();

  const draw = () => {
    el.empty();
    for (const p of [...own, ...parts]) {
      const row = el.createDiv({ cls: "tl-askbox-found-row" });
      row.createSpan({ cls: "tl-askbox-found-ok", text: "✓" });
      row.createSpan({ cls: "tl-askbox-found-name", text: partName(p) });
      const snip = row.createSpan({ cls: "tl-askbox-found-snip" });
      marked(snip, p.snippet, p.terms);
      row.createSpan({ cls: "tl-askbox-found-where", text: o.where(p) });
      const x = row.createSpan({ cls: "tl-askbox-found-x", text: "×", attr: { role: "button", tabindex: "-1", "aria-label": T("这一段不带", "Leave this one out") } });
      x.addEventListener("mousedown", e => e.preventDefault());
      x.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); dropped.add(p.key); own = own.filter(q => q !== p); parts = parts.filter(q => q.key !== p.key); draw(); o.changed(); });
      setTooltip(row, p.text.length > 400 ? p.text.slice(0, 400) + "…" : p.text, { placement: "top" });
    }
    if (parts.length + own.length) el.createDiv({ cls: "tl-askbox-found-hint", text: T("按「发送」就会发出这些。不想带的点 ×。", "Send sends these too. Click × on any you do not want.") });
  };

  const run = async (text: string, scope: RefScope) => {
    const key = keyOf(text, scope), my = ++seq;
    let got: FoundPart[] = [];
    try { got = text.trim() ? await o.find(text, scope) : []; } catch { got = []; }
    if (my !== seq) return;
    forKey = key;
    parts = got.filter(p => !dropped.has(p.key));
    draw();
    o.changed();
  };

  return {
    add(part) { own = [...own.filter(q => q.key !== part.key), part].slice(-OWN_MAX); parts = parts.filter(q => q.path !== part.path); draw(); o.changed(); },
    list: () => [...own, ...parts.filter(p => !own.some(q => q.path === p.path))],
    update(text, scope, now = false) {
      window.clearTimeout(timer);
      if (now) { void run(text, scope); return; }
      timer = window.setTimeout(() => void run(text, scope), FIND_WAIT);
    },
    ready: (text, scope) => forKey === keyOf(text, scope),
    async ensure(text, scope, ms = 1500) {
      if (forKey === keyOf(text, scope)) return true;
      window.clearTimeout(timer);
      await Promise.race([run(text, scope), new Promise<void>(r => window.setTimeout(r, ms))]);
      if (forKey === keyOf(text, scope)) return true;
      // too slow (code review 12-22): nothing of another note goes, never what was found for the question before
      seq++; forKey = ""; parts = []; draw(); o.changed();
      return false;
    },
  };
}

/** The words of the question marked in a piece of text (as text, never as HTML). */
function marked(el: HTMLElement, text: string, terms: readonly string[]) {
  const low = text.toLowerCase();
  let i = 0;
  while (i < text.length) {
    let at = -1, len = 0;
    for (const t of terms) { const j = low.indexOf(t, i); if (j >= 0 && (at < 0 || j < at || (j === at && t.length > len))) { at = j; len = t.length; } }
    if (at < 0) { el.appendText(text.slice(i)); break; }
    // words that overlap ("萃取" + "取率") are one mark
    let end = at + len;
    for (let grew = true; grew;) { grew = false; for (const t of terms) { const j = low.indexOf(t, at); if (j >= 0 && j < end && j + t.length > end) { end = j + t.length; grew = true; } } }
    if (at > i) el.appendText(text.slice(i, at));
    el.createEl("mark", { text: text.slice(at, end) });
    i = end;
  }
}
