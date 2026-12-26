// Every round has its own id (user, 12-26): "go on" asked on two devices, or twice in one discussion, stays two rounds.
import { eq } from "./harness";
import { History, type KeptTalk } from "../src/discuss/history";
import { fileOf, fileText, readFile } from "../src/discuss/history-format";
import type { KeptRound } from "../src/discuss/round-format";
import { withIds } from "../src/discuss/round-id";
import { Talks } from "../src/discuss/talks";

const NOW = 1_800_000_000_000, F = fileOf("n.md");
const said = (request: string, answer: string, id?: string): KeptRound => ({ ...(id ? { id } : {}), request, answer, taken: false });
const talk = (rounds: KeptRound[], usedAt = NOW): KeptTalk => ({ key: "k", mode: "deep", note: "n.md", paths: ["n.md"], source: ";;;q", rounds, seen: "", startedAt: NOW - 9, usedAt });
/** A device that has read this file. */
const device = (text: string) => { const h = new History({ now: () => NOW, days: () => 30, mayKeep: () => true }); h.load(new Map([[F, text]])); return h; };
const answers = (h: History) => h.get("k")?.rounds.map(r => r.answer);
/** The next round on a device, as the open discussion adds it (Talks). */
const goOn = (h: History, request: string, answer: string, at: number) => {
  const talks = new Talks({ now: () => at }), k = h.get("k") as KeptTalk;
  talks.revive(1, "n.md", 1, { rounds: k.rounds, seen: "", deep: true });
  talks.answered(1, "n.md", 2, request, answer);
  h.put({ ...k, rounds: (talks.get(1)?.rounds ?? []).map(({ task: _task, ...r }) => r), usedAt: at });
};
const written = (h: History) => fileText([h.get("k") as KeptTalk]);

{
  // A record of before there were ids, on two devices; each asks "go on"
  const old = JSON.stringify({ version: 2, talks: [talk([said("why", "because"), said("go on", "first")])] });
  const a = device(old), b = device(old);
  eq("old record: both devices give its rounds the same ids", a.get("k")?.rounds.map(r => r.id), b.get("k")?.rounds.map(r => r.id));
  goOn(a, "go on", "from the laptop", NOW + 1); goOn(b, "go on", "from school", NOW + 2);
  a.absorb(F, written(b));
  eq("the same question on two devices: both answers stay, nothing twice", answers(a), ["because", "first", "from the laptop", "from school"]);
  b.absorb(F, written(a));
  eq("…and on the other device too, in the same order", answers(b), answers(a));
  a.absorb(F, written(b)); b.absorb(F, written(a));
  eq("…synced again and again: still four", [answers(a)?.length, answers(b)?.length], [4, 4]);
}
{
  // One device still has a version without ids: what it writes has none
  const a = device(JSON.stringify({ version: 2, talks: [talk([said("why", "because")])] }));
  goOn(a, "go on", "more", NOW + 1);
  const bare = JSON.parse(written(a)) as { talks: KeptTalk[] };
  for (const r of bare.talks[0].rounds) delete r.id;
  bare.talks[0].rounds.push(said("go on", "even more")); bare.talks[0].usedAt = NOW + 2;
  a.absorb(F, JSON.stringify(bare));
  eq("a copy written without ids: its rounds are known by their words, only the new one is added", answers(a), ["because", "more", "even more"]);
}
{
  const twice = withIds([said("go on", "same"), said("go on", "same"), said("x", "y", "r-1"), said("x", "z", "r-1")]);
  eq("the very same question and answer twice, or one id twice: each round has its own", new Set(twice.map(r => r.id)).size, 4);
  eq("…and it stays so when read again", withIds(twice.map(r => ({ ...r }))).map(r => r.id), twice.map(r => r.id));
  const a = device(fileText([talk([said("go on", "same"), said("go on", "same")])]));
  a.absorb(F, written(device(written(a))));
  eq("…also after a sync", answers(a), ["same", "same"]);
}
{
  // A round let go here is not brought back, another with the same question is not taken for it
  const a = device(fileText([talk([said("why", "because", "r-1"), said("go on", "one", "r-2"), said("go on", "two", "r-3")])])), old = written(a);
  a.put({ ...(a.get("k") as KeptTalk), rounds: (a.get("k") as KeptTalk).rounds.filter(r => r.id !== "r-2"), usedAt: NOW + 1 });
  a.absorb(F, old);
  eq("one of two with the same question let go: only that one", answers(a), ["because", "two"]);
  eq("read back: ids as they were written", readFile(written(a)).talks[0].rounds.map(r => r.id), ["r-1", "r-3"]);
}
