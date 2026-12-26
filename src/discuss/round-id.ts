// Every round has an id of its own, so two rounds with the same question ("go on") stay two rounds, also when copies
// of a discussion from two devices are put together (round-merge.ts). A round kept before there were ids gets one
// made from its question and answer: the same on every device that reads the same record.
import type { KeptRound } from "./round-format";

const NEW = "r-", OLD = "o-";

/** The id of a new round. */
export const newRoundId = (now: number) => `${NEW}${Math.floor(now).toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;

/** When a round was asked, as its id says (0 = one of before there were ids). */
export const timeOf = (r: { id?: string }) => { const t = /^r-([0-9a-z]+)-/.exec(r.id ?? ""); return t ? parseInt(t[1], 36) : 0; };

/** Fingerprint of a text (FNV-1a, 32 bits) and its length. */
function sum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36) + "." + text.length.toString(36);
}

/** The rounds of one discussion, each with an id no other of them has (the same list back when they all have one). */
export function withIds<R extends KeptRound>(rounds: R[]): R[] {
  const seen = new Set<string>();
  let whole = true;
  for (const r of rounds) { if (!r.id || seen.has(r.id)) whole = false; else seen.add(r.id); }
  if (whole) return rounds;
  const used = new Set<string>();
  return rounds.map(r => {
    if (r.id && !used.has(r.id)) { used.add(r.id); return r; }
    const made = `${OLD}${sum(r.request)}-${sum(r.answer)}`;
    let id = made;
    for (let n = 2; seen.has(id) || used.has(id); n++) id = `${made}-${n}`; // the very same question and answer once more
    used.add(id);
    return Object.assign({ id }, r, { id });
  });
}

/** An id made from the words (or none yet): another copy may know this round by its real one. */
const made = (r: KeptRound) => !r.id || r.id.startsWith(OLD);
const sameWords = (a: KeptRound, b: KeptRound) => a.request === b.request && a.answer === b.answer;

/**
 * Finds each round of one copy in another copy, every one of them once: by its id; by its words only where an id is
 * missing or made (a copy that went through a version without ids).
 */
export function pairing<R extends KeptRound>(copy: readonly R[]): (r: KeptRound) => R | undefined {
  const byId = new Map(copy.map(x => [x.id, x])), left = new Set(copy);
  return r => {
    let hit = r.id ? byId.get(r.id) : undefined;
    if (hit && !left.has(hit)) hit = undefined;
    if (!hit) for (const x of left) if ((made(r) || made(x)) && sameWords(r, x)) { hit = x; break; }
    if (hit) left.delete(hit);
    return hit;
  };
}
