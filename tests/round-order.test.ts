// Copies of one discussion from two devices put together (user, 12-26): no round lost, none twice, what came after what
// stays so also when one computer's clock is wrong, both devices come to the same order, and syncing the same record
// again and again changes nothing.
import { eq } from "./harness";
import { History, type KeptTalk } from "../src/discuss/history";
import { fileOf, fileText } from "../src/discuss/history-format";
import type { KeptRound } from "../src/discuss/round-format";
import { newRoundId, timeOf } from "../src/discuss/round-id";
import { joinRounds, rePlaced } from "../src/discuss/round-order";
import { Talks } from "../src/discuss/talks";

const NOW = 1_800_000_000_000, HOUR = 3_600_000, F = fileOf("n.md");
const said = (answer: string, id?: string): KeptRound => ({ ...(id ? { id } : {}), request: "q " + answer, answer, taken: false });
const talk = (rounds: KeptRound[], usedAt = NOW, more: Partial<KeptTalk> = {}): KeptTalk => ({ key: "k", mode: "deep", note: "n.md", paths: ["n.md"], source: ";;;q", rounds, seen: "", startedAt: NOW - 9, usedAt, ...more });

/** A computer with a clock of its own: it opens the discussion, asks, and saves into the synced file (as TaskHistory does). */
class Device {
  h: History; talks = new Talks({ now: () => this.now }); now = 0; n = 0; open = false;
  constructor(private off: number, file: string) { this.h = new History({ now: () => this.now, days: () => 36500, mayKeep: () => true }); this.at(0); this.h.load(new Map([[F, file]])); }
  at(t: number) { this.now = NOW + t + this.off; }
  reopen() { const k = this.h.get("k"); if (k) this.talks.revive(1, "n.md", 1, { rounds: k.rounds, seen: "", deep: true, pick: k.pick }); this.open = true; }
  ask(answer: string) {
    if (!this.open) this.reopen();
    this.talks.answered(1, "n.md", 2 + this.n++, "q " + answer, answer);
    const was = this.h.get("k") as KeptTalk, t = this.talks.get(1);
    this.h.put({ ...was, pick: undefined, rounds: (t?.rounds ?? []).map(({ task: _t, ...r }) => r), usedAt: was.usedAt > this.now ? was.usedAt + 1 : this.now });
  }
  save(file: string): string { this.h.absorb(F, file); return this.h.textOf(F); }
  get answers() { return this.h.get("k")?.rounds.map(r => r.answer) ?? []; }
  /** The answer 「放进笔记」 takes when the discussion is opened anew. */
  get newest() { this.reopen(); return this.talks.get(1)?.rounds[this.talks.picked(1)]?.answer; }
}
const first = () => fileText([talk([said("start", newRoundId(NOW - 1000))])]);

