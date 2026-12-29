// A Markdown table as cells, and AI's new version of one merged into yours (0.5.5 灯笺: 选哪里，AI 就只改哪里).
// AI answers with the whole table, but what goes into the note is built here, from YOUR table: a cell that did not
// change keeps its very characters, and cells you did not pick are never touched, whatever AI did to them.
// No editor here: offsets are into the text that comes out.
import type { TableHands } from "./hand-changes";

/** The cells picked (rows and columns, both ends in; row 0 = the header). Left out = the whole table. */
export interface CellBox { r0: number; r1: number; c0: number; c1: number }

export interface Table {
  /** The header and the rows below it, each cell as written (without the spaces around it). */
  grid: string[][];
  /** The "| --- | :-: |" line, cell by cell. */
  sep: string[];
  /** The lines as written: header, separator, rows. */
  lines: string[];
  /** Where it stands in the text it was found in. */
  from: number; to: number;
}

export type CellState = "same" | "new" | "changed";
export interface MergedCell { text: string; state: CellState; was?: string }
export interface Merged {
  grid: MergedCell[][];
  text: string;
  /** Where the cells AI wrote stand in `text`. */
  parts: [number, number][];
  /** What changed: new and lost columns / rows by name, and how many cells of yours changed. */
  /** Your own rows or columns stand in another order. */
  moved: boolean;
  addedCols: string[]; addedRows: string[]; lostCols: string[]; lostRows: string[]; changed: number;
  /** AI also changed cells you did not pick: left as yours. */
  kept: number;
  /** What you changed by hand and AI wrote as it was before: left as yours (cells; rows and columns by name). */
  yours: number; stay: string[];
}

/** The cells of one table line ("\|" stays inside its cell). */
export function cellsOf(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  const s = line.trim();
  for (let i = s.startsWith("|") ? 1 : 0; i < s.length; i++) {
    if (s[i] === "\\" && i + 1 < s.length) { cur += s[i] + s[++i]; continue; }
    if (s[i] === "|") { out.push(cur.trim()); cur = ""; if (i === s.length - 1) return out; continue; }
    cur += s[i];
  }
  out.push(cur.trim());
  return out;
}
const isSep = (line: string) => line.includes("-") && line.includes("|") && cellsOf(line).every(c => /^:?-+:?$/.test(c));
const isRow = (line: string) => line.includes("|") && !!line.trim();

/** The first table in a text; null = there is none. */
export function findTable(text: string): Table | null {
  const lines = text.split("\n");
  let at = 0;
  for (let i = 0; i + 1 < lines.length; at += lines[i].length + 1, i++) {
    if (!isRow(lines[i]) || !isSep(lines[i + 1])) continue;
    const head = cellsOf(lines[i]), sep = cellsOf(lines[i + 1]);
    if (head.length !== sep.length) continue;
    let end = i + 2;
    while (end < lines.length && isRow(lines[end])) end++;
    const own = lines.slice(i, end);
    const fit = (r: string[]) => head.map((_, k) => r[k] ?? "");
    return { grid: [head, ...own.slice(2).map(l => fit(cellsOf(l)))], sep, lines: own, from: at, to: at + own.join("\n").length };
  }
  return null;
}

