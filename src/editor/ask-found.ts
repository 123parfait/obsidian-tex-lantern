// The other notes that go along with a question (「笔记范围」, user 12-22; as chips under the question since 12-26, when 给
// at the far right was not understood, hard to see and one click too many):
//   ✓ 咖啡记录 B ×          goes along: the question names it (context/named-notes.ts), you put it on (📎, a click), or
//                          the range does not ask (这个文件夹, 整个笔记库, 自动 once you said it need not)
//   ＋ 带上「咖啡记录 A」     found on this computer, not sent unless you click it
//   这个笔记库以后都不用问     beside those: from then on what is found goes along by itself, still shown here with ×
// Papers and their cards found by themselves are one line, however many (ask-sources.ts, user 12-29).
// A click turns a chip into the other kind, so nothing is lost by a wrong one. Looked for again a moment after you stop
// typing, and once more right before sending where something goes by itself (what goes is what the question says now).
import { setTooltip } from "obsidian";
import { type FoundPart, cardsShort, isCard } from "../context/find-parts";
import type { RefScope } from "../context/scope";
import { type SourcesThere, drawSources, sourceRows } from "./ask-sources";
import { T } from "../i18n";
import { platform } from "../platform";

export interface FoundOpts {
  find(text: string, scope: RefScope): Promise<FoundPart[]>;
  where(part: FoundPart): string;
  /** Does this range ask before a found note goes along? */
  asks(scope: RefScope): boolean;
  /** The question names a note of this range (from the names alone, at once). */
  names(text: string, scope: RefScope): boolean;
  /** 「这个笔记库以后都不用问」 (none = not offered). */
  never?(): void;
  /** What can be searched once it is sent (ask-sources.ts): `goes` go along. */
  papers?(text: string, scope: RefScope, goes: readonly FoundPart[]): SourcesThere;
  /** The list changed (the line under it says how many go). */
  changed(): void;
}

export interface FoundRows {
  el: HTMLElement;
  /** A note you put on it yourself (📎): goes along whatever the question says, unless you take it out. */
  add(part: FoundPart): void;
  /** What goes now, with this range. */
  list(scope: RefScope): FoundPart[];
  /** What you chose yourself: put on (📎, a click), and taken out (paths). */
  chosen(): { own: FoundPart[]; out: string[] };
  /** A question kept from before comes back with what you had chosen: a passage only when it is found again now (its note may have changed). */
  restore(was: { own?: readonly FoundPart[]; out?: readonly string[] }, text: string, scope: RefScope): void;
  /** The question or the range changed: look again a moment later (now = right away). */
  update(text: string, scope: RefScope, now?: boolean): void;
  /** Something may go by itself and was not looked for with this very question yet: look first (`ensure`), then send. */
  waits(text: string, scope: RefScope): boolean;
  /** The range has what the question asks for (a note it names, your cards), and none of it goes along. */
  lacks(text: string, scope: RefScope): boolean;
  /** Look now if not yet (at most `ms`). False = it took too long: only what you put on goes. */
  ensure(text: string, scope: RefScope, ms?: number): Promise<boolean>;
  /** Papers are looked through once this is sent: it goes with something to look in, whatever chips are on. */
  searches(text: string, scope: RefScope): boolean;
  /** Drawn again (whether it asks was changed elsewhere). */
  redraw(): void;
  /** The list of the sources is opened (something in it has to be clicked). */
  openSources(): void;
  /** The chips and the words beside them, for the arrow keys. */
  chips(): HTMLElement[];
}

/** How long after the last key the notes are looked in. */
export const FIND_WAIT = 450;
/** At most this many notes put on a request yourself (📎, a click). */
const OWN_MAX = 3;
/** Put on with 📎: a whole note, chosen by you. */
const clipped = (p: FoundPart) => p.key.startsWith("own:");

const capped = (list: FoundPart[]) => { const keep = [...new Set(list.map(p => p.path))].slice(-OWN_MAX); return list.filter(p => keep.includes(p.path)); };

/** What there is, note by note: yours first. A whole note stands for all its passages. */
function byNote(parts: readonly FoundPart[]): [string, FoundPart[]][] {
  const by = new Map<string, FoundPart[]>();
  for (const p of parts) {
    const had = by.get(p.path) ?? [];
    if (!had.some(q => q.key === p.key || clipped(q) || q.named)) by.set(p.path, [...had, p]);
  }
  return [...by];
}

