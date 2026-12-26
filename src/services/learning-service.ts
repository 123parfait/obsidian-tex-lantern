// Everything learned from you: the index of your notes (formulas, words, tags, notation), your habits (picks, folders,
// order, your own versions), and watching a formula you just took to learn how you change it. No Obsidian here:
// the app passes in how to list and read notes (NoteSource).
import type { ChangeDesc } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { IndexStore, NoteSource, VaultIndex } from "../learning/vault-index";
import { SLICE_MS } from "../learning/slices";

/** Typed this recently: background learning goes on only in the gaps between keys. */
const TYPING_MS = 1200;
import { HabitData, Habits, emptyHabits } from "../learning/habits";
import { styleSummary } from "../learning/style";
import { AiMemory } from "../learning/ai-memory";
import type { CoachSettings } from "../settings/settings";

export class LearningService {
  readonly index: VaultIndex;
  habits = new Habits(emptyHabits());
  private pending = new Map<string, number>();
  /** When you last changed a note (background learning waits while you type). */
  private typedAt = 0;
  private watched: { view: EditorView; from: number; to: number; text: string; at: number } | null = null;

  constructor(notes: NoteSource, private settings: () => CoachSettings, private saveSoon: () => void, store?: IndexStore) {
    // background learning in slices of a few ms; while you type it waits (ARCHITECTURE.md: performance rules)
    this.index = new VaultIndex(notes, store, {
      budgetMs: SLICE_MS,
      pause: () => new Promise(r => window.setTimeout(r, 0)),
      busy: () => Date.now() - this.typedAt < TYPING_MS,
      // while you type: only in the gaps between keys (at the latest after a second), 2 ms at a time
      idle: () => new Promise(r => { if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(() => r(), { timeout: 1000 }); else window.setTimeout(r, 200); }),
      busyBudgetMs: 2,
    });
  }

  get learner() { return this.index.learner; }
  /** "Learn from my choices": off = habits stay as they are (still used), nothing new is kept. */
  private learnOn = () => this.settings().learnHabits !== false;
  /** AI answers you took, reused for similar requests (stored with the habits, so export / import / clear include them). */
  get memory() { return new AiMemory(this.habits.d.answers); }

  /** Habits from the saved settings (habits unused for about 9 months are forgotten). */
  load(d: HabitData) { this.habits = new Habits(d, this.learnOn); this.habits.prune(); }

  /** Replace all learned habits (import, or start over from the habits window). */
  replaceHabits(d: HabitData) {
    this.settings().habits = d;
    this.habits = new Habits(d, this.learnOn);
    this.saveSoon();
  }

  /**
   * After start-up (off the start-up path): bring back what was learned in earlier sessions from disk. No note is
   * read here; notes are read as you open and edit them.
   */
  start() { void this.index.restore(); }

  /** "Learn from my notes" switched: on → what was kept comes back; off → forget it all, on disk too. */
  async rebuild() {
    if (this.settings().learnFromVault) await this.index.restore(); else await this.index.forget();
  }

  /** "Learn from the whole vault once" (settings): every note, unchanged ones skipped. Returns how many were read. */
  async learnAll(): Promise<number> {
    const n = await this.index.learnAll();
    await this.index.flush();
    return n;
  }

  /**
   * A note you opened, or edited (once you stop typing for a moment): learn it. Only notes open in an editor:
   * a sync tool changing many files in the background is not a reason to read them.
   */
  relearnSoon(path: string, stillThere: () => boolean, delay = 5000) {
    if (!this.settings().learnFromVault) return;
    window.clearTimeout(this.pending.get(path));
    this.pending.set(path, window.setTimeout(() => {
      this.pending.delete(path);
      if (stillThere()) void this.index.update(path).then(changed => { if (changed) this.saveIndexSoon(); });
    }, delay));
  }
  remove(path: string) { void this.index.remove(path).then(() => this.saveIndexSoon()); }
  rename(from: string, to: string) { void this.index.rename(from, to).then(() => this.saveIndexSoon()); }

  /** What was learned goes to disk a while after the last change (not on every note). */
  private saveTimer: number | null = null;
  private saveIndexSoon() {
    if (this.saveTimer !== null || !this.index.dirty) return;
    this.saveTimer = window.setTimeout(() => { this.saveTimer = null; void this.index.flush(); }, 30_000);
  }

  /** Plugin off: no more reads; what changed is written now, then memory is freed. */
  stop() {
    for (const t of this.pending.values()) window.clearTimeout(t);
    this.pending.clear();
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = null;
    void this.index.flush(true); // takes what to write before the next line clears it
    this.index.stop();
  }

  /** A formula just taken with Tab, watched for a quick change of your own (see Habits.learnEdit). */
  watchEdit(view: EditorView, from: number, to: number, text: string) {
    this.watched = { view, from, to, text, at: Date.now() };
  }
  /** Every editor update: follow the watched formula; once the cursor leaves it (or after 30 s), learn your version. */
  trackEdit(view: EditorView, changes: ChangeDesc | null) {
    if (changes) this.typedAt = Date.now();
    const w = this.watched;
    if (!w || w.view !== view) return;
    // Another note was opened in this editor meanwhile (it tells nobody): what was watched is not here any more. An
    // error here ended the typing watcher of that editor for good, and with it a phone's gray text (iPhone test 12-23)
    if (w.to > (changes ? changes.length : view.state.doc.length)) { this.watched = null; return; }
    if (changes) { w.from = changes.mapPos(w.from, 1); w.to = Math.max(w.from, changes.mapPos(w.to, -1)); }
    const head = view.state.selection.main.head;
    if (head >= w.from && head <= w.to && Date.now() - w.at < 30_000) return;
    this.watched = null;
    const now = view.state.doc.sliceString(w.from, w.to);
    if (now !== w.text && this.habits.learnEdit(w.text, now)) this.saveSoon();
  }

  /** One line for the AI about how you write formulas (empty when learning from notes is off or nothing is clear). */
  styleNote(): string {
    const s = this.settings();
    return s.learnFromVault && s.styleRewrite ? styleSummary(this.learner.style()) : "";
  }
}
