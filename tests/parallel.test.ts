// 0.5.1: how many AI requests work at the same time is a setting. A web service takes more (default 3, up to 5) than
// programs on this computer (default 2, up to 3: each is a process); deep requests leave one place free for a quick
// one, except when there is only one place. Checked on the queue, the process pool and through the task service.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { TaskBoard } from "../src/tasks/board";
import { limitsFor } from "../src/tasks/types";
import { PARALLEL_API_MAX, PARALLEL_CLI_MAX, defaults, migrateSettings, parallelFor } from "../src/settings/settings";
import { LANES, MAX_LANES, WarmPool, WarmProc } from "../src/ai/cli/warm-pool";

eq("limits: one place stays free for a quick request; a single place takes either kind", [1, 2, 3, 5, 0, NaN].map(n => limitsFor(n)), [{ total: 1, deep: 1 }, { total: 2, deep: 1 }, { total: 3, deep: 2 }, { total: 5, deep: 4 }, { total: 1, deep: 1 }, { total: 1, deep: 1 }]);
{
  const s = defaults();
  eq("setting: a web service 3 at once, a program on this computer 2", [parallelFor({ ...s, aiBackend: "openai" }), parallelFor({ ...s, aiBackend: "claude" }), parallelFor({ ...s, aiBackend: "codex" })], [3, 2, 2]);
  eq("setting: kept inside its range", [parallelFor({ ...s, aiBackend: "openai", aiParallelApi: 9 }), parallelFor({ ...s, aiBackend: "claude", aiParallelCli: 5 }), parallelFor({ ...s, aiBackend: "openai", aiParallelApi: 0 }), PARALLEL_API_MAX, PARALLEL_CLI_MAX], [5, 3, 1, 5, 3]);
  const old = migrateSettings({ version: 5, aiParallelApi: "many", aiParallelCli: 7 });
  eq("setting: settings from 0.5.0 (or odd values) get the defaults or the nearest allowed", [migrateSettings({ version: 5 }).aiParallelApi, migrateSettings({ version: 5 }).aiParallelCli, old.aiParallelApi, old.aiParallelCli], [3, 2, 3, 3]);
}

await (async () => {
  const spec = (mode: "quick" | "deep", n: number) => ({ mode, note: "a.md", source: ";;" + n, request: "r" + n, prompt: "p" + n, math: false, auto: false });
  const make = (total: () => number) => {
    const done = new Map<number, (t: string) => void>();
    const board = new TaskBoard({ limits: () => limitsFor(total()), settle() {}, run: t => new Promise<string>(ok => { done.set(t.id, ok); }) });
    return { board, done, states: () => board.list().map(t => t.state[0]).join("") };
  };
  {
    const { board, done, states } = make(() => 3);
    for (let i = 1; i <= 4; i++) board.add(spec("quick", i));
    eq("queue: three at once, the fourth waits", states(), "rrrq");
    done.get(1)?.("x"); await tick();
    eq("queue: a place is free → the next one starts", states(), "rrrr");
  }
  {
    const { board, done, states } = make(() => 3);
    for (let i = 1; i <= 3; i++) board.add(spec("deep", i));
    eq("queue: of three places, deep requests take two", states(), "rrq");
    board.add(spec("quick", 4));
    eq("queue: the free place goes to a quick one", states(), "rrqr");
    done.get(1)?.("x"); await tick();
    eq("queue: a deep one done → the waiting deep one starts", states(), "rrrr");
  }
  {
    let total = 1;
    const { board, states } = make(() => total);
    board.add(spec("deep", 1)); board.add(spec("quick", 2)); board.add(spec("quick", 3));
    eq("queue: one place → a deep request may have it; the others wait", states(), "rqq");
    total = 3; board.recheck();
    eq("queue: the setting raised → the waiting ones start at once", states(), "rrr");
  }
  {
    const { board, states } = make(() => 5);
    for (let i = 1; i <= 6; i++) board.add(spec(i % 2 ? "deep" : "quick", i));
    eq("queue: five at once at most", [states(), board.load().running], ["rrrrrq", 5]);
  }

  // Programs on this computer: one process per request at work, as many as the setting allows (never more than three)
  {
    const fake = (): WarmProc & { finish(): void } => {
      let pending: ((t: string) => void) | null = null;
      const idle: (() => void)[] = [];
      const f = { level: 2 as const, turns: 0, dead: false, answered: false, started: false, usedAt: 0,
        get busy() { return pending !== null; }, start() { f.started = true; },
        send() { f.started = true; f.turns++; return new Promise<string>(ok => { pending = ok; }); },
        finish() { const p = pending; pending = null; f.answered = true; p?.("好"); idle.splice(0).forEach(w => w()); },
        whenIdle() { return pending ? new Promise<void>(r => idle.push(r)) : Promise.resolve(); }, stop() { f.dead = true; } };
      return f;
    };
    const open = async (lanes: number | undefined, asks: number) => {
      const made: ReturnType<typeof fake>[] = [];
      const pool = new WarmPool(() => { const f = fake(); made.push(f); return f; });
      const all = Array.from({ length: asks }, () => pool.ask({ command: "claude", model: "m", prompt: "p", timeoutMs: 5000, parallel: true, queue: true, ...(lanes === undefined ? {} : { lanes }) }));
      await tick();
      const busy = made.filter(f => f.busy).length;
      for (let i = 0; i < 8; i++) { made.forEach(f => { if (f.busy) f.finish(); }); await tick(); }
      await Promise.all(all);
      return busy;
    };
    eq("programs: two at once when nothing is said, three when the setting says so, never more", [await open(undefined, 4), await open(3, 4), await open(5, 5), await open(1, 3), LANES, MAX_LANES], [2, 3, 3, 1, 2, 3]);
  }

  // Through the task service: the setting of the AI in use decides
  {
    const { tasks, sent, editor, s } = setup();
    s.aiBackend = "openai";
    const e = editor(";;一\n\n;;二\n\n;;三\n\n;;四");
    for (const r of ["一", "二", "三", "四"]) { const at = e.doc.indexOf(";;" + r); e.moveTo(at + 3); tasks.send(e.view, at, r); }
    eq("tasks: a web service → three at once by default, each told how many may run", [sent.length, tasks.board.load().queued, sent[0].how.lanes], [3, 1, 3]);
    s.aiParallelApi = 5; tasks.board.recheck();
    eq("tasks: raised in the settings → the fourth goes too", sent.length, 4);
  }
  {
    const { tasks, sent, editor, s } = setup();
    s.aiParallelCli = 1;
    const e = editor(";;;一\n\n;;二");
    e.moveTo(4); tasks.send(e.view, 0, "一", true);
    e.moveTo(e.doc.length); tasks.send(e.view, e.doc.indexOf(";;二"), "二");
    eq("tasks: one at a time → the second waits for the first", [sent.length, tasks.board.load().queued, sent[0].how.lanes], [1, 1, 1]);
    sent[0].ok("答"); await tick();
    eq("tasks: then it goes", sent.length, 2);
  }
})();
