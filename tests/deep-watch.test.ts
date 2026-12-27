// A deep request stops when nothing comes for too long, not after a fixed time (0.5.2: Codex wrote nothing for 3
// minutes and was cut; Claude writes while it thinks). Stopped while writing, what is whole so far is kept.
import { eq } from "./harness";
import { DEEP_IDLE, DEEP_MAX, runTask } from "../src/services/task-runner";
import { talkStatus } from "../src/editor/talk-status";

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

await (async () => {
  // Real timers here (other tests leave their own clock on window)
  const g = globalThis as unknown as { window: unknown }, oldWindow = g.window;
  g.window = { ...(oldWindow as object), setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (id: number) => clearTimeout(id) };
  type How = { timeoutMs: number; effort: string; onPartial?: (t: string) => void; onStop?: (f: () => void) => void };
  const run = (script: (how: How, stop: Promise<void>) => Promise<string>) => {
    const fails: string[] = [];
    const host = { settings: () => ({ aiOffPaths: [], aiReady: true }), saveSoon() {}, mayAsk: () => true, failure: (c: string) => { fails.push(c); }, quiet: { first: 60, idle: 40 },
      ask: (_p: string, how: How) => { let stopped!: () => void; const stop = new Promise<void>(r => { stopped = r; }); how.onStop?.(() => stopped()); return script(how, stop); } } as unknown as Parameters<typeof runTask>[0];
    const task = { id: 1, talk: 1, mode: "deep", note: "a.md", paths: ["a.md"], prompt: "p", asking: "q", round: 0, auto: false, math: false } as unknown as Parameters<typeof runTask>[1];
    let short = false;
    const h = { onCancel() {}, cancelled: () => false, partial() {}, also() {}, short: () => { short = true; } } as unknown as Parameters<typeof runTask>[2];
    return runTask(host, task, h).then(a => ({ a, short, fails }), (e: Error) => ({ a: "✗ " + e.message, short, fails }));
  };
  const cancelled = (stop: Promise<void>) => stop.then(() => { throw new Error("cancelled"); });

  // Nothing written before the first limit: timed out
  let seen: How | undefined;
  eq("deep, silent: timed out, reported", await run((how, stop) => { seen = how; return cancelled(stop); }), { a: "✗ timeout", short: false, fails: ["timeout"] });
  eq("deep: the request itself may run long while text comes", seen?.timeoutMs, DEEP_MAX);
  eq("deep: limits", [DEEP_IDLE, DEEP_MAX], [90_000, 600_000]);
  // Text keeps coming past the first limit: not stopped
  eq("deep, writing steadily for longer than the first limit: the whole answer", (await run(async how => {
    for (let i = 1; i <= 5; i++) { await wait(25); how.onPartial?.("Line " + i + ".\n\n".repeat(1)); }
    return "Line 1.\n\nLine 2.\n\nAll done.";
  })).a, "Line 1.\n\nLine 2.\n\nAll done.");
  // It wrote, then went quiet: the whole part so far is kept, said to be cut short
  const r = await run(async (how, stop) => { how.onPartial?.("First part.\n\nSecond part.\n\nThird par"); return cancelled(stop); });
  eq("deep, quiet after writing: what is whole is kept, cut short, no error", [r.a, r.short, r.fails], ["First part.\n\nSecond part.", true, []]);
  // The box says it is still thinking, not stuck
  const live = (ms: number, partial = "") => ({ live: { state: "running", mode: "deep", partial, startedAt: Date.now() - ms }, rounds: [] }) as unknown as Parameters<typeof talkStatus>[0];
  eq("box: thinking a while with nothing written says so", [talkStatus(live(30_000)), talkStatus(live(75_000)), talkStatus(live(75_000, "x"))], ["正在想 · 30s", "等第一段回答 · 已等 75s", "正在写 · 75s"]);
})();
