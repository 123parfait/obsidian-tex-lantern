// Bringing kept discussions in from elsewhere (an export read back, user 12-20): nothing kept is ever overwritten
// without you choosing it. Each record from the file is one of
//   new     no discussion of that name is kept here: it comes in
//   same    the one kept here says exactly the same (when it was last touched aside): skipped
//   clash   the one kept here says something else: you choose — keep yours, take the file's, or keep both
// Pure: no files, no Obsidian. The service (services/task-history.ts) applies what you chose.
import type { KeptTalk } from "./history-format";

export interface ImportPlan {
  fresh: KeptTalk[];
  same: number;
  clash: { mine: KeptTalk; theirs: KeptTalk }[];
}
export type ClashChoice = "mine" | "theirs" | "both";

/** The same record in a form that does not depend on the order of its fields or of its paths. */
function canon(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, canon(x)]));
  return v;
}
/** Do two records of one discussion say the same (when each was last touched does not count)? */
export function sameTalk(a: KeptTalk, b: KeptTalk): boolean {
  const flat = (t: KeptTalk) => JSON.stringify(canon({ ...t, usedAt: 0, paths: [...t.paths].sort() }));
  return flat(a) === flat(b);
}

/** How the records of a file stand against those kept (`kept` gives the one of a name). */
export function importPlan(talks: readonly KeptTalk[], kept: (key: string) => KeptTalk | undefined): ImportPlan {
  const plan: ImportPlan = { fresh: [], same: 0, clash: [] }, seen = new Set<string>();
  for (const t of talks) {
    if (seen.has(t.key)) continue; // a file never holds one twice; if it does, the first counts
    seen.add(t.key);
    const mine = kept(t.key);
    if (!mine) plan.fresh.push(t);
    else if (sameTalk(mine, t)) plan.same++;
    else plan.clash.push({ mine, theirs: t });
  }
  return plan;
}

/** A name for the file's copy kept next to yours ("both"): the same name with a mark, not taken yet. */
export function copyKey(key: string, taken: (key: string) => boolean): string {
  for (let i = 1; ; i++) { const k = `${key}-copy${i === 1 ? "" : i}`; if (!taken(k)) return k; }
}

/** What you chose for an import, written: the new ones, and each different one as you chose (one open now is never replaced under you: a copy next to it). renamed = the copies' new names. */
export function takeImport(plan: ImportPlan, choose: (i: number) => ClashChoice, to: { put(t: KeptTalk): boolean; has(key: string): boolean; live(key: string): boolean }): { n: number; renamed: Map<string, string> } {
  const renamed = new Map<string, string>();
  let n = 0;
  const put = (t: KeptTalk) => { if (to.put(t)) n++; };
  plan.fresh.forEach(put);
  plan.clash.forEach(({ theirs }, i) => {
    const c = choose(i);
    if (c === "theirs" && !to.live(theirs.key)) put(theirs);
    else if (c !== "mine") { const key = copyKey(theirs.key, k => to.has(k)); renamed.set(theirs.key, key); put({ ...theirs, key }); }
  });
  return { n, renamed };
}
