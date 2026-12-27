// What an AI says is left (the 「额度」 card), in one shape for all of them, and how its numbers are read. Nothing is
// guessed: a number that is missing, is not a number or cannot be right makes the whole answer count as "not found out
// this time", never as 0 % or 100 %. Money keeps the currency the service itself names. No Obsidian here.

export interface QuotaAsk {
  /** The program's path from the settings ("" = find it), or the address of a web service. */
  command: string;
  model: string;
  /** Goes only to the service at that address. */
  apiKey?: string;
  timeoutMs: number;
}

/** One limit of a plan. minutes = how long its window is (null = the program does not say); of = only for this model; left = 0–100. */
export interface QuotaWindow { minutes: number | null; of: string; left: number; resets: Reset | null }
/** When it starts over. day = only the day is known. */
export interface Reset { at: number; day: boolean }
/** An amount as the service wrote it, with its own currency code ("" = it names none). */
export interface Money { amount: string; currency: string }

export type Quota =
  /** old = it may be up to an hour old (the program was told not to ask its server). */
  | { kind: "windows"; windows: QuotaWindow[]; old?: boolean }
  | { kind: "balance"; money: Money[] }
  /** The limit of one key: left and limit null = none was set. part = the share left, 0–100. */
  | { kind: "key"; left: Money | null; limit: Money | null; part: number | null; every: string }
  | { kind: "unlimited" }
  /** A model on this computer: nothing to run out. */
  | { kind: "local" };

/** Why nothing came. NO_PLAN = it answered that this account has no such numbers. */
export type QuotaTrouble = "ODD" | "NO_PLAN" | "NOT_INSTALLED";
export const trouble = (code: QuotaTrouble) => new Error(code);

export type Table = Record<string, unknown>;
export const table = (v: unknown): Table | null => (v && typeof v === "object" && !Array.isArray(v) ? v as Table : null);

export const words = (v: unknown): string => (typeof v === "string" ? v : "");

/** A share in percent: a number from 0 to 100, else the answer cannot be trusted. */
export function percent(v: unknown): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 100) throw trouble("ODD");
  return v;
}
/** An amount: a number, or a number written as text (kept as it was written). */
export function amount(v: unknown, currency: string): Money {
  if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim())) return { amount: v.trim(), currency };
  if (typeof v === "number" && Number.isFinite(v)) return { amount: v.toFixed(2), currency };
  throw trouble("ODD");
}

/** A point in time: a date as text, or seconds since 1970. null = not given. */
export function reset(v: unknown): Reset | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") { if (v < 1e9 || v > 1e11) throw trouble("ODD"); return { at: v * 1000, day: false }; }
  if (typeof v !== "string") throw trouble("ODD");
  // A day without a time ("2027-01-01", or midnight UTC standing for it) is that day here too, not the evening before
  const d = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?(?:Z|\+00:00))?$/.exec(v);
  const at = d ? new Date(+d[1], +d[2] - 1, +d[3]).getTime() : Date.parse(v);
  if (!Number.isFinite(at)) throw trouble("ODD");
  return { at, day: !!d };
}

/** The windows that still count: one whose time is over says nothing about now. None left = not found out. */
export function live(windows: QuotaWindow[], now = Date.now()): QuotaWindow[] {
  const w = windows.filter(x => !x.resets || x.resets.at > now);
  if (!w.length) throw trouble(windows.length ? "ODD" : "NO_PLAN");
  return w;
}
