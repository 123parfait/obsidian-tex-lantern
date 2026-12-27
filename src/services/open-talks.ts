// The kept discussions that are open in this session: which talk is which kept name, also of those whose place went a
// moment ago. A discussion stays the same talk while Obsidian runs: when its text comes back (Ctrl+Z, pasted back) it
// goes on as itself, never as a second one next to it. What is kept and written is in task-history.ts.
import type { History } from "../discuss/history";
import type { HistoryHost } from "./history-host";

export abstract class OpenTalks {
  abstract readonly store: History;
  /** Talk number (this session) → its kept name. */
  protected keys = new Map<number, string>();
  /** Talks that were deep at some point (a ";;" discussion asked on with ";;;" is a deep one from then on). */
  protected deep = new Set<number>();
  /** Talks of this session whose place went (kept as lost, by this name): what happens to them now does not touch the record. */
  protected gone = new Map<number, string>();
  /** Talks with no place in an open note, gone on with in a tab (follow-ups.floats): their record keeps no place. */
  floating: (talk: number) => boolean = () => false;
  protected abstract closed: boolean;
  constructor(protected d: HistoryHost) {}
  abstract bind(talk: number, key: string): void;
  abstract changed(talk: number): void;

  /** The kept name of a talk (made when it is first kept). */
  keyOf(talk: number): string | undefined { return this.keys.get(talk); }
  /** The talk a kept discussion is open as in this session (undefined = not open). */
  talkOf(key: string): number | undefined { for (const [t, k] of this.keys) if (k === key) return t; return undefined; }
  /** A kept discussion is open in this session already (as some talk). */
  live(key: string): boolean { return this.talkOf(key) !== undefined; }
  /** The kept name of a talk, also when its place went. */
  nameOf(talk: number): string | undefined { return this.keys.get(talk) ?? this.gone.get(talk); }
  /** The talk a kept discussion was before its place went, while that is still remembered (it comes back as that one, never as a second one). */
  wasTalk(key: string): number | undefined { for (const [t, k] of this.gone) if (k === key && this.d.talks.get(t)) return t; return undefined; }
  /** Its place went and its record says so: whether it has one again is for task-revive.ts to find. */
  waitsOff(talk: number): boolean { const key = this.gone.get(talk); return key !== undefined && !!this.store.get(key); }
  /** You took it off its place (取消关联): only you link it again, whatever its text does and wherever it goes on. */
  tookOff(talk: number): boolean { const key = this.nameOf(talk), rec = key === undefined ? undefined : this.store.get(key); return !!rec?.lost && !rec.place; }
  /**
   * A kept discussion goes on in a tab with no place in an open note (新的讨论, or one whose place is gone): open as
   * this talk, still lost (or never placed) until you link it somewhere.
   */
  float(talk: number, key: string) {
    this.gone.delete(talk);
    this.keys.set(talk, key);
    if (this.store.get(key)?.mode !== "quick") this.deep.add(talk);
  }

  /**
   * Text is back (Ctrl+Z): a discussion whose place was gone, or that goes on in a tab with no place, stands in its
   * note again. It goes on as itself: linked again, and kept.
   */
  back() {
    if (this.closed) return;
    for (const [talk, key] of [...this.gone, ...[...this.keys].filter(([t]) => this.floating(t))]) {
      const t = this.d.talks.get(talk), rec = this.store.get(key), open = this.talkOf(key);
      if (!t || !rec || this.tookOff(talk) || (open !== undefined && open !== talk) || !this.d.stands?.(talk)) continue;
      // An answer that waited at a request deleted with the rest is in the record only
      if (rec.rounds.some(r => r.id && !t.rounds.some(x => x.id === r.id))) this.d.talks.revive(talk, t.note, talk, { rounds: rec.rounds, seen: t.seen || rec.seen, deep: t.deep });
      if (t.unread) this.d.talks.unread(talk, true);
      this.d.landed?.(talk);
      this.bind(talk, key);
      this.changed(talk);
    }
  }
}
