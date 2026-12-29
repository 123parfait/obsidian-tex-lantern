// The topic of a card is a tag of Obsidian's own, broad/narrow (「保温/杯盖」): the tag pane, search and the table work with
// it, with or without the plugin. Topics there are already are all told to AI, or it would invent another name for one.
// Pure.

/** The property Obsidian keeps tags in, in every language. */
export const TAGS = "tags";
/** The property a topic stood in before 0.5.5 was released. */
export const BEFORE = { zh: "主题", en: "Topic" } as const;

/** What AI named, as a tag Obsidian takes: letters, digits, "-" and "_", at most two levels ("" = no name in it). */
export function topicTag(raw: string): string {
  const levels = raw.normalize("NFC").split(/[/／>＞]/).map(x => x.replace(/[^\p{L}\p{N}\p{M}_]+/gu, "-").replace(/^-+|-+$/g, "")).filter(Boolean);
  const [broad, ...rest] = levels, narrow = rest.join("-"), tag = narrow && narrow !== broad ? `${broad}/${narrow}` : broad ?? "";
  return /\p{L}/u.test(tag) ? tag : ""; // (Obsidian takes no tag of digits alone)
}
/** The tags of a card, as you or Obsidian wrote them (a list, or words in one line). */
export const tagsOf = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,\s]+/) : []).filter((x): x is string => typeof x === "string").map(x => x.trim().replace(/^#/, "")).filter(Boolean);
/** What the tag of a collection begins with (user 12-29), so that it is told from the tags of your notes; on screen only what comes after it. */
export const PREFIX = { zh: "资料/", en: "sources/" } as const;
export const prefixed = (tag: string) => Object.values(PREFIX).some(p => tag.toLowerCase().startsWith(p) && tag.length > p.length);
export const bare = (tag: string) => { const p = Object.values(PREFIX).find(x => tag.toLowerCase().startsWith(x)); return p && tag.length > p.length ? tag.slice(p.length) : tag; };
/** Of these tags the collections, by their short names. Without the beginning (cards from before) a tag with one level is a mark of your own (「重要」). */
export const topicsIn = (tags: readonly string[]) => [...new Set(tags.filter(t => prefixed(t) || t.includes("/")).map(bare))];

/** Tags are the same whatever their capitals: the name there is already is taken. */
export function asThere(topic: string, there: readonly string[]): string {
  const low = topic.toLowerCase(), same = there.find(t => topicTag(t).toLowerCase() === low);
  if (same) return same;
  const cut = topic.indexOf("/") + 1, broad = cut ? there.find(t => t.toLowerCase().startsWith(low.slice(0, cut))) : undefined;
  return broad ? broad.slice(0, cut) + topic.slice(cut) : topic;
}

/** Your tags and the one AI gave: yours all stay, and a topic you chose is not joined by another. */
export function joinTags(yours: readonly string[], fresh: readonly string[]): string[] {
  return topicsIn(yours).length ? [...yours] : [...yours, ...fresh.filter(t => !yours.some(y => bare(y) === bare(t)))];
}

/** All of them in few words, each broad one once: 「保温: 杯盖, 杯壁」. */
export function topicLines(all: readonly string[]): string {
  const by = new Map<string, Set<string>>();
  for (const t of all.map(topicTag)) { const [broad, narrow] = t.split("/"); if (narrow) by.set(broad, (by.get(broad) ?? new Set()).add(narrow)); }
  return [...by].map(([broad, narrow]) => `${broad}: ${[...narrow].join(", ")}`).join("\n");
}
