// Small things you set on a discussion, on one of two devices that share its record (0.5.5): 已在正文, 固定, its name,
// 已核对. Each has the time it was last changed, and the later change counts, whichever copy was used last. One that was
// never changed since there are times gives way to one that was. Pure.
import type { KeptAdopt } from "./adopt-format";
import type { KeptRound, KeptTalk } from "./history-format";
import { pairing } from "./round-id";

/** The time of a change: always after the one before it, also when that came from a device whose clock is ahead. */
export const later = (now: number, was?: number) => Math.max(now, (was ?? 0) + 1);

/** This answer went into the note, or is out of it again. */
/** put = what stood there then, where that is not the answer itself. */
export function markTaken(r: { taken: boolean; takenAt?: number; put?: string }, on: boolean, now = Date.now(), put?: string) {
  if (r.taken === on && (!on || r.put === put)) return;
  if (on && put !== undefined) r.put = put; else delete r.put;
  r.taken = on;
  r.takenAt = later(now, r.takenAt);
}

/** `mine` with what `theirs` changed later (the same object back = nothing). Equal times: the same choice on every device. */
function settle<T extends object>(mine: T, theirs: T, at: keyof T, fields: (keyof T)[]): T {
  const a = (mine[at] ?? 0) as number, b = (theirs[at] ?? 0) as number, say = (x: T) => JSON.stringify(fields.map(f => x[f] ?? null));
  if (b < a || !b || (a === b && say(theirs) <= say(mine))) return mine;
  const out: T = { ...mine, [at]: theirs[at] };
  for (const f of fields) if (theirs[f] === undefined) delete out[f]; else out[f] = theirs[f];
  return out;
}

export function settleRounds<R extends KeptRound>(mine: R[], theirs: readonly KeptRound[]): R[] {
  if (!theirs.some(r => r.takenAt || r.pinAt)) return mine;
  const find = pairing(theirs);
  let any = false;
  const out = mine.map(r => {
    const x = find(r) as R | undefined, now = x ? settle(settle(r, x, "takenAt", ["taken", "put"]), x, "pinAt", ["pin"]) : r;
    if (now !== r) any = true;
    return now;
  });
  return any ? out : mine;
}

export function settleTalk(mine: KeptTalk, theirs: KeptTalk): KeptTalk {
  const named = settle(mine, theirs, "titleAt", ["title"]), rounds = settleRounds(named.rounds, theirs.rounds);
  return rounds === named.rounds ? named : { ...named, rounds };
}

/** A record of before 0.5.5 has only the time it was checked at. */
const timed = (a: KeptAdopt): KeptAdopt => (a.checkAt === undefined && a.checked !== undefined ? { ...a, checkAt: a.checked } : a);
export function settleAdopt(mine: KeptAdopt, theirs: KeptAdopt): KeptAdopt {
  const a = timed(mine), out = settle(a, timed(theirs), "checkAt", ["checked"]);
  return out === a ? mine : out;
}
