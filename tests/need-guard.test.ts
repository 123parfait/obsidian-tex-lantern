// Code review 12-22 (「笔记范围」): a follow-up goes on with the range of its discussion (这一篇 = what AI says it lacks is
// only offered, never sent unasked); a range not known = offered too; another note found is checked again right
// before anything is sent (AI turned off for its folder meanwhile = nothing leaves).
import { eq } from "./harness";
import { setup } from "./task-kit";
import type { FoundPart } from "../src/context/find-parts";
import { talkBlockHost } from "../src/services/task-hosts";
import { roundCount } from "../src/discuss/round-count";
import { roundsWord } from "../src/editor/talk-status";
import type { BoxHow } from "../src/services/task-box";
import type { Task } from "../src/tasks/types";

const wait = () => new Promise<void>(r => setTimeout(r, 20));
const P = (path: string): FoundPart => (({ key: path + "#", path, name: "private", heading: "", text: "SECRET-" + path, snippet: "", terms: [] }));
const mk = () => { const k = setup(), e = k.editor("Intro\n\nend", 7); k.tasks.needs.finder = async () => [P("Diary/private.md")]; return { k, e }; };
const leaked = (k: ReturnType<typeof setup>) => k.sent.some(s => s.prompt.includes("SECRET-"));
const note = { ref: "note" } as BoxHow;

await (async () => {
  for (const [take, tab] of [[false, false], [true, false], [true, true]] as const) {
    const { k, e } = mk();
    const t = k.tasks.sendAt(e.view, 7, "question one", false, undefined, undefined, note) as Task;
    await wait();
    k.sent[0].ok("Answer one."); await wait();
    if (take) { e.moveTo(7); e.tab(); await wait(); }
    if (tab) k.tasks.follow.hows.set(t.talk, { ref: "note" } as never);
    k.tasks.follow.followUp(e.view, t.talk, "question two"); await wait();
    k.sent[k.sent.length - 1].ok("<need>private things</need>"); await wait();
    eq(`这一篇, follow-up${take ? " after the answer went in" : ""}${tab ? " (range chosen in the tab)" : ""}: the other note is offered, not sent`, [leaked(k), !!k.tasks.needs.offer(t.talk)], [false, true]);
  }
  {
    // user 12-26 「先问我再读」: 自动 asks before another note goes, a folder or the vault chosen by you does not
    const out: [boolean, boolean][] = [];
    for (const ref of ["auto", "vault"] as const) {
      const { k, e } = mk(), t = k.tasks.sendAt(e.view, 7, "q", true, undefined, undefined, { ref }) as Task;
      await wait(); k.sent[0].ok("Answer."); await wait();
      k.tasks.follow.followUp(e.view, t.talk, "more"); await wait(); k.sent[1].ok("<need>x</need>"); await wait();
      out.push([leaked(k), !!k.tasks.needs.offer(t.talk)]);
    }
    eq("follow-up that lacks something: 自动 offers the other note, 整个笔记库 reads it", out, [[false, true], [true, false]]);
  }
  {
    // user 12-26: once 「这个笔记库以后都不用问」 was said, and for a note the question names, 自动 reads it with no click; 这一篇 still only offers
    const out: unknown[] = [];
    for (const [ref, free, named] of [["auto", true, false], ["auto", false, true], ["note", true, true]] as const) {
      const { k, e } = mk();
      k.tasks.needs.finder = async () => [{ ...P("Diary/private.md"), ...(named ? { named: true as const } : {}) }];
      k.tasks.needs.ask = { on: () => !free, set() { /* not here */ } };
      const t = k.tasks.sendAt(e.view, 7, "q", true, undefined, undefined, { ref }) as Task;
      await wait(); k.sent[0].ok("<need>x</need>"); await wait();
      out.push([leaked(k), !!k.tasks.needs.offer(t.talk)]);
    }
    eq("自动, no asking any more / a note you named: read at once; 这一篇: still offered", out, [[true, false], [true, false], [false, true]]);
  }
  {
    // said under the discussion: this one goes, and it is not asked again
    const { k, e } = mk(), ask = { is: true };
    k.tasks.needs.ask = { on: () => ask.is, set: v => { ask.is = v; } };
    const t = k.tasks.sendAt(e.view, 7, "q", true, undefined, undefined, { ref: "auto" }) as Task, box = talkBlockHost(k.tasks);
    await wait(); k.sent[0].ok("<need>x</need>"); await wait();
    const before = [leaked(k), box.needOffer?.(t.talk)?.never];
    box.needAct?.(t.talk, "never"); await wait();
    eq("「以后都不用问」 under the discussion: sent, and kept", [before, leaked(k), ask.is], [[false, true], true, false]);
    // where AI is off, nothing goes, whatever was said
    const two = mk();
    two.k.s.aiOffPaths = ["Diary/"];
    two.k.tasks.needs.ask = { on: () => false, set() { /* not here */ } };
    two.k.tasks.sendAt(two.e.view, 7, "q", true, undefined, undefined, { ref: "auto" }); await wait(); two.k.sent[0].ok("<need>x</need>"); await wait();
    eq("no asking, but AI is off in that folder: never sent, never offered", [leaked(two.k), two.k.sent.length], [false, 1]);
  }
  {
    // chosen on the follow-up's own 「笔记范围」
    const { k, e } = mk(), t = k.tasks.sendAt(e.view, 7, "q", true, undefined, undefined, note) as Task, box = talkBlockHost(k.tasks);
    await wait(); k.sent[0].ok("Answer."); await wait();
    const r = box.range?.(t.talk), was = r?.current();
    r?.pick("vault");
    k.tasks.follow.followUp(e.view, t.talk, "more"); await wait(); k.sent[1].ok("<need>x</need>"); await wait();
    eq("follow-up: 「笔记范围」 says the range of the discussion, and a new choice counts", [was, box.range?.(t.talk)?.current(), leaked(k)], ["note", "vault", true]);
  }
  {
    // 12-26: the offer came only for the first question that lacked something, later ones got none
    const { k, e } = mk(), offered = () => !!k.tasks.needs.offer(t.talk), last = () => k.sent[k.sent.length - 1];
    const t = k.tasks.sendAt(e.view, 7, "q", true, undefined, undefined, note) as Task;
    await wait(); last().ok("<need>x</need>"); await wait();
    const first = offered();
    k.tasks.needs.act(t.talk, false); await wait(); last().ok("<need>x</need>"); await wait();
    const same = offered();
    k.tasks.follow.followUp(e.view, t.talk, "another question"); await wait(); last().ok("<need>x</need>"); await wait();
    eq("offered once for a question, and again for the next one", [first, same, offered(), leaked(k)], [true, false, true, false]);
  }
  {
    const { k, e } = mk();
    const t = k.tasks.sendAt(e.view, 7, "q", false, undefined, undefined, note) as Task;
    await wait(); k.sent[0].ok("<need>x</need>"); await wait();
    k.s.aiOffPaths = ["Diary/"];
    k.tasks.needs.act(t.talk, true); await wait();
    eq("AI turned off for that folder after it was offered, then 给: nothing of it is sent", leaked(k), false);
  }
  {
    const { k, e } = mk();
    for (let i = 0; i < 6; i++) { const x = k.editor("x\n\ny", 3, `b${i}.md`); k.tasks.sendAt(x.view, 3, "busy", false); }
    await wait();
    k.tasks.sendAt(e.view, 7, "with found", false, undefined, undefined, { ref: "vault", found: [P("Diary/private.md")] });
    await wait();
    k.s.aiOffPaths = ["Diary/"];
    for (let i = 0; i < 4; i++) { for (const x of k.sent.slice()) x.ok("done"); await wait(); }
    eq("a request waiting in the queue with another note: AI turned off for that folder meanwhile → it is not sent", leaked(k), false);
  }
})();

