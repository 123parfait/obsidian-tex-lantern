// 0.5.5 long discussions against the user's own yardsticks (12-26), on whole discussions (tests/talks: a round a line,
// "you | AI"; the questions with the rounds that must be there). Measured is what goes to AI, by the way it really is put
// together, not what a real AI makes of it. Each discussion was
// written before it was tried, and each found something: 12 of 30 at first ("tomato"), 22 of 30 ("noise"), 21 of 30
// ("bread"), 9 of 20 ("survey", asked in quite other words). Hence your own lines go along (discuss/own-lines.ts).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { eq, timed } from "./harness";
import { setup, tick } from "./task-kit";
import { withEarlier } from "../src/context/prompts";
import { chooseRounds } from "../src/discuss/choose";
import { ownLines } from "../src/discuss/own-lines";
import { Talks } from "../src/discuss/talks";
import { recallOf } from "../src/discuss/recall";
import { broughtBy, withTalk } from "../src/services/task-prompt";

const read = (name: string) => readFileSync(join(process.cwd(), "tests/talks", name), "utf8").trim().split("\n");
/** As long as real answers are: too long to go along whole. */
const FILL = "\n" + "这里是写好的正文。".repeat(60);
const NONE = new Set<never>();

function talkOf(name: string): Talks {
  let at = 1000;
  const t = new Talks({ now: () => at++ });
  read(name + ".txt").forEach((l, i) => { const [q, a] = l.split("|"); t.answered(1, "a.md", 100 + i, q, a + FILL); });
  return t;
}
const next = (asking: string) => ({ id: 999, talk: 1, asking });
/** The rounds that go with a question: whole ones, and those of which only your words do. */
function sentFor(t: Talks, q: string) {
  const { along = [], lines = [] } = broughtBy(t, next(q), NONE), rounds = t.get(1)!.rounds, no = (ids: readonly string[]) => ids.map(id => rounds.findIndex(r => r.id === id) + 1);
  return { whole: no(along), words: no(lines) };
}
const NOTE = "\n\nThe note:\n" + "这是笔记里的一段话，讲的是别的内容。".repeat(110) + "\n\nRequest: "; // about 2,000 characters around the place
const base = (t: Talks, p: string) => withEarlier(p, recallOf(t.get(1)!.rounds)).length; // (the rounds 0.5.3 sends)
for (const name of ["tomato", "noise", "bread", "survey"]) {
  const t = talkOf(name), rounds = t.get(1)!.rounds, far = read(name + ".questions.txt").map(l => { const [need, q] = l.split("|"); return { q, need: need.split(" ").map(Number) }; });
  const has = (all: (q: string) => number[]) => far.filter(f => { const l = all(f.q); return f.need.every(n => l.includes(n)); }).length;
  const usual = has(() => recallOf(rounds).map(r => r.n!)), whole = has(q => sentFor(t, q).whole), both = has(q => { const s = sentFor(t, q); return [...s.whole, ...s.words]; });
  console.log(`${name}: ${far.length} questions about something said long ago. Everything they need goes along: 0.5.3 ${usual}, found rounds ${whole}, with your own words ${both}`);
  eq(`${name}: at least 80 % of the far questions have every round they need`, both / far.length >= 0.8, true);
  const grown = [...read("tomato.plain.txt"), ...read("form.txt")].map(q => withTalk(NOTE + q, t, next(q), NONE).length / base(t, NOTE + q) - 1), mean = grown.reduce((a, b) => a + b, 0) / grown.length;
  console.log(`   questions that need nothing said earlier: ${(mean * 100).toFixed(1)} % more characters than 0.5.3`);
  eq(`${name}: at most 15 % more for a question that needs none of it`, mean <= 0.15, true);
  const pinned = far[0].need[0] - 1;
  t.pin(1, pinned);
  eq(`${name}: a pinned round goes along with every question`, [...far.map(f => f.q), ...read("form.txt")].every(q => sentFor(t, q).whole.includes(pinned + 1)), true);
}

// Looked for on this device, and only when you send something: never while you write
await (async () => {
  const rounds = talkOf("tomato").get(1)!.rounds, said = rounds.map(r => r.request), qs = read("tomato.questions.txt").map(l => l.split("|")[1]);
  await timed("a hundred rounds looked through in under 5 ms, 95 of 100 times", () => {
    const times: number[] = [];
    for (let k = 0; k < 7; k++) for (const q of qs) { const t0 = performance.now(), go = chooseRounds(rounds, q).go; ownLines(said, said.map((_, i) => i).filter(i => !go.includes(i)), q); if (k) times.push(performance.now() - t0); }
    times.sort((x, y) => x - y);
    const p95 = times[Math.floor(times.length * 0.95)];
    console.log(`  (P95 ${p95.toFixed(1)} ms)`);
    return [p95 < 5];
  });
  const k = setup(), e = k.editor("笔记。\n;;;q1"), real = k.tasks.talks.recall.bind(k.tasks.talks);
  let looked = 0;
  k.tasks.talks.recall = (...a: Parameters<typeof real>) => { looked++; return real(...a); };
  k.tasks.send(e.view, e.doc.indexOf(";;;"), "q1", true); const talk = k.tasks.board.list()[0].talk;
  k.sent[0].ok("a1"); await tick(); await tick();
  looked = 0;
  for (const c of "保温杯多大容量，再写一句。".repeat(8)) e.view.dispatch({ changes: { from: 0, insert: c }, userEvent: "input.type" });
  await tick(); const typing = looked;
  k.tasks.followUp(e.view, talk, "再说一句"); await tick();
  eq("writing in the note looks nothing up; a question does", [typing, looked > 0], [0, true]);
  k.tasks.stop();
})();

// What you corrected: told with every question, old and new; what only sounds alike is not called old
{
  const told = (name: string) => { const p = withTalk("\nRequest: 继续", talkOf(name), next("继续"), NONE); return { gone: /Values the user changed[^\n]*/.exec(p)?.[0] ?? "", maybe: /Given twice[^\n]*/.exec(p)?.[0] ?? "" }; };
  const [a, b, c] = ["tomato", "noise", "bread"].map(told);
  eq("corrected values, all of them", ["2.0 mS/cm is now 2.4", "is now 5 小时", "13.1 g is now 12.6 g"].map(x => a.gone.includes(x)).concat(["is now 10 mm", "280 元 is now 320 元"].map(x => b.gone.includes(x)), c.gone.includes("4 g is now 5 g")), [true, true, true, true, true, true]);
  eq("…and nothing else", [a, b, c].map(x => x.gone.split(" is now ").length - 1), [3, 2, 1]);
  eq("the weight of B 组's fruit was corrected, not all it bore", (a.gone + a.maybe).includes("4.1 kg"), false);
  eq("another word for it: only to be checked", a.maybe.includes("30 cm, and later 40 cm"), true);
}
