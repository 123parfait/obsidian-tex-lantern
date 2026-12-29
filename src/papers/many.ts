// Many documents at once (0.5.5 整理资料, picture 7): what a folder holds is told here before AI is asked anything, and
// whether two documents may be the same work. Nothing is ever put together by itself: the same content is read once, the
// same DOI (or title and first author) is asked. Pure.
import { tokensTaken } from "../context/attached";
import { type Draft, cardName } from "./card";
import type { Page } from "./pdf-text";

/** One PDF of the folder as it was found on this device. */
export interface Seen {
  path: string;
  /** text = can be read, scan = no text in it, off = AI is off in its folder (not even opened). */
  is: "text" | "scan" | "password" | "broken" | "off";
  /** The fingerprint of its content ("" = not opened). */
  id: string;
  /** About how many tokens reading it takes. */
  tokens: number;
  /** Not in the vault: it stands somewhere on this computer. */
  outside?: true;
}
export interface Count {
  total: number;
  /** In the table already, and those whose content is another one since. */
  had: Seen[]; changed: Seen[];
  /** The same content again: its path, and the one that counts. */
  copies: { path: string; of: string }[];
  scans: Seen[]; locked: Seen[]; off: Seen[];
  /** You did not want these. */
  no: Seen[];
  /** Read already, waiting for you to look at them. */
  waiting: Seen[];
  todo: Seen[];
}
export interface Known { /** What its card says: the same content, an older one, no card. */ card(s: Seen): "same" | "changed" | null; waiting(id: string): boolean; no(id: string): boolean }

export function sortOut(all: readonly Seen[], k: Known): Count {
  const c: Count = { total: all.length, had: [], changed: [], copies: [], scans: [], locked: [], off: [], no: [], waiting: [], todo: [] }, first = new Map<string, string>();
  // Of the same content the one with the shortest name counts: "x.pdf", not "x (1).pdf"
  for (const s of all) { const had = s.id && first.get(s.id); if (s.id && (!had || s.path.length < had.length)) first.set(s.id, s.path); }
  for (const s of all) {
    if (s.is === "off") { c.off.push(s); continue; }
    if (s.is === "password" || s.is === "broken") { c.locked.push(s); continue; }
    const of = first.get(s.id)!;
    if (of !== s.path) { c.copies.push({ path: s.path, of }); continue; }
    const card = k.card(s);
    if (card) (card === "same" ? c.had : c.changed).push(s);
    else if (k.waiting(s.id)) c.waiting.push(s);
    else if (k.no(s.id)) c.no.push(s);
    else (s.is === "scan" ? c.scans : c.todo).push(s);
  }
  return c;
}

/** How a card's name reads without its year and number: 「Smith 2021 Lids 2」 and 「Smith 2019 Lids」 are one. */
const bare = (name: string) => name.normalize("NFKC").toLowerCase().replace(/(?:^|\s)(?:19|20)\d\d(?=\s|$)/g, " ").replace(/\s\d{1,2}$/, "").replace(/[^\p{L}\p{N}]/gu, "");
export interface Work { /** The name of its card. */ name: string; doi: string }
export const workOf = (d: Draft): Work => ({ name: d.title && d.author ? cardName(d, () => false) : "", doi: d.doi });
/** The first of these that may be the same work (null = none): a preprint and its printed one are told, never put together. */
export function maybeSame(d: Work, others: readonly Work[]): Work | null {
  const doi = d.doi.toLowerCase(), name = bare(d.name);
  return others.find(o => (!!doi && o.doi.toLowerCase() === doi) || (!!name && bare(o.name) === name)) ?? null;
}

/** What a card takes besides the text of the pages: the question and AI's answer with its thinking (six real ones with haiku, 12-29: 14,700 each; Sonnet writes less). */
const AROUND = 14000;
/** About how many tokens making a card of this takes. */
export const cardTakes = (send: readonly Page[]) => (send.length ? AROUND + send.reduce((n, p) => n + tokensTaken(p.text), 0) : 0);

/** 1,300,000 → "130 万" / "1.3M", in the way one says about how much it is. */
export function roughly(n: number, zh: boolean): string {
  const two = (x: number) => String(Number(x.toPrecision(2)));
  if (n < 1000) return String(Math.ceil(n / 100) * 100);
  if (zh) return n < 10000 ? String(Math.round(n / 100) * 100) : `${two(n / 10000)} 万`;
  return n < 1e6 ? `${two(n / 1000)}k` : `${two(n / 1e6)}M`;
}
