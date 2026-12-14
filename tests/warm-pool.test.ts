// The kept-open Claude Code process (src/ai/cli/warm-pool.ts), with fake processes. User report (0.4.2): AI took
// 7–8 s. The process was only started by the first request, and after it failed every request paid a full cold start.
import { eq } from "./harness";
import { IDLE_MS, MAX_TURNS, WarmPool, WarmProc } from "../src/ai/cli/warm-pool";
import type { WarmLevel } from "../src/ai/cli/process";

interface Fake extends WarmProc { level: WarmLevel; turns: number; dead: boolean; answered: boolean; started: boolean; usedAt: number; finish(t?: string): void; fail(why: string): void; stops: number }
let clock = 0;
function fake(level: WarmLevel, refuses = false): Fake {
  let pending: { ok: (t: string) => void; no: (e: Error) => void } | null = null;
  const idle: (() => void)[] = [];
  const f: Fake = {
    level, turns: 0, dead: false, answered: false, started: false, usedAt: clock, stops: 0,
    get busy() { return pending !== null; },
    start() { f.started = true; f.usedAt = clock; },
    send(text, partial) {
      if (!f.started) f.start();
      f.turns++; f.usedAt = clock;
      if (refuses) { f.dead = true; return Promise.reject(new Error("claude exit 1: unknown option '--safe-mode'")); }
      partial("部分");
      return new Promise((ok, no) => { pending = { ok, no }; });
    },
    finish(t = "答案") { const p = pending!; pending = null; f.answered = true; p.ok(t); idle.splice(0).forEach(w => w()); },
    fail(why) { const p = pending!; pending = null; p.no(new Error(why)); idle.splice(0).forEach(w => w()); },
    whenIdle() { return pending ? new Promise<void>(r => idle.push(r)) : Promise.resolve(); },
    stop() { f.dead = true; f.stops++; },
  };
  return f;
}
const ask = { command: "claude", model: "haiku", prompt: "p", timeoutMs: 1000 };

await (async () => {
  // Started ahead: the first request finds it running
  {
    const made: Fake[] = [];
    const pool = new WarmPool((_c, _m, l) => { const f = fake(l); made.push(f); return f; }, () => clock);
    pool.warmUp("claude", "haiku");
    eq("warm-up: a process is started before any request", [made.length, made[0].started, made[0].turns], [1, true, 0]);
    const r = pool.ask({ ...ask, onPartial: () => {} });
    made[0].finish(); const out = await r;
    eq("warm-up: the first request is answered warm", out, { reply: "答案", warm: true });
  }
  // No warm-up: the first request has to start it (reported as not warm)
  {
    const made: Fake[] = [];
    const pool = new WarmPool((_c, _m, l) => { const f = fake(l); made.push(f); return f; }, () => clock);
    const r = pool.ask(ask); made[0].finish();
    eq("cold: a request that had to start the process says so", (await r)?.warm, false);
  }
  // Streaming: the answer so far is passed on
  {
    const pool = new WarmPool(l => fake(2), () => clock);
    const parts: string[] = [];
    const r = pool.ask({ ...ask, onPartial: t => parts.push(t) });
    (pool as unknown as { proc: Fake }).proc.finish(); await r;
    eq("stream: partial answers are passed on", parts, ["部分"]);
  }
  // After MAX_TURNS a fresh process takes over, already started
  {
    const made: Fake[] = [];
    const pool = new WarmPool((_c, _m, l) => { const f = fake(l); made.push(f); return f; }, () => clock);
    for (let i = 0; i < MAX_TURNS; i++) { const r = pool.ask(ask); made[made.length - 1].finish(); await r; }
    eq("turns: a fresh, started process after a few requests", [made.length, made[0].dead, made[1].started], [2, true, true]);
  }
  // Your own request waits for an automatic one on its way; an automatic one is refused instead
  {
    const made: Fake[] = [];
    const pool = new WarmPool((_c, _m, l) => { const f = fake(l); made.push(f); return f; }, () => clock);
    const first = pool.ask(ask);
    let refused = "";
    await pool.ask(ask).catch(e => { refused = (e as Error).message; });
    const mine = pool.ask({ ...ask, queue: true });
    made[0].finish("自动的"); await first;
    await Promise.resolve(); await Promise.resolve();
    made[0].finish("你的");
    eq("queue: automatic refused while busy, yours waits and gets its own answer", [refused, (await mine)?.reply], ["busy", "你的"]);
  }
  // A Claude Code that refuses the start flags: one step leaner each time, then one-shot calls (no endless retries)
  {
    const levels: number[] = [];
    const pool = new WarmPool((_c, _m, l) => { levels.push(l); return fake(l, true); }, () => clock);
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await pool.ask(ask));
    eq("flags: 2 → 1 → 0 → one-shot", [levels, results.every(r => r === null), pool.levelFor("claude", "haiku")], [[2, 1, 0], true, -1]);
  }
  // A timeout is not retried cold (that would double the wait)
  {
    const pool = new WarmPool(l => fake(2), () => clock);
    const r = pool.ask(ask);
    (pool as unknown as { proc: Fake }).proc.fail("timeout");
    let msg = ""; await r.catch(e => { msg = (e as Error).message; });
    eq("timeout: passed on, not retried", [msg, pool.levelFor("claude", "haiku")], ["timeout", 2]);
  }
  // Idle for long: stopped (started again when you write)
  {
    const made: Fake[] = [];
    const pool = new WarmPool((_c, _m, l) => { const f = fake(l); made.push(f); return f; }, () => clock);
    pool.warmUp("claude", "haiku");
    clock += IDLE_MS + 1; pool.sweep();
    pool.warmUp("claude", "haiku");
    eq("idle: stopped after a long pause, a new one on the next warm-up", [made[0].dead, made.length, made[1].started], [true, 2, true]);
  }
})();
