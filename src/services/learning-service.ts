// Everything learned from you: the index of your notes (formulas, words, tags, notation), your habits (picks, folders,
// order, your own versions), and watching a formula you just took to learn how you change it. No Obsidian here:
// the app passes in how to list and read notes (NoteSource).
import type { ChangeDesc } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { NoteSource, VaultIndex } from "../learning/vault-index";
import { HabitData, Habits, emptyHabits } from "../learning/habits";
import { styleSummary } from "../learning/style";
import { AiMemory } from "../learning/ai-memory";
import type { CoachSettings } from "../settings/settings";

export class LearningService {
  readonly index: VaultIndex;
  habits = new Habits(emptyHabits());
  private pending = new Map<string, number>();
  private watched: { view: EditorView; from: number; to: number; text: string; at: number } | null = null;

  constructor(notes: NoteSource, private settings: () => CoachSettings, private saveSoon: () => void) {
    this.index = new VaultIndex(notes);
  }

  get learner() { return this.index.learner; }
  /** AI answers you took, reused for similar requests (stored with the habits, so export / import / clear include them). */
  get memory() { return new AiMemory(this.habits.d.answers); }

  /** Habits from the saved settings (habits unused for about 9 months are forgotten). */
  load(d: HabitData) { this.habits = new Habits(d); this.habits.prune(); }

  /** Replace all learned habits (import, or start over from the habits window). */
  replaceHabits(d: HabitData) {
    this.settings().habits = d;
    this.habits = new Habits(d);
    this.saveSoon();
  }

  /** Learning on: read the whole vault. Off: forget at once (reads already running are discarded). */
  async rebuild() {
    if (this.settings().learnFromVault) await this.index.rebuild(); else this.index.stop();
  }

  /** Re-read one note a few seconds after it changes (typing fires "modify" on every save). */
  relearnSoon(path: string, stillThere: () => boolean) {
    if (!this.settings().learnFromVault) return;
    window.clearTimeout(this.pending.get(path));
    this.pending.set(path, window.setTimeout(() => {
      this.pending.delete(path);
      if (stillThere()) void this.index.update(path);
    }, 5000));
  }
  remove(path: string) { this.index.remove(path); }
  rename(from: string, to: string) { this.index.rename(from, to); }
  /** Plugin off: no more re-reads, and a full read still running is dropped. */
  stop() { for (const t of this.pending.values()) window.clearTimeout(t); this.pending.clear(); this.index.stop(); }

  /** A formula just taken with Tab, watched for a quick change of your own (see Habits.learnEdit). */
  watchEdit(view: EditorView, from: number, to: number, text: string) {
    this.watched = { view, from, to, text, at: Date.now() };
  }
  /** Every editor update: follow the watched formula; once the cursor leaves it (or after 30 s), learn your version. */
  trackEdit(view: EditorView, changes: ChangeDesc | null) {
    const w = this.watched;
    if (!w || w.view !== view) return;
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
