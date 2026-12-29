// 「给这句话加上出处」: what AI judged of your sentence against the sentences it found (0.5.5, user 12-29: first say supports,
// only partly, or the opposite). Kept with the round, so it is there after a restart too. Your sentence itself never
// comes from AI: the plugin puts only links after it (papers/stand.ts). Pure.
/** none = no sentence of what went along bears on it. */
export type StandIs = "supports" | "partly" | "opposite" | "none";
export interface StandQuote { /** 「Smith 2022，第 4 页」 */ at: string; /** The sentence as it stands there. */ text: string; /** Where a click on it goes ("" = nowhere). */ link: string; /** It speaks against yours. */ against?: true }
/** One statement of the selected text. */
export interface Stand { is: StandIs; /** The statement, in your words. */ of: string; /** What the two differ in, by AI ("" = nothing). */ why: string; quotes: StandQuote[]; /** Numbers of yours that stand in none of these sentences: no source goes in. */ lost?: string[] }

const IS: readonly StandIs[] = ["supports", "partly", "opposite", "none"];
export const standIs = (v: unknown): StandIs | undefined => IS.find(x => x === (typeof v === "string" ? v.trim().toLowerCase() : v));
const str = (v: unknown) => (typeof v === "string" ? v : "");
/** One kept in a file read back (undefined = it is not one). */
export function readStand(v: unknown): Stand | undefined {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, is = standIs(o.is);
  if (!is) return undefined;
  const quotes = (Array.isArray(o.quotes) ? o.quotes as unknown[] : []).flatMap(q => { const x = (q && typeof q === "object" ? q : {}) as Record<string, unknown>; return str(x.text) ? [{ at: str(x.at), text: str(x.text), link: str(x.link), ...(x.against === true ? { against: true as const } : {}) }] : []; });
  const lost = (Array.isArray(o.lost) ? o.lost as unknown[] : []).filter((x): x is string => typeof x === "string" && !!x);
  return { is, of: str(o.of), why: str(o.why), quotes, ...(lost.length ? { lost } : {}) };
}
