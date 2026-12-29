// The cells of the Markdown tables in a text, each with the unit the head of its column names ("温度（℃）"). Pure.
import { UNIT } from "./units";

const HEAD_UNIT = new RegExp(`(?:[(（/,，\\s]\\s*)(${UNIT})\\s*[)）]?$`, "u");
/** The cells of the tables in a text (not the head, not the first column), with the unit its head names ("萃取率（%）"). */
export function cellsOf(t: string): { from: number; text: string; unit?: string }[] {
  const out: { from: number; text: string; unit?: string }[] = [], lines = t.split("\n");
  let at = 0, units: (string | undefined)[] | null = null, blankHead = false;
  const row = (l: string) => {
    let i = l.indexOf("|") + 1;
    return l.slice(i).replace(/\|\s*$/, "").split("|").map(p => { const c = { text: p.trim(), from: i + p.length - p.trimStart().length }; i += p.length + 1; return c; });
  };
  const unitsIn = (l: string) => row(l).map(c => HEAD_UNIT.exec(c.text)?.[1]);
  lines.forEach((l, n) => {
    if (!/^\s*\|.*\|\s*$/.test(l)) units = null;
    else if (/^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(l)) { units = n ? unitsIn(lines[n - 1]) : []; blankHead = n > 0 && !/[^|\s]/.test(lines[n - 1]); }
    else if (units && blankHead) { units = unitsIn(l); blankHead = false; } // pasted from a spreadsheet: the real head is the first row under an empty one
    else if (units) { const heads = units; row(l).forEach((c, k) => { if (k) out.push({ from: at + c.from, text: c.text, ...(heads[k] ? { unit: heads[k] } : {}) }); }); }
    at += l.length + 1;
  });
  return out;
}