export function foundRows(parent: HTMLElement, o: FoundOpts): FoundRows {
  const el = parent.createDiv({ cls: "tl-askbox-found" });
  let open = false, mine: FoundPart[] = [], parts: FoundPart[] = [], forKey = "", asked = "", at: RefScope = "auto", seq = 0, timer = 0;
  let again: ReadonlySet<string> = new Set();
  const off = new Set<string>();
  const keyOf = (text: string, scope: RefScope) => scope + "\n" + text.trim();
  const isMine = (path: string) => mine.some(p => p.path === path);
  const would = (path: string) => isMine(path) || !o.asks(at) || parts.some(p => p.path === path && p.named);
  const goes = (path: string) => !off.has(path) && would(path);
  const notes = () => byNote([...mine, ...parts]);
  const listed = (scope: RefScope, is: (path: string, ps: FoundPart[]) => boolean) => notes().filter(([path, ps]) => is(path, ps) && (isMine(path) || scope === at)).flatMap(([, ps]) => ps);
  const list = (scope: RefScope) => listed(scope, goes);
  // (one taken out keeps its place in the list)
  const there = (text: string, scope: RefScope): SourcesThere => (text.trim() ? o.papers?.(text, scope, listed(scope, (path, ps) => (isCard(ps[0]) ? would : goes)(path))) : undefined) ?? { most: 0, list: [] };
  const sources = (text: string, scope: RefScope, all = notes()) => ({ there: there(text, scope), cards: all.map(([, ps]) => ps[0]).filter(isCard), goes, out: (path: string) => off.has(path) });
  const changed = () => { draw(); o.changed(); };
  const turn = (path: string, all: FoundPart[], on = goes(path)) => {
    if (on) { off.add(path); mine = mine.filter(p => p.path !== path || clipped(p)); }
    else { off.delete(path); if (all.length && !goes(path)) mine = capped([...mine, ...all]); }
    changed();
  };

  const chips = () => Array.from(el.querySelectorAll<HTMLElement>("[role=button]"));
  const draw = () => {
    const had = chips().indexOf(el.ownerDocument.activeElement as HTMLElement), every = notes(), all = every.filter(([, ps]) => !isCard(ps[0])), src = sources(asked, at, every), rowed = sourceRows(src), scrolled = el.querySelector(".tl-found-rows")?.scrollTop ?? 0;
    el.empty();
    for (const [path, ps] of all) chip(el, ps, goes(path), all.some(([p, qs]) => p !== path && qs[0].name === ps[0].name) ? o.where(ps[0]) : "", o.where(ps[0]), () => turn(path, ps));
    // (a paper that is searched comes back as it was: its card is not put on as well)
    const onNow = (path: string) => rowed.rows.some(r => r.path === path && r.on);
    const turned = (path: string) => turn(path, src.there.list.some(s => s.path === path) ? [] : every.find(([p]) => p === path)?.[1] ?? [], onNow(path));
    drawSources(el, { ...src, turn: turned, open, setOpen: x => { open = x; draw(); } }, button);
    if (scrolled) el.querySelector(".tl-found-rows")?.scrollTo(0, scrolled);
    const short = rowed.searched ? 0 : cardsShort(every.filter(([path]) => goes(path)).flatMap(([, ps]) => ps));
    if (short) el.createSpan({ cls: "tl-found-few", text: T(`只看最相关的 ${short} 篇，可能不全`, `Only the ${short} nearest are read: there may be more`) });
    if (o.never && o.asks(at) && every.some(([path]) => !goes(path) && !off.has(path) && !onNow(path))) neverWord(el, () => { o.never?.(); changed(); });
    if ((all.length || rowed.all) && !platform.touch) keyHint(el, T("按 ↓ 键选", "press ↓ to choose"), T("回车 选它 · Esc 回去", "Enter: do it · Esc: back"));
    if (had >= 0) chips()[Math.min(had, chips().length - 1)]?.focus();
  };

  const run = async (text: string, scope: RefScope) => {
    const key = keyOf(text, scope), my = ++seq;
    let got: FoundPart[] = [];
    try { got = text.trim() ? await o.find(text, scope) : []; } catch { got = []; }
    if (my !== seq) return;
    forKey = key; at = scope; asked = text; parts = got;
    if (again.size) { mine = capped([...mine, ...parts.filter(p => again.has(p.path))]); again = new Set(); }
    changed();
  };

  return {
    el, chips, redraw: draw,
    add(part) { off.delete(part.path); mine = capped([...mine.filter(p => p.path !== part.path), part]); changed(); },
    // (a range just changed: what was found for the one before does not go)
    list, searches: (text, scope) => sourceRows(sources(text, scope)).searched > 0, openSources: () => { open = true; draw(); },
    chosen: () => ({ own: mine, out: [...off] }),
    restore(was, text, scope) {
      mine = (was.own ?? []).filter(clipped); again = new Set((was.own ?? []).filter(p => !clipped(p)).map(p => p.path));
      off.clear();
      for (const p of was.out ?? []) off.add(p);
      window.clearTimeout(timer);
      void run(text, scope);
    },
    update(text, scope, now = false) {
      window.clearTimeout(timer);
      if (now) { void run(text, scope); return; }
      timer = window.setTimeout(() => void run(text, scope), FIND_WAIT);
    },
    lacks: (text, scope) => o.names(text, scope) && !notes().some(([path]) => goes(path)),
    waits: (text, scope) => forKey !== keyOf(text, scope) && (!o.asks(scope) || parts.some(p => p.named) || o.names(text, scope)),
    async ensure(text, scope, ms = 1500) {
      if (forKey === keyOf(text, scope)) return true;
      window.clearTimeout(timer);
      await Promise.race([run(text, scope), new Promise<void>(r => window.setTimeout(r, ms))]);
      if (forKey === keyOf(text, scope)) return true;
      // too slow (code review 12-22): nothing of another note goes, never what was found for the question before
      seq++; forKey = ""; parts = []; changed();
      return false;
    },
  };
}

