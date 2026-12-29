// The lines of a card that say something of its document (0.5.5, 「复核」 on a card; user 12-28): what stands in 核心结论,
// 关键数据, 文章概要, 研究问题, 研究方法 and 局限性, fact by fact. 我的笔记 and the text of the note are yours and are never
// among them. One line can be put in other words, and only where it stands once: nothing else of the card moves. Pure.
import { FIELDS, type Lang } from "./card";
import { cleanWords, readLink } from "./link";
import { PAGE, ROWS, type Row, onCard } from "./merge";

export interface CardLine { row: Row; say: string; /** Where it stands in the text of all of them. */ from: number; to: number }

/** In the order a card is read. */
const ORDER: readonly Row[] = ["finding", "data", ...ROWS.filter(r => r !== "finding" && r !== "data")];

/** All of them as one text, a paragraph each. */
export function cardLines(card: Record<string, unknown>, l: Lang): { text: string; lines: CardLine[] } {
  const items = onCard(card, l).items, lines: CardLine[] = [];
  let text = "";
  for (const row of ORDER) for (const { say } of items[row] ?? []) {
    if (!say.trim() || lines.some(x => x.row === row && x.say === say)) continue;
    if (text) text += "\n\n";
    lines.push({ row, say, from: text.length, to: text.length + say.length });
    text += say;
  }
  return { text, lines };
}

const count = (s: string, part: string) => (part ? s.split(part).length - 1 : 0);

/**
 * The cell of this line with `now` in place of `old`, as it is written on the card (null = `old` does not stand there
 * exactly once: you changed the cell since, and nothing is touched).
 */
export function withLine(card: Record<string, unknown>, l: Lang, row: Row, old: string, now: string): { key: string; value: unknown } | null {
  const key = FIELDS[l][row], v = card[key], to = cleanWords(now);
  if (!to || !old) return null;
  if (row !== "data") return typeof v === "string" && count(v, old) === 1 ? { key, value: v.replace(old, () => to) } : null;
  if (!Array.isArray(v)) return null;
  const list = v as unknown[], at = list.map((x, i) => (typeof x === "string" && (readLink(x)?.words ?? x).replace(PAGE, "").trim() === old ? i : -1)).filter(i => i >= 0);
  if (at.length !== 1) return null;
  // (in the link of a document outside the vault square brackets are written with a stroke before them)
  const raw = list[at[0]] as string, there = count(raw, old) === 1 ? old : old.replace(/[[\]]/g, "\\$&"), put = there === old ? to : to.replace(/[[\]]/g, "\\$&");
  return count(raw, there) === 1 ? { key, value: list.map((x, i) => (i === at[0] ? raw.replace(there, () => put) : x)) } : null;
}
