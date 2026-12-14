// Long background work (learning a big note, restoring saved notes) done in small slices: each slice keeps the main
// thread for at most a few milliseconds, then lets the editor run; while you are typing, it goes on only in the gaps
// between keys, in even smaller slices (so typing on and on never stops learning, and never feels it).
// The work is written as a generator that yields often; runSliced decides when to stop and let others run.

export interface Slicing {
  /** Longest a slice may keep the main thread (ms). */
  budgetMs: number;
  /** Let the editor run (a macrotask in the app; tests may pass a plain promise). */
  pause(): Promise<void>;
  /** You are typing: the work goes on only in the gaps between keys, in smaller slices (never stops altogether). */
  busy?(): boolean;
  /** Wait for a gap while you type (the browser's idle time; at the latest after a second). */
  idle?(): Promise<void>;
  /** Longest slice while you type (ms). */
  busyBudgetMs?: number;
  /** Each slice's length, for measuring (tests). */
  onSlice?(ms: number): void;
}

/** The budget the performance rule allows for background work (ARCHITECTURE.md: under 8 ms at a time). */
export const SLICE_MS = 4;

/** Plain promises, no waiting (tests, and where nothing else runs). */
export const NO_SLICING: Slicing = { budgetMs: Infinity, pause: () => Promise.resolve() };

/**
 * Run steps in slices. stop() is checked between slices: true = give up (returns false); only pass it where giving
 * up halfway leaves nothing half-done.
 */
export async function runSliced(steps: Iterable<unknown>, s: Slicing, stop?: () => boolean): Promise<boolean> {
  const now = () => performance.now();
  // the clock runs across calls: many small jobs in a row (restoring 1,000 notes) also let the editor run; after a
  // break longer than a slice (the editor ran meanwhile), a new slice begins
  const last = started.get(s);
  const small = () => (s.busy?.() ? s.busyBudgetMs ?? s.budgetMs : s.budgetMs);
  let t0 = last && now() - last.end < last.budget ? last.t0 : now(), budget = small();
  const it = steps[Symbol.iterator]();
  while (!it.next().done) {
    if (now() - t0 < budget) continue;
    s.onSlice?.(now() - t0);
    const typing = s.busy?.() ?? false;
    await (typing && s.idle ? s.idle() : s.pause());
    budget = small();
    t0 = now();
    if (stop?.()) { started.set(s, { t0, end: now(), budget }); return false; }
  }
  started.set(s, { t0, end: now(), budget });
  return true;
}

/** When the current slice began and the last job ended, per kind of slicing. */
const started = new WeakMap<Slicing, { t0: number; end: number; budget: number }>();

