// One way to plug things in: every built-in feature (src/features/*) and any future add-on registers here.
// The core never imports a feature; features are found by their folder (scripts/generate.mjs) and registered in src/features/index.ts.
import type { MathCtx, Zone } from "./context";
import type { Suggestion } from "./types";

/** "Say what you want" words → a structure ("表格" → a table). */
export interface Intent { id: string; tpl: string; zh: string; en: string; words: string[] }

/** What a feature's rules get to look at. */
export interface RuleInput {
  textBefore: string;      // the note up to the cursor (a long note: its last part, see `offset`)
  offset?: number;         // where textBefore starts in the note (0 = the top); positions (pos, ctx) stay the note's
  lineBefore: string;
  lineAfter: string;
  nextLine: string | null;
  pos: number;             // cursor offset in the note
  ctx: MathCtx;            // where the cursor is (see context.ts)
  inMath: boolean;         // same as ctx.mode !== "none" (kept for add-ons written against the old Pack shape)
}

export interface Feature {
  id: string;
  name?: string;
  /** When it is asked, among the built-in ones: smaller = earlier (the first with something to say wins). None = 50. */
  order?: number;
  /** Zones its rules run in (default: text and math). See Zone in context.ts. */
  zones?: Zone[];
  /** Only active when this returns true. */
  active?: () => boolean;
  /** Suggestions for the cursor, best first; null / [] = nothing to say here (the next feature gets a turn). */
  rules?: (c: RuleInput) => Suggestion | Suggestion[] | null;
  /** Extra "say what you want" words. */
  intents?: Intent[];
  /** English hint for one of this feature's own suggestions (null = not mine / keep the hint as is). */
  en?: (s: Suggestion) => string | null;
}

/** Older name for an add-on, kept so app.plugins.plugins["tex-lantern"].api.registerPack keeps working. */
export type Pack = Feature;

const builtIn: Feature[] = [];
const addOns: Feature[] = [];

function put(list: Feature[], f: Feature): () => void {
  const i = list.findIndex(x => x.id === f.id);
  if (i >= 0) list.splice(i, 1);
  list.push(f);
  return () => { const j = list.indexOf(f); if (j >= 0) list.splice(j, 1); };
}

/** Built-in features, in the order they get asked. */
export const registerFeature = (f: Feature) => put(builtIn, f);
/** Add-ons from outside (other plugins): asked before the built-in rules. Not used by TeX Lantern itself. */
export const registerPack = (f: Feature) => put(addOns, f);

/** Add-ons from outside are forgotten when TeX Lantern turns off (they register again when it is back). */
export const clearPacks = () => { addOns.length = 0; };

/** One feature that throws (an add-on, or a bug in a built-in one) is skipped; the others keep working. */
export function safeFeatureCall<T>(f: Feature, what: string, run: () => T, fallback: T): T {
  try { return run(); } catch (e) { console.error(`TeX Lantern feature ${f.id} (${what})`, e); return fallback; }
}
const on = (f: Feature) => !f.active || safeFeatureCall(f, "active", () => f.active!(), false);
/** Add-ons first, then built-in features. */
export const activeFeatures = (): Feature[] => [...addOns.filter(on), ...builtIn.filter(on)];
export const allIntents = (): Intent[] => activeFeatures().flatMap(f => f.intents ?? []);
