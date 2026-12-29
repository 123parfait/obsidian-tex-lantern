// What of a card is still as the plugin wrote it, and what you changed since (0.5.5 整理资料; user 12-27). A cell you
// changed is yours: it counts as checked no longer, its old sentences stay to compare with, and reading the document
// again never writes over it. Told by a short mark of each cell, kept on the card itself so that it holds on every
// device. Only the words count: a link Obsidian rewrites because you renamed the file is no change of yours. Pure.
import { FIELDS, type Fields, type Lang } from "./card";
import { readLink } from "./link";
import { BEFORE, bare, joinTags, tagsOf } from "./topic";

const textOf = (v: unknown) => (typeof v === "string" ? v : "");
const words = (v: unknown): string => (Array.isArray(v) ? v : [v]).map(x => (typeof x === "string" ? readLink(x)?.words ?? x : typeof x === "number" ? String(x) : "").replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
const mark = (s: string) => { let h = 0x811c9dc5; for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0; return h.toString(36); };
type Key = Exclude<keyof Fields, "use" | "project" | "uid" | "read" | "file" | "id" | "check" | "doi">;
/** The cells the plugin fills. */
const CELLS: Key[] = ["source", "by", "question", "finding", "method", "data", "limits", "topic", "proof", "about", "outline", "figures", "keywords"];

const said = (data: Record<string, unknown>, k: Key, l: Lang) => (k === "topic" ? tagsOf(data[FIELDS[l].topic]).map(bare).join("\n") : words(data[FIELDS[l][k]]));

export const marksOf = (data: Record<string, unknown>, l: Lang): string => CELLS.map(k => `${k}:${mark(said(data, k, l))}`).join(" ");
/** The cells with something of yours in them. */
export function edited(data: Record<string, unknown>, l: Lang): Key[] {
  const f = FIELDS[l], had = new Map(textOf(data[f.check]).split(" ").map(x => x.split(":") as [string, string]));
  return CELLS.filter(k => { const now = said(data, k, l); return !!now && had.get(k) !== mark(now); });
}

/** The card brought up to date: AI's cells anew, yours as they are, with the sentences they rested on. */
export function update(old: Record<string, unknown>, now: Record<string, unknown>, l: Lang): Record<string, unknown> {
  const f = FIELDS[l], mine = new Set(edited(old, l)), out: Record<string, unknown> = { ...now };
  for (const k of mine) if (k !== "proof") out[f[k]] = old[f[k]];
  // No tag is ever taken off a card: yours stay, and nothing new leaves the topic there was
  const tags = tagsOf(old[f.topic]), topic = tagsOf(now[f.topic]);
  out[f.topic] = mine.has("topic") ? joinTags(tags, topic) : topic.length ? topic : tags;
  const list = (v: unknown) => (Array.isArray(v) ? v : v ? [v] : []) as unknown[], fresh = list(now[f.proof]);
  const kept = list(old[f.proof]).filter(p => mine.has("proof") || [...mine].some(k => words(p).startsWith(f[k])));
  out[f.proof] = [...fresh, ...kept.filter(p => !fresh.some(x => words(x) === words(p)))];
  // The marks of what is yours stay the old ones: it stays yours
  const had = new Map(textOf(old[f.check]).split(" ").map(x => x.split(":") as [string, string]));
  out[f.check] = marksOf(out, l).split(" ").map(x => { const k = x.split(":")[0] as Key; return mine.has(k) ? `${k}:${had.get(k) ?? "0"}` : x; }).join(" ");
  return out;
}
/** The property a topic stood in before it was a tag, where it still says what the plugin wrote ("" = none, or it is yours). */
export function oldTopic(data: Record<string, unknown>, l: Lang): string {
  const k = BEFORE[l], had = textOf(data[FIELDS[l].check]).split(" ");
  return k in data && had.includes(`topic:${mark(words(data[k]))}`) ? k : "";
}
