// Rows of a table as they come out of a PDF: no bars, only words and numbers one after the other, and the unit stands in
// the head above them or in front of them ("Tensile strength [MPa] 29.54 ± 0.35", "Sample (mg/L) (%)" over "A 12 3.5").
// "29.54 MPa" of an answer is right then, though those words stand nowhere together (trial of 12-28: 49 right numbers
// were called "not found"). Each number gets the unit its head gives it; where the head has several and it cannot be told
// which one is whose, it may have any of them, and that counts only for a row AI pointed at. Pure.
import type { Num } from "./numbers";
import { UNIT, unitOf } from "./units";

export interface RowNum extends Num { unit: string; /** One of several units its head has: which one cannot be told. */ maybe?: true }

const HEAD = new RegExp(`[(（\\[]\\s*(${UNIT})\\s*[)）\\]]`, "gu"), OWN = new RegExp(`(?:[,，/]\\s*)(${UNIT})\\s*$`, "u");
const VALUE = "[-−–<>≤≥~]?\\d+(?:[.,]\\d+)*", FIRST = new RegExp(`(?:^|\\s)(?=${VALUE}(?:[\\s;(±]|$))`, "u");
/** One value with what belongs to it: "29.54 ± 0.35", "12.5 × 9.4", "1.50 (0.80;2.90)". */
const GROUP = new RegExp(`${VALUE}(?:\\s*[±×]\\s*${VALUE})*(?:\\s*[(（][^()（）]*[)）])?`, "gu"), DIGITS = /\d+(?:,\d{3})*(?:\.\d+)?/g;
const CAPTION = /^\s*(?:T\s?A\s?B\s?L\s?E|Table|表)\s*[\dIVX]/i;
/** So far above a row its head is looked for. */
const UP = 26, LINE = 160;

/** Where the numbers of a row begin (-1 = this line is no row: words go on after its first number). */
function rowAt(line: string): number {
  if (line.length > LINE || /^\s*\|/.test(line)) return -1;
  const m = FIRST.exec(line);
  if (!m) return -1;
  const at = m.index + m[0].length;
  return /\p{L}{3}/u.test(line.slice(at)) ? -1 : at;
}
const unitsOf = (s: string) => [...s.matchAll(HEAD)].map(m => unitOf(m[1]));

/** The units of the nearest head above line `i`, in the order they are read. */
function above(lines: readonly string[], rows: readonly number[], i: number): string[] {
  let found: string[] = [];
  for (let j = i - 1; j >= 0 && j >= i - UP; j--) {
    if (rows[j] >= 0) { if (found.length) break; continue; }
    if (CAPTION.test(lines[j])) return found.length ? found : unitsOf(lines[j]);
    found = [...unitsOf(lines[j]), ...found];
  }
  return found;
}

/** The numbers of such rows, each with its unit. */
export function rowNumbers(text: string): RowNum[] {
  if (!/[(（[]\s*[^\s\d()（）[\]]/.test(text)) return [];
  const lines = text.split("\n"), rows = lines.map(rowAt), out: RowNum[] = [];
  let at = 0;
  lines.forEach((line, i) => {
    const start = rows[i];
    if (start >= 0) {
      const before = line.slice(0, start), own = unitsOf(before).pop() ?? (OWN.exec(before) ? unitOf(OWN.exec(before)![1]) : undefined);
      const groups = [...line.slice(start).matchAll(GROUP)], heads = own ? [] : groups.length > 1 || start === 0 ? above(lines, rows, i) : [], all = [...new Set(heads)];
      groups.forEach((g, k) => {
        const units = own ? [own] : heads.length === groups.length ? [heads[k]] : all;
        for (const d of g[0].matchAll(DIGITS)) {
          const from = at + start + g.index + d.index, less = /[-−–]$/.test(g[0].slice(0, d.index)) && !/\d\s*[-−–]$/.test(g[0].slice(0, d.index)), digits = d[0].replace(/,/g, "");
          for (const unit of units) out.push({ from: less ? from - 1 : from, to: from + d[0].length, text: (less ? "−" : "") + d[0], value: Number(digits) * (less ? -1 : 1), step: 10 ** -(digits.split(".")[1]?.length ?? 0), unit, ...(units.length > 1 || /×/.test(g[0]) ? { maybe: true as const } : {}) });
        }
      });
    }
    at += line.length + 1;
  });
  return out;
}

/** Where the head of the row at `at` stands: the lines between it (and the rows right above it) and the caption or the rows before. null = this is no row, or it has no head. */
export function headAbove(text: string, at: number): { from: number; to: number } | null {
  const start = text.lastIndexOf("\n", at - 1) + 1, end = text.indexOf("\n", at);
  if (rowAt(text.slice(start, end < 0 ? text.length : end)) < 0) return null;
  let from = start, to = -1;
  for (let i = 0, e = start - 1; i < UP && e >= 0; i++) {
    const b = text.lastIndexOf("\n", e - 1) + 1, line = text.slice(b, e), row = rowAt(line) >= 0 && !/\p{L}{3}|\b(?:h|min|s|d)\b/u.test(line.slice(rowAt(line)));
    if (CAPTION.test(line) || line.length > LINE || (row && to >= 0)) break;
    if (!row) { if (to < 0) to = e; from = b; }
    e = b - 1;
  }
  return to < 0 ? null : { from, to };
}
