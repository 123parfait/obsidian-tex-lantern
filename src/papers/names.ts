// What the properties of a card are called. In the trials of 0.5.5 a source was 「论文」 and your own column 「对我的用途」; now they are
// 「资料」 and 「我的笔记」 (user 12-29), and the tag of a collection begins with 资料/ so that it never mixes with a tag of
// your notes. A card made before keeps its names until you say otherwise: it is read as if it had the new ones, and what
// is written on it goes under the names it has. So nothing of yours changes by an update. Pure.
import { bare, prefixed, tagsOf, TAGS } from "./topic";

type Props = Record<string, unknown>;
const NEW: Record<string, string> = { 论文: "资料", 对我的用途: "我的笔记", Paper: "Source", "Use to me": "My notes" };
const OLD: Record<string, string> = Object.fromEntries(Object.entries(NEW).map(([a, b]) => [b, a]));
/** These say that it is a card at all: another note may well have a property 「论文」 of its own. */
const IDS = ["文件指纹", "File fingerprint", "核心结论", "Main result", "作者和年份", "Author and year"];

/** A card with a name from before. */
export const oldNamed = (d: Props | undefined): d is Props => !!d && Object.keys(NEW).some(k => k in d && !(NEW[k] in d)) && IDS.some(k => k in d);
const under = (d: Props, names: Record<string, string>): Props => Object.fromEntries(Object.entries(d).map(([k, v]) => [names[k] && !(names[k] in d) ? names[k] : k, v]));

const NOW = new Map(Object.entries(NEW).map(([a, b]) => [a.toLowerCase(), b.toLowerCase()]));
/** The name of today for a row on the screen, in small letters: the rows have the names of the file, as Obsidian writes them. */
export const rowName = (key = ""): string => NOW.get(key.toLowerCase()) ?? key.toLowerCase();
/** The properties of a card under the names of today (the very same object when it has them already, or is no card). */
export const cardProps = <D extends Props | undefined>(d: D): D => (oldNamed(d) ? under(d, NEW) as D : d);
/** Changes a card: `run` sees the names of today, what it leaves is written under the names this card has. */
export function editCard(fm: Props, run: (d: Props) => void) {
  if (!oldNamed(fm)) { run(fm); return; }
  const d = under(fm, NEW);
  run(d);
  const now = under(d, OLD);
  for (const k of Object.keys(fm)) if (!(k in now)) delete fm[k];
  Object.assign(fm, now);
}

/** How the cards there are were written: a new one follows them, or half of them would be missing in your table. */
export interface Style { /** The names of the properties from before. */ old: boolean; /** Tags of collections without 资料/ in front. */ plain: boolean }
export function styleOf(cards: readonly Props[]): Style {
  const tags = cards.flatMap(d => tagsOf(d[TAGS]));
  return { old: cards.some(oldNamed), plain: !tags.some(prefixed) && tags.some(t => t.includes("/")) };
}
/** A card about to be made, in that way. */
export function inStyle(d: Props, s: Style, prefix: string): Props {
  const tags = tagsOf(d[TAGS]), out = TAGS in d && tags.length ? { ...d, [TAGS]: tags.map(t => (s.plain || prefixed(t) || !t.includes("/") ? t : prefix + bare(t))) } : d;
  return s.old ? under(out, OLD) : out;
}
