// Tiny test helpers shared by every *.test.ts. Importing this registers the built-in features first.
import { suggest } from "../src/core";
import { registerBuiltIns } from "../src/features";

registerBuiltIns();

// Obsidian's window, as far as code under test asks for it (a test that needs more, or none, sets its own)
const g = globalThis as unknown as Record<string, unknown>;
g.window ??= { setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms), clearTimeout: (id: number) => clearTimeout(id), setInterval: (f: () => void, ms?: number) => setInterval(f, ms), clearInterval: (id: number) => clearInterval(id) };

export const result = { failed: 0, passed: 0 };
export const eq = (name: string, got: unknown, want: unknown) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g !== w) { result.failed++; console.log(`✗ ${name}\n   got  ${g}\n   want ${w}`); } else { result.passed++; console.log(`✓ ${name}`); }
};
/**
 * Timing checks run on their own (`npm run test:perf`, code review 12-22): a busy machine made them fail and could
 * block a release. In `npm test` a miss is only reported; with TL_PERF=1 it fails.
 */
const strictTiming = typeof process !== "undefined" && process.env?.TL_PERF === "1";
export const timing = { over: [] as string[] };
/** One timing check: true = fast enough. Fails only in `npm run test:perf`. */
export function fast(name: string, ok: boolean) {
  if (strictTiming || ok) { eq(`⏱ ${name}`, ok, true); return; }
  timing.over.push(name); console.log(`⏱ (slower than its limit, not counted here; npm run test:perf checks it) ${name}`);
}
/**
 * A timing check: measured again once when it misses (a cold start, or a machine busy with something else), failed
 * only when both runs miss (user 12-19: three timing checks were over on the first run and fine on the second).
 */
export async function timed(name: string, measure: () => boolean[] | Promise<boolean[]>) {
  let got = await measure();
  if (got.some(x => !x)) { console.log(`  (${name}: over on the first run, measured again)`); got = await measure(); }
  fast(name, got.every(x => x));
}
/** Insert text of the best suggestion after typing c (the last line of c is the current line). */
export const first = (c: string) => suggest(c, c.split("\n").pop()!, "")[0]?.insert;
/** Ids of all suggestions after typing c. */
export const none = (c: string, after = "") => suggest(c, c.split("\n").pop()!, after).map(s => s.id);

/** Called when every test file has run (scripts/test.mjs): the count, and the exit code. */
export function finish() {
  if (timing.over.length) console.log(`\n⏱ ${timing.over.length} timing checks were slower than their limit (npm run test:perf checks them)`);
  console.log(result.failed ? `\n${result.failed} failed, ${result.passed} passed` : `\nall ${result.passed} passed`);
  // Exit now: a request left unanswered by a test still has its timers (a deep one waits minutes before it gives up)
  process.exit(result.failed ? 1 : 0);
}