// real AI, 12-26: 8 short questions, one of them asked again after 「还缺」. AI no longer knew the name told in the 2nd
await (async () => {
  const k = setup(), e = k.editor("粉 15 g，水 240 g。\n\nend", 16), last = () => k.sent[k.sent.length - 1];
  k.tasks.needs.finder = async () => [P("别的.md")];
  const t = k.tasks.sendAt(e.view, 16, "粉和水各用了多少？", true, undefined, undefined, { ref: "vault" }) as Task;
  await wait(); last().ok("粉 15 g，水 240 g。"); await wait();
  const ask = async (q: string, a: string) => { k.tasks.follow.followUp(e.view, t.talk, q); await wait(); last().ok(a); await wait(); };
  await ask("记一下，这次的豆子叫山雨", "记下了：山雨。");
  for (const q of ["为什么要先闷蒸？", "粉磨细一点会怎样？", "滤杯是做什么用的？", "水质会影响味道吗？", "滤纸要不要先冲湿？"]) await ask(q, "是这样的。".repeat(20));
  await ask("我这次的豆子叫什么？", "<need>豆子</need>");
  const p = last().prompt;
  eq("8 short questions: the name told in the 2nd goes along, nothing is left out", [p.includes("记一下，这次的豆子叫山雨"), p.includes("left out here")], [true, false]);
  eq("…the round that only said 还缺 is not sent as one, and is not counted", [p.includes("You asked back"), k.tasks.talks.get(t.talk)?.rounds.length], [false, 8]);
  last().ok("山雨。"); await wait();
  const rounds = k.tasks.desk.view(t.talk).rounds;
  eq("…9 rounds kept, 8 said", [rounds.length, roundCount(rounds), /^8 /.test(roundsWord({ rounds }))], [9, 8, true]);
})();

// code review 12-22: when looking in the notes takes too long, nothing found for the question before goes along
import { foundRows } from "../src/editor/ask-found";
await (async () => {
  const g = globalThis as { window?: unknown }, oldWindow = g.window;
  g.window = { ...(oldWindow as object), setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (id: number) => clearTimeout(id) };
  const el: unknown = new Proxy(function () { /* any element */ }, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : el), apply: () => el, set: () => true });
  const part = (q: string) => [{ key: q, path: q, name: q, heading: "", text: q, snippet: q, terms: [] }] as unknown as FoundPart[];
  const f = foundRows(el as HTMLElement, { find: async t => { if (t.includes("new")) await new Promise(r => setTimeout(r, 200)); return part("passage for: " + t); }, where: () => "", asks: () => false, names: () => false, changed() { /* redrawn */ } });
  await f.ensure("old question", "vault", 50);
  const ok = await f.ensure("new question", "vault", 50);
  eq("search slower than the limit: told so, and nothing goes (not the old question's passages)", [ok, f.list("vault").length], [false, 0]);
  await new Promise(r => setTimeout(r, 250));
  eq("…a late result does not come back afterwards", f.list("vault").length, 0);
  g.window = oldWindow;
})();