/** The one or two keys of a line of choices: how to get to it, and once you are on it what works there. */
export function keyHint(el: HTMLElement, to: string, on: string) {
  const h = el.createSpan({ cls: "tl-keyhint", attr: { "aria-hidden": "true" } });
  h.createSpan({ cls: "tl-keyto", text: to });
  h.createSpan({ cls: "tl-keyon", text: on });
}

function button(el: HTMLElement, cls: string, run: () => void): HTMLElement {
  const b = el.createSpan({ cls, attr: { role: "button", tabindex: "-1" } });
  b.addEventListener("mousedown", e => e.preventDefault()); // the question keeps its cursor
  b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); run(); });
  return b;
}

/** One note: 「✓ 咖啡记录 B ×」 goes, 「＋ 带上「咖啡记录 A」」 does not. `twin` = where it is, when another one has the same name. */
function chip(el: HTMLElement, ps: readonly FoundPart[], on: boolean, twin: string, where: string, turn: () => void) {
  const name = ps[0].name + (twin && T(`（${twin}）`, ` (${twin})`)), c = button(el, "tl-found-chip " + (on ? "is-on" : "is-off"), turn);
  c.setAttribute("aria-pressed", String(on));
  c.createSpan({ cls: "tl-found-sign", text: on ? "✓" : "＋" });
  c.createSpan({ cls: "tl-found-name", text: on ? name : T(`带上「${name}」`, `Add “${name}”`) });
  if (ps[0].size) c.createSpan({ cls: "tl-found-size", text: ps[0].size });
  if (on) c.createSpan({ cls: "tl-found-x", text: "×" });
  const text = ps.map(p => (p.heading ? p.heading + "\n" : "") + p.text).join("\n\n");
  setTooltip(c, [on ? T("会发给 AI · 点一下不带", "Goes to AI · click to leave it out") : T("不点就不会发给 AI", "Not sent unless you click"), where, text.length > 300 ? text.slice(0, 300) + "…" : text].join("\n"), { placement: "bottom" });
}

function neverWord(el: HTMLElement, run: () => void) {
  const b = button(el, "tl-found-never", run);
  b.setText(T("这个笔记库以后都不用问", "Never ask again in this vault"));
  setTooltip(b, T("以后找到的笔记直接带上，发送前还是列在这里，点 × 去掉。\n想改回来：点「笔记范围」，选「先问我」。", "What is found goes along by itself from now on, still listed here before you send, with ×.\nTo change it back: Notes, then “Ask me first”."), { placement: "bottom" });
}
