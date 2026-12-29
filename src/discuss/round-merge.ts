// The same discussion continued on two devices that share a synced folder (code review 12-22): each added a round,
// and the copy used last used to replace the other whole, so one round was lost. Now the newer copy is kept and the
// rounds only the other copy has are put where they belong (round-order.ts). Rounds are told apart by their id
// (round-id.ts). The rule when the copies do not agree: rather one too many than one lost. A round this device dropped
// itself (an unanswered one taken back) is not brought back from an older copy, but a copy used later that still has
// it brings it back. Rounds taken in from another device's copy stay kept, even when this device's open discussion
// does not show them yet.
import type { KeptRound, KeptTalk } from "./history-format";
import { settleTalk } from "./last-wins";
import { pairing } from "./round-id";
import { joinRounds, rePlaced } from "./round-order";

/** Rounds of `other` that `winner` lacks, minus those this device dropped itself. */
export function extraRounds(winner: KeptTalk, other: KeptTalk, dropped?: ReadonlySet<string>): KeptRound[] {
  const find = pairing(winner.rounds);
  return other.rounds.filter(r => !find(r) && !(r.id && dropped?.has(r.id))).map(r => ({ ...r }));
}

/**
 * What only a newer version knows is never changed here, so the copy in the file has the latest of it: it is taken
 * over into the copy kept here (the same round = the same id). The same object back = nothing new.
 */
export function carryUnknown(mine: KeptTalk, theirs: KeptTalk): KeptTalk {
  const rounds = carryRounds(mine.rounds, theirs.rounds), extra = theirs.extra && !same(theirs.extra, mine.extra) ? theirs.extra : undefined;
  return extra || rounds !== mine.rounds ? { ...mine, rounds, ...(extra ? { extra } : {}) } : mine;
}
export function carryRounds(rounds: KeptRound[], from: readonly KeptRound[]): KeptRound[] {
  const have = from.filter(r => r.extra || r.steps);
  if (!have.length) return rounds;
  let any = false;
  const find = pairing(have);
  const out = rounds.map(r => {
    const x = find(r);
    if (!x) return r;
    const extra = x.extra ?? r.extra, steps = x.steps ?? r.steps;
    if (same(extra, r.extra) && same(steps, r.steps)) return r;
    any = true;
    return { ...r, ...(extra ? { extra } : {}), ...(steps ? { steps } : {}) };
  });
  return any ? out : rounds;
}
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * A copy of a discussion written elsewhere (another device) against the one kept here: the one used last, with the
 * rounds only the other one has, every path either of them had (a place where AI is off is never forgotten), and what
 * only a newer version knows from the file. fresh = something the file does not have as it is (it has to be written).
 * null = the one kept here stays as it is.
 */
export function mergeCopy(had: KeptTalk | undefined, theirs: KeptTalk, dropped?: ReadonlySet<string>): { rec: KeptTalk; came: KeptRound[]; fresh: boolean } | null {
  if (!had) return { rec: theirs, came: [], fresh: true };
  // What was set last (a name, 固定, 已在正文) counts in both, whichever copy was used last
  const one = settleTalk(had, theirs), two = settleTalk(theirs, had);
  if (one !== had || two !== theirs) { const now = joined(one, two, dropped); return now ? { ...now, fresh: now.fresh || two !== theirs } : { rec: one, came: [], fresh: two !== theirs }; }
  return joined(had, theirs, dropped);
}
function joined(had: KeptTalk, theirs: KeptTalk, dropped?: ReadonlySet<string>): { rec: KeptTalk; came: KeptRound[]; fresh: boolean } | null {
  const mine = had.usedAt >= theirs.usedAt, won = mine ? carryUnknown(had, theirs) : theirs, paths = [...new Set([...won.paths, ...had.paths, ...theirs.paths])];
  const own = paths.length > won.paths.length ? { ...won, paths } : won;
  const extra = extraRounds(own, mine ? theirs : had, dropped);
  if (mine && !extra.length) return own === had ? null : { rec: own, came: [], fresh: false };
  const other = mine ? theirs : had, left = { ...other, rounds: other.rounds.filter(r => !(r.id && dropped?.has(r.id)) || own.rounds.some(x => x.id === r.id)) };
  // Rounds that came from the other device: what the open discussion here does not show yet is still kept
  return { rec: extra.length ? rePlaced(own, joinRounds(own, left)) : own, came: mine ? extra : extraRounds(had, theirs), fresh: true };
}

/** A note was renamed: rounds that read it or name it as a source say its new path (undefined = none did). */
export function movedSources(rounds: readonly KeptRound[], from: string, to: string): KeptRound[] | undefined {
  const name = noteName(to), hits = (x: { path: string; root?: string }) => x.path === from && x.root === undefined;
  if (!rounds.some(r => r.read?.some(hits) || r.sources?.some(hits))) return undefined;
  const at = <T extends { path: string; name: string; root?: string }>(x: T): T => (hits(x) ? { ...x, path: to, name } : x);
  return rounds.map(r => ({ ...r, ...(r.read ? { read: r.read.map(at) } : {}), ...(r.sources ? { sources: r.sources.map(at) } : {}) }));
}
export const noteName = (path: string) => path.replace(/^.*\//, "").replace(/\.(md|markdown|txt)$/i, "");

/**
 * Per discussion: rounds taken in from another device's copy (kept when this device writes its own copy again) and
 * rounds this device dropped (never brought back from an older copy). For this session.
 */
export class RoundBook {
  private foreign = new Map<string, Set<string>>();
  private dropped = new Map<string, Set<string>>();
  private add(m: Map<string, Set<string>>, key: string, rounds: readonly KeptRound[]) {
    if (!rounds.length) return;
    const s = m.get(key) ?? new Set<string>();
    for (const r of rounds) if (r.id) s.add(r.id);
    m.set(key, s);
  }
  droppedOf(key: string): ReadonlySet<string> | undefined { return this.dropped.get(key); }
  tookIn(key: string, rounds: readonly KeptRound[]) { this.add(this.foreign, key, rounds); }
  /** A new copy from this device replaces `was`: rounds of the other device it lacks are kept, the rest it lacks were dropped here. */
  replaced(was: KeptTalk | undefined, rec: KeptTalk): KeptTalk {
    if (!was) return rec;
    const find = pairing(rec.rounds), keep: KeptRound[] = [], gone: KeptRound[] = [];
    const theirs = this.foreign.get(rec.key);
    for (const r of was.rounds) if (!find(r)) (r.id && theirs?.has(r.id) ? keep : gone).push(r);
    this.add(this.dropped, rec.key, gone);
    if (!keep.length) return rec;
    const left = new Set(gone);
    return rePlaced(rec, joinRounds(rec, { ...was, rounds: was.rounds.filter(r => !left.has(r)) }));
  }
  /** A copy you chose (an import) replaces what there was as it is. */
  forget(key: string) { this.foreign.delete(key); this.dropped.delete(key); }
}
