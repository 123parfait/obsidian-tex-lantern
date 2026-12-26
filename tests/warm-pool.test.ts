// The kept-open Claude Code process (src/ai/cli/warm-pool.ts), with fake processes. User report (0.4.2): AI took
// 7–8 s. The process was only started by the first request, and after it failed every request paid a full cold start.
import { eq } from "./harness";
import { EXTRA_IDLE_MS, IDLE_MS, MAX_TURNS, WarmPool, WarmProc } from "../src/ai/cli/warm-pool";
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
    stop() { f.dead = true; f.stops++; const p = pending; pending = null; p?.no(new Error("stopped")); idle.splice(0).forEach(w => w()); }, // like the real ones: a request on its way ends at once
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
  // Refused before it ran (an argument cmd.exe would act on): starting ahead throws nothing, and nothing is left open
  {
    const pool = new WarmPool((_c, _m, l) => { const f = fake(l); f.start = () => { throw new Error("unsafe-argument"); }; return f; }, () => clock);
    pool.warmUp("claude", "haiku");
    eq("warm-up refused: no error, no process kept", pool.sweep(), false);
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
    (pool as unknown as { lanes: { proc: Fake }[] }).lanes[0].proc.finish(); await r;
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
    (pool as unknown as { lanes: { proc: Fake }[] }).lanes[0].proc.fail("timeout");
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

// 0.5.0: AI tasks may run two at a time, a request can be stopped, deep requests think harder
await (async () => {
  type Made = Fake & { variant: string; efforts: (string | undefined)[]; cancels: number };
  const build = (canCancel = false) => {
    const made: Made[] = [];
    const pool = new WarmPool((_c, _m, l, variant) => {
      const f = fake(l) as Made;
      f.variant = variant; f.efforts = []; f.cancels = 0;
      const send = f.send.bind(f);
      f.send = (t, p, ms, u, effort) => { f.efforts.push(effort); return send(t, p, ms, u); };
      if (canCancel) f.cancel = () => { f.cancels++; f.fail("cancelled"); };
      made.push(f);
      return f;
    }, () => clock);
    return { pool, made };
  };
  const task = { ...ask, parallel: true, queue: true };
  // Two tasks at once: a second process; a third waits for a free one
  {
    const { pool, made } = build();
    const a = pool.ask(task), b = pool.ask(task);
    eq("lanes: two tasks run in two processes", [made.length, made[0].busy, made[1].busy], [2, true, true]);
    const c = pool.ask(task);
    await Promise.resolve();
    eq("lanes: never a third process", made.length, 2);
    made[1].finish("b"); await b;
    await Promise.resolve(); await Promise.resolve();
    eq("lanes: the third takes the freed process", [made.length, made[1].busy], [2, true]);
    made[0].finish("a"); made[1].finish("c");
    eq("lanes: each gets its own answer", [(await a)?.reply, (await c)?.reply], ["a", "c"]);
    // the second process goes soon after it falls idle; the first one stays for the next request
    clock += EXTRA_IDLE_MS + 1;
    eq("lanes: the second process is closed after a short idle time", [pool.sweep(), made[0].dead, made[1].dead], [true, false, true]);
    clock += IDLE_MS;
    eq("lanes: the first after the long one", [pool.sweep(), made[0].dead], [false, true]);
  }
  // A request that is not a task still waits in line: no second process for it
  {
    const { pool, made } = build();
    const a = pool.ask(task);
    let refused = "";
    await pool.ask(ask).catch(e => { refused = (e as Error).message; });
    pool.warmUp("claude", "haiku");
    eq("lanes: other requests open no second process", [refused, made.length], ["busy", 1]);
    made[0].finish(); await a;
  }
  // Cancel: the process is stopped (it cannot end one request), it is not a failure, and the next start is as lean
  {
    const { pool, made } = build();
    let stop = () => {};
    const a = pool.ask({ ...task, onStop: s => { stop = s; } });
    stop();
    let msg = ""; await a.catch(e => { msg = (e as Error).message; });
    eq("cancel: ends as cancelled, the process is stopped", [msg, made[0].dead, pool.levelFor("claude", "haiku")], ["cancelled", true, 2]);
    const b = pool.ask(task);
    eq("cancel: the next request gets a new process", [made.length, made[1].level], [2, 2]);
    made[1].finish(); await b;
    stop();
    eq("cancel: stopping after the end does nothing", made[1].dead, false);
  }
  // A program that can end one request keeps its process
  {
    const { pool, made } = build(true);
    let stop = () => {};
    const a = pool.ask({ ...task, onStop: s => { stop = s; } });
    stop();
    let msg = ""; await a.catch(e => { msg = (e as Error).message; });
    eq("cancel: only the request ends, the process stays", [msg, made[0].cancels, made[0].dead, made[0].stops], ["cancelled", 1, false, 0]);
  }
  // Cancelled while still waiting in line: nothing is sent
  {
    const { pool, made } = build();
    const a = pool.ask(task), b = pool.ask(task);
    let stop = () => {};
    const c = pool.ask({ ...task, onStop: s => { stop = s; } });
    stop();
    made[0].finish("a"); await a;
    let msg = ""; await c.catch(e => { msg = (e as Error).message; });
    eq("cancel: a waiting request is never sent", [msg, made[0].turns, made[1].turns], ["cancelled", 1, 1]);
    made[1].finish(); await b;
  }
  // Deep requests: a process of their own kind where thinking harder is a start flag; the quick one stays warm
  {
    const { pool, made } = build();
    pool.warmUp("claude", "haiku");
    const d = pool.ask({ ...task, variant: "high" });
    eq("deep: its own process next to the quick one", made.map(m => [m.variant, m.dead]), [["", false], ["high", false]]);
    made[1].finish(); await d;
    const q = pool.ask(task);
    eq("deep: a quick request still finds its warm process", [made.length, made[0].busy], [2, true]);
    made[0].finish(); await q;
    clock += EXTRA_IDLE_MS + 1; pool.sweep();
    eq("deep: its process is closed soon after", [made[0].dead, made[1].dead], [false, true]);
  }
  // Programs that take the effort with each request get it passed on
  {
    const { pool, made } = build();
    const d = pool.ask({ ...task, effort: "high" });
    made[0].finish(); await d;
    eq("deep: effort passed with the request", made[0].efforts, ["high"]);
  }
})();