for (const [name, off] of [["clocks agree", 0], ["the other clock is 3 hours ahead", 3 * HOUR], ["the other clock is 3 hours behind", -3 * HOUR], ["the other clock is a year ahead", 365 * 24 * HOUR]] as const) {
  // One after the other: the second has read what the first said
  let file = first();
  const a = new Device(0, file), b = new Device(off, file);
  a.at(1000); a.ask("trial"); file = a.save(file);
  b.at(2000); b.h.absorb(F, file); b.ask("better"); file = b.save(file);
  a.at(3000); a.h.absorb(F, file); a.open = false; a.ask("final"); file = a.save(file);
  b.at(4000); file = b.save(file);
  const want = ["start", "trial", "better", "final"];
  eq(`${name}: asked in turn, both have them in the order they were asked`, [a.answers, b.answers], [want, want]);
  eq(`${name}: the newest answer is the last one asked`, [a.newest, b.newest], ["final", "final"]);

  // At the same time, neither knowing of the other; then synced ten times
  a.at(5000); a.reopen(); b.at(5000); b.reopen();
  a.ask("A1"); a.at(6000); a.ask("A2"); b.at(6500); b.ask("B1");
  file = b.save(a.save(file));
  a.save(file);
  const met = a.answers;
  eq(`${name}: at the same time on both: all there, each device's own stay together and in order`, [[...met].sort(), met.slice(0, 4), met.indexOf("A2") - met.indexOf("A1")], [[...want, "A1", "A2", "B1"].sort(), want, 1]);
  for (let i = 0; i < 10; i++) { file = a.save(file); file = b.save(file); }
  eq(`${name}: synced ten times: the same rounds in the same order on both`, [a.answers, b.answers], [met, met]);
  a.at(8000); a.open = false; a.ask("after"); file = b.save(a.save(file));
  eq(`${name}: what is asked after that comes last on both`, [a.answers, b.answers, b.newest], [[...met, "after"], [...met, "after"], "after"]);
}
{
  // Any way of working, any clocks: nothing lost, nothing twice, what was seen before a question stays before it
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  let bad = 0, moved = 0, apart = 0;
  for (let run = 0; run < 200; run++) {
    let file = first();
    const ds = [new Device(0, file), new Device((rnd(48) - 24) * HOUR, file), new Device(rnd(100) * 1000, file)], before = new Map<string, string[]>();
    for (let i = 0; i < 14; i++) {
      const d = ds[rnd(3)];
      d.at(i * 1000);
      if (rnd(3)) { if (rnd(2)) d.open = false; if (!d.open) d.reopen(); before.set(`${run}-${i}`, (d.talks.get(1)?.rounds ?? []).map(r => r.answer)); d.ask(`${run}-${i}`); }
      if (rnd(2)) file = d.save(file);
    }
    for (let k = 0; k < 3; k++) for (const d of ds) file = d.save(file);
    const got = ds[0].answers;
    if (got.length !== before.size + 1 || new Set(got).size !== got.length) bad++;
    for (const [x, seen] of before) if (seen.some(y => got.indexOf(y) >= got.indexOf(x))) moved++;
    if (ds.some(d => d.answers.join() !== got.join())) apart++;
    for (let k = 0; k < 10; k++) for (const d of ds) file = d.save(file);
    if (ds.some(d => d.answers.join() !== got.join())) apart++;
  }
  eq("200 ways of working on three devices: rounds lost or twice / out of order / devices that differ", [bad, moved, apart], [0, 0, 0]);
}
{
  const r = (x: string, t: number) => said(x, `r-${t.toString(36)}-${x}`);
  const newer = talk([r("1", 1), r("final", 9)], NOW + 9, { pick: 0, picks: [[1, [0]]] }), older = talk([r("1", 1), r("trial", 5)], NOW + 5);
  const got = rePlaced(newer, joinRounds(newer, older));
  eq("an older trial on the other device never becomes the newest; what was picked goes along", [got.rounds.map(x => x.answer), got.pick, got.picks], [["1", "trial", "final"], 0, [[2, [0]]]]);
  eq("the same from the other side", joinRounds(older, newer).map(x => x.answer), ["1", "trial", "final"]);
  const o = talk([said("1", "o-a"), said("x", "o-x")], NOW + 9), p = talk([said("1", "o-a"), said("y", "o-y")], NOW + 5);
  eq("rounds of before there were times: the copy used last has the last word", [joinRounds(o, p), joinRounds(p, o)].map(l => l.map(x => x.answer)), [["1", "y", "x"], ["1", "y", "x"]]);
  const t = new Talks({ now: () => NOW });
  t.revive(1, "n.md", 1, { rounds: [r("ahead", NOW + HOUR)], seen: "", deep: true }); t.answered(1, "n.md", 2, "q", "a");
  eq("a round asked after one from a clock that is ahead is still later", timeOf(t.get(1)?.rounds[1] ?? {}) > NOW + HOUR, true);
}
{
  // The note was once where AI is off: what only the older copy knows about that is not forgotten
  const h = new History({ now: () => NOW, days: () => 36500, mayKeep: () => true });
  h.load(new Map([[F, fileText([talk([said("1", "r-1-a")], NOW + 9)])]]));
  h.absorb(F, fileText([talk([said("1", "r-1-a")], NOW, { paths: ["Private/n.md", "n.md"] })]));
  eq("paths of both copies are kept", h.get("k")?.paths, ["n.md", "Private/n.md"]);
}
{
  // Three devices each add a round to the same first one; their copies meet in any order (GPT's review of 12-26)
  const r = (x: string, t: number) => said(x, `r-${(NOW + t).toString(36)}-${x}`), ways = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const [name, times, used] of [["one after the other", [1, 2, 3], [1, 2, 3]], ["at the same moment", [5, 5, 5], [5, 5, 5]], ["used later for another reason", [1, 2, 3], [9, 1, 5]]] as const) for (const old of [false, true]) {
    const copy = (i: number) => fileText([talk([old ? said("1") : r("1", 0), r("ABC"[i], times[i])], NOW + used[i])]);
    const hs = ways.map(w => { const h = new History({ now: () => NOW + 99, days: () => 36500, mayKeep: () => true }); for (const i of w) h.absorb(F, copy(i)); return h; });
    const all = () => [...new Set(hs.map(h => h.get("k")?.rounds.map(x => x.answer).join("")))], met = all();
    for (let n = 0; n < 10; n++) for (const a of hs) for (const b of hs) a.absorb(F, b.textOf(F));
    eq(`three devices, ${name}${old ? ", the first round from before there were ids" : ""}: one order whichever copies met first, also after ten more syncs`, [met, all()], [["1ABC"], ["1ABC"]]);
  }
  const h = new History({ now: () => NOW + 99, days: () => 36500, mayKeep: () => true });
  h.absorb(F, fileText([talk([said("1"), r("A", 1)], NOW + 1)])); h.absorb(F, fileText([talk([said("1"), said("X")], NOW + 9)]));
  eq("a computer still on 0.5.2 asked last: its answer is the last one", h.get("k")?.rounds.map(x => x.answer), ["1", "A", "X"]);
}
