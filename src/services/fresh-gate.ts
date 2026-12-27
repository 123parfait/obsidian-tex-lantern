// Right before an answer goes into a note (user 12-26): the sentences it rests on are looked up once more, in the text
// as it stands now (an open note as you see it, not its file). One of them changed since, or its note gone: nothing is
// written, and you choose 「按新内容重算」 or 「仍插入旧答案」 (ui/stale-modal.ts). Every way in passes here: Tab and the
// ✓ of a phone, the button, picked sentences, 待插入, the panel, a tab, an answer brought back. Nothing is asked of AI
// by itself. An answer you chose to put in all the same is not held back again.
import type { EditorView } from "@codemirror/view";
import type { Suggestion } from "../core";
import type { Mark, Source } from "../core/source";
import { type NumberAt, otherNumbers } from "../discuss/to-note";
import { type SourceFinder, isOld } from "./source-find";

/** What an answer rests on, as far as its round says. */
export interface Rested { answer: string; sources?: readonly Source[]; marks?: readonly Mark[] }

/** What you are asked. */
export interface StaleAsk {
  /** The sentences that do not stand there any more. */
  changed: { source: Source; is: "changed" | "gone" }[];
  /** 按新内容重算 (left out where there is no discussion to go on with). */
  redo?: () => void;
  /** 仍插入旧答案. */
  anyway(): void;
  /** Go and look at the note. */
  open(s: Source): void;
  /** Neither: back to where you were. */
  back(): void;
}

/** What you are asked when a number is not in the sentence AI quoted for it (user 12-26: 92 ℃ of the morning, said of the afternoon). */
export interface OtherAsk { r: Rested; /** The part that goes in (left out = all of it). */ text?: string; /** 照样写进去. */ anyway(): void; /** 先不写. */ back(): void }

/** What to do once it is decided: the same way in again, or a new answer. */
export interface GateActs { again: () => void; redo?: () => void }

export interface GateDeps {
  sources: SourceFinder;
  /** Shows the choice (nobody can be asked: nothing is held back). */
  ask(a: StaleAsk): void;
  canAsk(): boolean;
  askOther?(a: OtherAsk): void;
  /** The round whose answer the gray text of a task shows, and asking it again. */
  roundOf(task: number): Rested | undefined;
  redo(view: EditorView, task: number): void;
  /** What an answer kept to bring back rests on. */
  keptOf(id: number): Rested | undefined;
}

/**
 * The sentences `text` rests on. A part of the answer: only its own ones, when each word of it has its own (or AI calls
 * it common knowledge). All of them for the whole answer, for one you edited, and for a part that says nothing of where
 * it comes from: AI often names its sources once, at the end (user 12-26).
 */
export function sourcesFor(r: Rested, text?: string): readonly Source[] {
  const all = r.sources ?? [], part = text?.trim() ?? "";
  if (!all.length || !part || part === r.answer.trim()) return all;
  const ids = new Set<number>();
  for (const l of part.split("\n").map(x => x.trim()).filter(Boolean)) {
    const at = r.answer.indexOf(l);
    if (at < 0) return all;
    let open = at + (/^(?:[-*+]|\d+[.)])\s+/.exec(l)?.[0].length ?? 0); // told up to here
    const told = (r.marks ?? []).filter(m => m.from < at + l.length && m.to > at).sort((a, b) => a.from - b.from);
    for (const m of told) {
      if ((m.is !== "source" && m.is !== "known") || said(r.answer.slice(open, m.from))) return all;
      m.ids?.forEach(i => ids.add(i));
      open = Math.max(open, m.to);
    }
    if (said(r.answer.slice(open, at + l.length))) return all;
  }
  return all.filter(s => ids.has(s.id));
}
const said = (s: string) => /[\p{L}\p{N}]/u.test(s);

export class FreshGate {
  private agreed = new WeakSet<Source | Mark>();
  private looked = false;
  constructor(private d: GateDeps) {}

  /** May it be written now? false = not yet: `w.again` runs once that is settled, or never. */
  pass(view: EditorView, r: Rested | undefined, text: string | undefined, w: GateActs): boolean { return this.fresh(view, r, text, w) && this.fits(view, r, text, w); }

  /** Is each number in the sentence AI quoted for it? If not, you are told before it goes in. */
  private fits(view: EditorView, r: Rested | undefined, text: string | undefined, w: GateActs): boolean {
    const list: NumberAt[] = r && this.d.askOther ? otherNumbers(r, text).filter(x => !this.agreed.has(x.mark)) : [];
    if (!r || !list.length) return true;
    this.d.askOther?.({ r, ...(text === undefined ? {} : { text }), back: () => view.focus(), anyway: () => { for (const x of list) this.agreed.add(x.mark); w.again(); } });
    return false;
  }

  private fresh(view: EditorView, r: Rested | undefined, text: string | undefined, w: GateActs): boolean {
    const { sources } = this.d;
    if (!r || !this.d.canAsk()) return true;
    const list = sourcesFor(r, text).filter(s => !this.agreed.has(s));
    if (!list.length) return true;
    // A note that is not open has to be read first (a moment): the same way in is gone again after it
    if (!this.looked && list.some(s => !sources.now(s))) { void this.read(list, w.again); return false; }
    const changed = list.flatMap(source => { const now = sources.now(source); return isOld(now) ? [{ source, is: now.is }] : []; });
    if (!changed.length) return true;
    this.d.ask({ changed, ...(w.redo ? { redo: w.redo } : {}), open: s => void sources.open(s), back: () => view.focus(),
      anyway: () => { for (const c of changed) this.agreed.add(c.source); w.again(); } });
    return false;
  }

  private async read(list: readonly Source[], again: () => void) {
    // (a note that changes while it is read is read once more)
    for (let i = 0; i < 3 && list.some(s => !this.d.sources.now(s)); i++) await this.d.sources.look(list);
    this.looked = true;
    try { again(); } finally { this.looked = false; }
  }

  /** The same for gray text: an answer waiting at its request, or one brought back. Anything else goes in as it is. */
  tab(view: EditorView, s: Suggestion, put: () => void): boolean {
    const task = s.task, r = task !== undefined ? this.d.roundOf(task) : s.kept !== undefined ? this.d.keptOf(s.kept) : undefined, doc = view.state.doc;
    // The gray text speaks of places in the note as it was: changed meanwhile, it is only shown again
    return this.pass(view, r, undefined, { again: () => { if (view.state.doc === doc) put(); }, ...(task === undefined ? {} : { redo: () => this.d.redo(view, task) }) });
  }
}
