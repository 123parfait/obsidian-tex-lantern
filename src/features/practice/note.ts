// The practice note: a line on top, then one heading per level. It grows level by level: a new note has only
// level 1, and the next heading is added when you get there. In the editor the current level's heading is shown
// as the level card, passed ones as a green line (editor/practice-cards.ts). Pure text in, text out.
import { LEVELS, Level } from "./levels";

/** The heading that starts each level's practice area in the practice note. */
export const levelHeading = (i: number, zh: boolean, levels: Level[] = LEVELS) =>
  zh ? `## 第 ${i + 1} 关 · ${levels[i].title.zh}` : `## Level ${i + 1} · ${levels[i].title.en}`;
const HEAD = /^## (?:第 (\d+) 关|Level (\d+))(?:\s|$)/;

/** The level (0-based) a line is the heading of, or -1. */
export function headingOf(line: string): number {
  const m = line.match(HEAD);
  return m ? Number(m[1] ?? m[2]) - 1 : -1;
}

const TOP_ZH = "跟着卡片做，打对了会自动进入下一关。";
const TOP_EN = "Follow the card; get it right and you move on by yourself.";
/** The first line of notes from older versions (it talked about cards on the right). */
const OLD_TOP = /^(?:这是你的练习场。.*|This is your practice ground\..*)$/m;

/** The text a user wrote under level i's heading (up to the next level heading). */
export function practiceArea(note: string, i: number): string | null {
  const lines = note.split("\n");
  let start = -1;
  for (let k = 0; k < lines.length; k++) {
    const n = headingOf(lines[k]);
    if (n < 0) continue;
    if (start >= 0) return lines.slice(start, k).join("\n");
    if (n === i) start = k + 1;
  }
  return start >= 0 ? lines.slice(start).join("\n") : null;
}

/** Line number (0-based) of level i's heading, or -1. */
export function levelLine(note: string, i: number): number {
  return note.split("\n").findIndex(l => headingOf(l) === i);
}

/** A new practice note: the line on top and level 1. */
export function practiceNote(zh: boolean, levels: Level[] = LEVELS): string {
  return (zh ? TOP_ZH : TOP_EN) + "\n\n" + levelHeading(0, zh, levels) + "\n\n";
}

/**
 * Where to put level i's heading when it is missing: before the first higher level, else at the end.
 * Returns the range to replace (empty lines at the end) and the text, or null when it is already there.
 */
export function addLevel(note: string, i: number, zh: boolean, levels: Level[] = LEVELS): { at: number; to: number; text: string } | null {
  if (i < 0 || i >= levels.length || levelLine(note, i) >= 0) return null;
  const lines = note.split("\n");
  const k = lines.findIndex(l => headingOf(l) > i);
  if (k < 0) {
    // At the end: the empty lines there are replaced, so one empty line comes before the heading and one after
    const end = note.replace(/\n*$/, "").length;
    return { at: end, to: note.length, text: (end ? "\n\n" : "") + levelHeading(i, zh, levels) + "\n\n" };
  }
  const at = lines.slice(0, k).reduce((n, l) => n + l.length + 1, 0);
  return { at, to: at, text: levelHeading(i, zh, levels) + "\n\n" };
}

/**
 * The note as it should be on opening, with `current` the level (0-based) you are on:
 * headings get today's titles, the old top line becomes today's, empty headings of levels you have not reached
 * yet are taken out (from older versions that listed every level), and the current level's heading is there.
 * What the user wrote stays.
 */
export function prepareNote(note: string, current: number, zh: boolean, levels: Level[] = LEVELS): string {
  let out = note.replace(OLD_TOP, zh ? TOP_ZH : TOP_EN);
  // Today's titles
  out = out.split("\n").map(l => { const n = headingOf(l); return n >= 0 && n < levels.length ? levelHeading(n, zh, levels) : l; }).join("\n");
  // Empty future levels go (from the bottom up, so the line numbers above stay right)
  for (let i = levels.length - 1; i > current; i--) {
    const area = practiceArea(out, i);
    if (area === null || area.trim()) continue;
    const lines = out.split("\n"), k = levelLine(out, i);
    let end = k + 1;
    while (end < lines.length && headingOf(lines[end]) < 0) end++;
    lines.splice(k, end - k);
    out = lines.join("\n").replace(/\n{3,}$/, "\n\n");
  }
  const add = current >= 0 && current < levels.length ? addLevel(out, current, zh, levels) : null;
  if (add) out = out.slice(0, add.at) + add.text + out.slice(add.to);
  return out;
}

/** Every level heading in the note: line number (0-based) and level (0-based). */
export function levelHeadings(note: string): { line: number; level: number }[] {
  return note.split("\n").flatMap((l, line) => { const level = headingOf(l); return level >= 0 ? [{ line, level }] : []; });
}
