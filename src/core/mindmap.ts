// A list as a mind map (0.5.5 灯笺 ⑩), worked out on this computer: the levels of the list are the branches. The map is
// plain Mermaid code; whether it still is the map of its list is told by writing it again and comparing.

export interface MindItem { depth: number; words: string }
const ITEM = /^([ \t]*)(?:[-*+]|\d+[.)])[ \t]+(?:\[.\][ \t]+)?(.*)$/, MOST = 150, LONG = 48;

/** The words of an item without Markdown's signs, and without what would mean something else in the code. */
export function mindWords(s: string): string {
  const t = s.replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|~~|==|`|\$/g, "").replace(/(^|[^\w*])[*_]([^*_]+)[*_](?=[^\w*]|$)/g, "$1$2").replace(/%%.*$/, "").replace(/\s\^[\w-]+$/, "")
    .replace(/[()[\]{}"#;]/g, c => ({ "(": "（", ")": "）", "[": "［", "]": "］", "{": "｛", "}": "｝", '"': "”", "#": "＃", ";": "；" })[c]!).replace(/:::/g, "：").replace(/\s+/g, " ").trim();
  return t.length > LONG ? t.slice(0, LONG - 1).trimEnd() + "…" : t;
}

/** The items of a list (other lines are skipped; empty items too: they are being written). null = fewer than two. */
export function readList(text: string): MindItem[] | null {
  const out: MindItem[] = [], at: number[] = [];
  for (const l of text.split("\n")) {
    const m = ITEM.exec(l), words = m ? mindWords(m[2]) : "";
    if (!m || !words) continue;
    const w = m[1].replace(/\t/g, "    ").length;
    while (at.length && at[at.length - 1] >= w) at.pop();
    at.push(w);
    out.push({ depth: at.length - 1, words });
    if (out.length > MOST) return null;
  }
  return out.length > 1 ? out : null;
}
/** The line in front of a list, when it is written right above it ("泡茶：" / "- …"). */
export const leadOf = (text: string) => { const l = text.split("\n")[0]; return ITEM.test(l) ? "" : mindWords(l.replace(/^#+\s+/, "")).replace(/[:：]$/, ""); };

/** The code: the list's only top item is the middle, else `root`. */
export function writeMind(list: readonly MindItem[], root: string): string {
  const own = list.filter(i => !i.depth).length === 1, items = own ? list.slice(1) : list, by = own ? 1 : 2;
  return ["mindmap", `  root((${own ? list[0].words : root}))`, ...items.map(i => "  ".repeat(i.depth + by) + i.words)].join("\n");
}
export const mindRoot = (code: string) => /^mindmap\n {2}root\(\((.*)\)\)/.exec(code)?.[1] ?? null;

/** The map after its list changed; null = it was not this list's map (changed by hand), or nothing to do. */
export function followMind(code: string, was: string, now: string, middle: { was: string; now: string }): string | null {
  const a = readList(was), b = readList(now), root = mindRoot(code);
  if (!a || !b || root === null || writeMind(a, root) !== code) return null;
  const neu = writeMind(b, root === middle.was ? middle.now : root);
  return neu === code ? null : neu;
}
