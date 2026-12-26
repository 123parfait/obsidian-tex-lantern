// Where the Markdown table around a position starts and ends (pure): for "delete the whole table", and for a request
// about selected text that ends inside one.
import type { Text } from "@codemirror/state";
import { blockGap } from "../core/block-gap";

/** The table lines around pos: from the start of the first line to the end of the last (with its line break). */
export function tableRange(text: string, pos: number): { from: number; to: number; empty: boolean } | null {
  const lines = text.split("\n");
  const starts: number[] = [];
  let off = 0;
  for (const l of lines) { starts.push(off); off += l.length + 1; }
  let i = starts.findIndex((s, k) => pos >= s && pos <= s + lines[k].length);
  if (i < 0) return null;
  const isRow = (k: number) => k >= 0 && k < lines.length && /^\s*\|.*\|\s*$/.test(lines[k]);
  if (!isRow(i)) { if (isRow(i + 1)) i++; else if (isRow(i - 1)) i--; else return null; } // a widget may sit just before/after
  let a = i, b = i;
  while (isRow(a - 1)) a--;
  while (isRow(b + 1)) b++;
  if (b - a < 1 || !/^\s*\|?\s*:?-{3,}/.test(lines[a + 1])) return null; // needs the | --- | line
  const rows = lines.slice(a, b + 1).filter((_, k) => k !== 1);
  // A stray "| --- | --- |" row (drawn as lines inside the cells) is not something written either
  const empty = rows.every(l => l.split("|").every(c => /^[\s:]*-*[\s:]*$/.test(c)));
  const to = b + 1 < lines.length ? starts[b + 1] : starts[b] + lines[b].length;
  const from = b + 1 < lines.length || a === 0 ? starts[a] : starts[a] - 1; // last thing in the note: take the line break before it
  return { from: Math.max(0, from), to, empty };
}

const DASHES = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
/** The table a line belongs to, from its head to its last row, written any way Markdown allows ("a | b" too). */
export function tableAt(doc: Text, line: number): { from: number; to: number } | null {
  const text = (n: number) => (n >= 1 && n <= doc.lines ? doc.line(n).text : ""), dashes = (n: number) => /\|/.test(text(n)) && DASHES.test(text(n)) && /\|/.test(text(n - 1));
  let d = dashes(line + 1) ? line + 1 : line;
  while (d > 1 && !dashes(d) && text(d).trim()) d--;
  if (!dashes(d)) return null;
  let end = d;
  while (text(end + 1).trim()) end++;
  return { from: doc.line(d - 1).from, to: doc.line(end).to };
}

/**
 * Selected text that begins, ends or stops at the edge of a table, for a request about it where Obsidian draws tables:
 * the whole table, and the line break after it. Its place is then the line below: at the very end of a table Obsidian
 * moves the cursor into the last cell, where nothing of ours can show. The head row alone, or part of a row, takes the whole table too (selected from the line above it, 12-25).
 */
export function wholeTables(doc: Text, r: { from: number; to: number }): { from: number; to: number } {
  const a = doc.lineAt(r.from), b = doc.lineAt(r.to);
  const first = tableAt(doc, a.number), last = tableAt(doc, r.to > b.from ? b.number : b.number - 1); // up to a row's start: the row before it is the last one
  return { from: first && r.from < first.to ? Math.min(r.from, first.from) : r.from, to: last ? Math.min(Math.max(last.to + 1, r.to), doc.length) : r.to };
}
/** A table stands in this text. */
export const hasTable = (text: string) => /\|/.test(text) && text.split("\n").some((l, i, all) => i > 0 && /\|/.test(l) && DASHES.test(l) && /\|/.test(all[i - 1]));
/** The text ends inside a table: a cursor right after it would be moved by Obsidian into the table's last cell. */
export const endsInTable = (text: string) => !text.endsWith("\n") && /\|/.test(text.slice(text.lastIndexOf("\n") + 1)) && hasTable(text.slice(text.lastIndexOf("\n\n") + 1));
/** New words for a selection that took the line break after a table along: the break stays. */
export const keepBreak = (was: string, now: string) => (/\|[ \t]*\n$/.test(was) && !now.endsWith("\n") ? now + "\n" : now);

/** A row without the spaces and dashes that only line its columns up. */
const rowShape = (l: string) => (/\|/.test(l) ? "|" + l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim().replace(/^(:?)-+(:?)$/, "$1-$2")).join("|") : l);
/** The same text, its tables only lined up anew (Obsidian does that by itself, also while AI is still writing). */
export const linedUp = (a: string, b: string) => {
  const x = a.split("\n"), y = b.split("\n");
  return x.length === y.length && x.every((l, i) => l === y[i] || rowShape(l) === rowShape(y[i]));
};

/** The line breaks an answer needs around it when it takes the place of [from, to) (core/block-gap.ts). */
export function gapAt(doc: Text, from: number, to: number, words: string): { lead: string; tail: string } {
  const a = doc.lineAt(from), b = doc.lineAt(to);
  return blockGap(words, { before: a.text.slice(0, from - a.from), after: b.text.slice(to - b.from), prev: a.number > 1 ? doc.line(a.number - 1).text : null, next: b.number < doc.lines ? doc.line(b.number + 1).text : null });
}

/** The part of [from, to) without the line breaks at its ends: what was put in, without the ones added around it. */
export function inBreaks(doc: Text, from: number, to: number): [number, number] {
  const text = doc.sliceString(from, to), lead = /^\n*/.exec(text)![0].length;
  return lead === text.length ? [from, to] : [from + lead, to - /\n*$/.exec(text)![0].length];
}
