// What a newer version wrote into a kept record and this one does not know (0.5.3): carried along and written back as
// it was, so a phone on an older version never strips what the computer keeps there. In memory it stands apart
// (`extra`), so nothing here mistakes it for its own; in the file it is at its own place again. A part too long to
// carry is left out, and the diagnostics say so. Pure: no files, no Obsidian.

/** Fields of a record that this version does not know, as they were read. */
export type Extra = Readonly<Record<string, unknown>>;

/** The most that is carried along for one record (characters of JSON). */
export const EXTRA_MAX = 100_000;

let left = 0;
/** How many records had more unknown content than is carried (it was left out). */
export const extrasLeft = () => left;

/** The names of a record's own fields: every one of them must be listed (the compiler checks it). */
export type Known<T> = Readonly<Record<Exclude<keyof T, "extra">, true>>;

/** What `o` holds beyond the fields known here ({} = nothing). */
export function extraOf<T>(o: Record<string, unknown>, known: Known<T>): { extra?: Extra } {
  const more = Object.entries(o).filter(([k, v]) => !Object.prototype.hasOwnProperty.call(known, k) && v !== undefined);
  if (!more.length) return {};
  const extra = Object.fromEntries(more);
  if (JSON.stringify(extra).length <= EXTRA_MAX) return { extra };
  left++;
  return {};
}

/** The record as it goes into a file: what is not known here at its own place again (never over a field of ours). */
export function withExtra<T extends { extra?: Extra }>(x: T): Omit<T, "extra"> {
  const { extra, ...own } = x;
  return extra ? { ...extra, ...own } : own;
}