/** The text is one table and nothing else. */
export function wholeTable(text: string): Table | null {
  const t = findTable(text);
  return t && !text.slice(0, t.from).trim() && !text.slice(t.to).trim() ? t : null;
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const same = (a: string, b: string) => norm(a) === norm(b);

/** For each new line (column or row) the old one it is, or -1. `tests`: the surest way to tell first. */
function match(nOld: number, nNew: number, tests: ((o: number, n: number) => boolean)[], alone: (o: number) => boolean): number[] {
  const of = new Array<number>(nNew).fill(-1), used = new Set<number>();
  for (const is of tests) for (let n = 0; n < nNew; n++) {
    if (of[n] >= 0) continue;
    for (let o = 0; o < nOld; o++) if (!used.has(o) && is(o, n)) { of[n] = o; used.add(o); break; }
  }
  // as many left on both sides: the same ones, written over
  const left = [...Array(nOld).keys()].filter(o => !used.has(o) && !alone(o)), open = of.flatMap((o, n) => (o < 0 ? [n] : []));
  if (left.length === open.length) open.forEach((n, i) => { of[n] = left[i]; });
  return of;
}

/** One line of the outcome: which old one and which new one it is (-1 = none). */
interface Slot { o: number; n: number }
/** Whole table picked: AI's order. Some cells picked: your order, new ones after the neighbour AI put them behind. */
function slots(of: number[], nOld: number, mayLose: ((o: number) => boolean) | null, stays: (o: number) => boolean): { list: Slot[]; lost: number[] } {
  const missing = [...Array(nOld).keys()].filter(o => !of.includes(o));
  if (!mayLose) {
    const list: Slot[] = of.map((o, n) => ({ o, n }));
    for (const o of missing.filter(stays)) list.splice(list.findIndex(s => s.o === o - 1) + 1 || (o ? list.length : 0), 0, { o, n: -1 }); // right after its neighbour
    return { list, lost: missing.filter(o => !stays(o)) };
  }
  const lost = missing.filter(mayLose);
  const list: Slot[] = [...Array(nOld).keys()].filter(o => !lost.includes(o)).map(o => ({ o, n: of.indexOf(o) }));
  let after = -1;
  of.forEach((o, n) => {
    if (o >= 0) { after = list.findIndex(s => s.o === o); return; }
    list.splice(++after, 0, { o: -1, n });
  });
  return { list, lost };
}

/** AI's table without the rows and columns you took out by hand and nobody asked for again. */
function withoutGone(a: string[][], neu: Table, hand: TableHands | null | undefined): { b: string[][]; sep: string[]; stay: string[] } {
  const has = (l: string[], x: string) => l.some(y => same(x, y)), keys = a.slice(1).map(r => r[0]);
  const cols = neu.grid[0].flatMap((h, c) => (c > 0 && hand?.gone("heads", h) && !has(a[0], h) ? [c] : [])), rows = neu.grid.flatMap((r, i) => (i > 0 && hand?.gone("keys", r[0]) && !has(keys, r[0]) ? [i] : []));
  const keep = <X>(l: X[], out: number[]) => l.filter((_, i) => !out.includes(i));
  return { b: keep(neu.grid, rows).map(r => keep(r, cols)), sep: keep(neu.sep, cols), stay: [...cols.map(c => neu.grid[0][c]), ...rows.map(r => neu.grid[r][0])] };
}

/** AI's table `neu` merged into yours (unchanged() says whether anything you allowed changed). hand = what you changed in it since AI wrote it. */
export function mergeTable(old: Table, neu: Table, box?: CellBox, hand?: TableHands | null): Merged {
  const a = old.grid, { b, sep, stay } = withoutGone(a, neu, hand), rowsBelow = Math.max(1, a.length - 1);
  const late = (of: "keys" | "heads", name: string) => !!hand?.late(of, name);
  // the header decides; a renamed column is told by its cells
  const alike = (o: number, n: number) => a.slice(1).filter((r, i) => r[o] !== "" && same(r[o], b[i + 1]?.[n] ?? "")).length / rowsBelow;
  const colOf = match(a[0].length, b[0].length, [(o, n) => same(a[0][o], b[0][n]) && (a[0][o] !== "" || o === n), (o, n) => alike(o, n) > 0.5], o => late("heads", a[0][o]));
  const common = colOf.flatMap((o, n) => (o < 0 ? [] : [[o, n]])), key = common.find(([o]) => o === 0) ?? common[0];
  const rowOf = match(a.length - 1, b.length - 1, [
    (o, n) => common.every(([c, d]) => same(a[o + 1][c], b[n + 1][d])),
    (o, n) => !!key && a[o + 1][key[0]] !== "" && same(a[o + 1][key[0]], b[n + 1][key[1]]),
  ], o => late("keys", a[o + 1][0]));
  const inBox = (r: number, c: number) => !box || (r >= box.r0 && r <= box.r1 && c >= box.c0 && c <= box.c1);
  const all = <X>(list: X[], is: (x: X, i: number) => boolean) => list.every(is);
  const cols = slots(colOf, a[0].length, box ? c => all(a, (_, r) => inBox(r, c)) : null, c => late("heads", a[0][c]));
  const below = slots(rowOf, a.length - 1, box ? r => all(a[0], (_, c) => inBox(r + 1, c)) : null, r => late("keys", a[r + 1][0]));
  const rows: Slot[] = [{ o: 0, n: 0 }, ...below.list.map(s => ({ o: s.o < 0 ? -1 : s.o + 1, n: s.n < 0 ? -1 : s.n + 1 }))];
  let changed = 0, kept = 0, yours = 0;
  const byHand = (r: Slot, c: Slot, theirs: string, mine: string) => !!hand && (hand.cell(a[r.o][0], b[r.n][0], a[0][c.o], theirs, mine) || (r.o === 0 ? hand.name("heads", theirs, mine) : c.o === 0 && hand.name("keys", theirs, mine)));
  const grid = rows.map(r => cols.list.map((c): MergedCell => {
    const theirs = r.n < 0 || c.n < 0 ? null : b[r.n][c.n] ?? "";
    if (r.o < 0 || c.o < 0) return { text: theirs ?? "", state: "new" };
    const mine = a[r.o][c.o];
    if (theirs === null || same(theirs, mine)) return { text: mine, state: "same" };
    if (!inBox(r.o, c.o)) { kept++; return { text: mine, state: "same" }; }
    if (byHand(r, c, theirs, mine)) { yours++; return { text: mine, state: "same" }; }
    changed++;
    return { text: theirs, state: "changed", was: mine };
  }));
  const sepOf = (c: Slot) => (c.o >= 0 ? old.sep[c.o] : sep[c.n]) || "---";
  return {
    grid, changed, kept, yours, stay, moved: [cols.list, rows].some(l => l.map(s => s.o).filter(o => o >= 0).some((o, i, own) => i > 0 && o < own[i - 1])), ...write(old, grid, rows, cols.list, sepOf),
    addedCols: cols.list.filter(c => c.o < 0).map(c => b[0][c.n]), addedRows: rows.filter(r => r.o < 0).map(r => b[r.n][0]),
    lostCols: cols.lost.map(c => a[0][c]), lostRows: below.lost.map(r => a[r + 1][0]),
  };
}

/** The table written out: a line where nothing changed stays as you wrote it, new columns at the end are added to it. */
function write(old: Table, grid: MergedCell[][], rows: Slot[], cols: Slot[], sepOf: (c: Slot) => string): { text: string; parts: [number, number][] } {
  const n = old.grid[0].length, tail = cols.slice(n), grows = cols.slice(0, n).length === n && cols.slice(0, n).every((c, i) => c.o === i) && tail.every(c => c.o < 0);
  const parts: [number, number][] = [];
  let text = "";
  const line = (base: string | null, cells: { text: string; state: CellState }[]) => {
    if (text) text += "\n";
    let rest = cells;
    if (base !== null) { text += /(^|[^\\])\|\s*$/.test(base) ? base.trimEnd() : base.trimEnd() + " |"; rest = cells.slice(n); } else text += "|";
    for (const c of rest) {
      text += " ";
      if (c.state !== "same" && c.text) parts.push([text.length, text.length + c.text.length]);
      text += c.text + " |";
    }
  };
  /** Your own line, when it can stay (it has all its cells and none of them changed). */
  const own = (i: number, cells: { state: CellState }[]) => (grows && cells.slice(0, n).every(c => c.state === "same") && cellsOf(old.lines[i]).length === n ? old.lines[i] : null);
  rows.forEach((r, i) => {
    const base = r.o < 0 ? null : own(r.o === 0 ? 0 : r.o + 1, grid[i]);
    if (base !== null && !tail.length) text += (text ? "\n" : "") + base; else line(base, grid[i]);
    if (i > 0) return;
    const cells = cols.map(c => ({ text: sepOf(c), state: "same" as const })), sep = own(1, cells);
    if (sep !== null && !tail.length) text += "\n" + sep; else line(sep, cells);
  });
  return { text, parts };
}

/** Nothing would change. */
export const unchanged = (m: Merged) => !m.moved && !m.changed && !m.addedCols.length && !m.addedRows.length && !m.lostCols.length && !m.lostRows.length;

/** AI's answer about this text is a change of the one table it is (shown cell by cell). */
export const changesTable = (old: string, answer: string) => !!wholeTable(old) && !!findTable(answer);
