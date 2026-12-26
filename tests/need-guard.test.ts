// Code review 12-22 (「会读」): a follow-up goes on with the range of its discussion (这一篇 = what AI says it lacks is
// only offered, never sent unasked); a range not known = offered too; another note found is checked again right
// before anything is sent (AI turned off for its folder meanwhile = nothing leaves).
import { eq } from "./harness";
import { setup } from "./task-kit";
import type { FoundPart } from "../src/context/find-parts";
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

// code review 12-22: when looking in the notes takes too long, nothing found for the question before goes along
import { foundRows } from "../src/editor/ask-found";
await (async () => {
  const g = globalThis as { window?: unknown }, oldWindow = g.window;
  g.window = { ...(oldWindow as object), setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (id: number) => clearTimeout(id) };
  const el: unknown = new Proxy(function () { /* any element */ }, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : el), apply: () => el, set: () => true });
  const part = (q: string) => [{ key: q, path: q, name: q, heading: "", text: q, snippet: q, terms: [] }] as unknown as FoundPart[];
  const f = foundRows(el as HTMLElement, { find: async t => { if (t.includes("new")) await new Promise(r => setTimeout(r, 200)); return part("passage for: " + t); }, where: () => "", changed() { /* redrawn */ } });
  await f.ensure("old question", "auto", 50);
  const ok = await f.ensure("new question", "auto", 50);
  eq("search slower than the limit: told so, and nothing goes (not the old question's passages)", [ok, f.list().length], [false, 0]);
  await new Promise(r => setTimeout(r, 250));
  eq("…a late result does not come back afterwards", f.list().length, 0);
  g.window = oldWindow;
})();
