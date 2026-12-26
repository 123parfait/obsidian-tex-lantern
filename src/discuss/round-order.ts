// Two copies of a discussion put together: in which order their rounds stand (user, 12-26: an older answer must never
// come out as the newest). What came after what in either copy stays so, whatever the clocks of the two devices say.
// Only rounds asked on two devices, each without knowing the other, have no order of their own: they go by the time in
// their ids, and equal ones by id, so every device comes to the same order, also when three copies meet one after the
// other in different ways (user, 12-26), and putting the same copies together again changes nothing. Pure.
import type { KeptRound, KeptTalk } from "./history-format";
import { pairing, timeOf } from "./round-id";

/** The later of two copies: its order is the one the other's rounds are put into. The same choice on every device. */
const later = (a: KeptTalk, b: KeptTalk) => (a.usedAt !== b.usedAt ? a.usedAt > b.usedAt : ids(a.rounds) >= ids(b.rounds));
const ids = (rounds: readonly KeptRound[]) => rounds.map(r => r.id ?? "").join(" ");

/** When a few rounds in a row were asked: the time in the last id; rounds of before there were times go by their copy when they are its last ones. */
const when = (run: readonly KeptRound[], of: KeptTalk) => run.reduce((t, r) => Math.max(t, timeOf(r)), 0) || (run[run.length - 1] === of.rounds[of.rounds.length - 1] ? of.usedAt : 0);

/**
 * Rounds with a time in their id stand by it. A round is always later than all the rounds it was asked after (talks.ts),
 * so nothing seen before a question comes after it, and three or more copies come to one order whichever of them met
 * first. Rounds of before there were times stay where they are, and the others on their side of them.
 */
function byTime(rounds: KeptRound[]) {
  for (let i = 0, j = 0; i < rounds.length; i = j) {
    for (j = i + 1; j < rounds.length && !timeOf(rounds[j]) === !timeOf(rounds[i]);) j++;
    if (timeOf(rounds[i])) rounds.splice(i, j - i, ...rounds.slice(i, j).sort((a, b) => timeOf(a) - timeOf(b) || (String(a.id) < String(b.id) ? -1 : 1)));
  }
}

/** The rounds of both copies, each once, in one order. A round both have is as `own` has it. */
export function joinRounds(own: KeptTalk, copy: KeptTalk): KeptRound[] {
  const [base, other] = later(own, copy) ? [own, copy] : [copy, own];
  const find = pairing(base.rounds), twin = new Map<KeptRound, KeptRound>(); // a round of `other` → the same one in `base`
  for (const r of other.rounds) { const hit = find(r); if (hit) twin.set(r, hit); }
  const both = new Set(twin.values()), out = [...base.rounds];
  let after: KeptRound | undefined;
  for (let i = 0; i < other.rounds.length;) {
    const hit = twin.get(other.rounds[i]);
    if (hit) { after = hit; i++; continue; }
    const run: KeptRound[] = [];
    while (i < other.rounds.length && !twin.has(other.rounds[i])) run.push(other.rounds[i++]);
    // What the later copy has at the same spot and the other does not: asked at the same time on the two devices
    const from = after ? out.indexOf(after) + 1 : 0;
    let to = from;
    while (to < out.length && !both.has(out[to])) to++;
    const here = out.slice(from, to), t = when(run, other), u = when(here, base);
    out.splice(here.length && (t > u || (t === u && ids(run) > ids(here))) ? to : from, 0, ...run);
  }
  byTime(out);
  const ours = base === own ? undefined : new Map([...twin].map(([r, hit]) => [hit, r]));
  return out.map(r => ({ ...(ours?.get(r) ?? r) }));
}

/** The chosen round and what was kept in the answers, by place: they go along when the rounds stand elsewhere. */
export function rePlaced(t: KeptTalk, rounds: KeptRound[]): KeptTalk {
  const to = t.rounds.map(r => rounds.findIndex(x => x.id === r.id));
  const out: KeptTalk = { ...t, rounds };
  if (t.pick !== undefined) { if (to[t.pick] >= 0) out.pick = to[t.pick]; else delete out.pick; }
  if (t.picks) out.picks = t.picks.map(([r, items]): [number, number[]] => [to[r] ?? -1, items]).filter(([r]) => r >= 0);
  return out;
}
