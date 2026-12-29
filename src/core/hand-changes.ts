// What you changed by hand in a table or a flowchart AI made (0.5.5, user 12-26: 尊重我手动修改的数据): told by comparing
// the versions of it, as AI wrote it and as it stood afterwards. AI's next version must not quietly bring an old cell
// or a box you deleted back: where it only repeats what was there before your change, yours stays, and that is said.
// Asked for by name ("把误差列加回来"), or to go back altogether, it is a change like any other. Pure.
import { type FlowHands, findFlow, readFlow, shownLabel } from "./flow";
import { findTable } from "./table";

/** One change of yours: how the thing stood before it and after. late = AI had not seen it (you changed it while AI was writing). */
export interface HandStep { was: string; is: string; late?: true }
export interface Hands { steps: readonly HandStep[]; asked: string }

const BACK = /改回|恢复|还原|撤回|退回|上一版|上个版本|之前那?版|原来的|原先的|最初的|第\s*\d+\s*[版轮]|\b(?:undo|restore|revert|go back|previous version|earlier version|the original)\b/i;
/** Is an earlier version asked for? */
export const asksBack = (asked: string) => BACK.test(asked);

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const MARK = /[A-Za-z]+|\d+(?:\.\d+)?/g;
/** Are these very words in what you ask ("5 号杯" is not in "15 号杯")? */
function says(asked: string, words: string): boolean {
  for (let i = asked.indexOf(words); i >= 0; i = asked.indexOf(words, i + 1)) if (!(/^\d/.test(words) && /[\d.]/.test(asked[i - 1] ?? "")) && !(/\d$/.test(words) && /\d/.test(asked[i + words.length] ?? ""))) return !!words;
  return false;
}
/** Is it named in what you ask now: its words, or two characters of them in a row (with its number or letter, where it has one: 「8 号杯」 is not 「5 号杯」)? */
export function named(asked: string, name: string): boolean {
  const n = norm(name), said = new Set(asked.match(MARK) ?? []);
  return !!n && (says(asked, n) || ((n.match(MARK) ?? []).every(m => said.has(m)) && (n.match(/[\u4e00-\u9fff]+/g) ?? []).some(run => [...run].some((c, i) => i > 0 && asked.includes(run[i - 1] + c)))));
}
/** The same value written another way (73 and 73.0): how it is written may change, that takes nothing of yours back. */
function sameValue(a: string, b: string): boolean {
  const N = /-?\d+(?:\.\d+)?/g, words = (s: string) => s.replace(N, "#").replace(/\s+/g, ""), nums = (s: string) => (s.match(N) ?? []).map(Number).join();
  return words(a) === words(b) && nums(a) === nums(b);
}

interface Seen { heads: string[]; keys: string[]; cell(row: string, col: string): string | undefined }
function seen(text: string): Seen | null {
  const g = findTable(text)?.grid;
  if (!g) return null;
  const once = (l: string[], x: string) => (l.indexOf(x) === l.lastIndexOf(x) ? l.indexOf(x) : -1), heads = g[0].map(norm), keys = g.slice(1).map(r => norm(r[0]));
  return { heads, keys, cell: (row, col) => { const r = once(keys, norm(row)), c = once(heads, norm(col)); return r < 0 || c < 0 ? undefined : g[r + 1][c]; } };
}

/**
 * It was `from` once, and that or a later change of yours made it `to`. asks = you name the old one in what you ask, so it
 * may come back; but not where you changed it after asking (late): then you had already decided.
 */
const ledTo = <S extends { late: boolean }>(steps: readonly S[], asks: boolean, from: (s: S) => boolean, to: (s: S) => boolean) => { const first = steps.findIndex(from); return first >= 0 && steps.slice(first).some(s => (s.late || !asks) && to(s)); };

export interface TableHands {
  /** You changed this cell from what AI writes there now: yours stays. rowNow / rowThen: its row as you and as AI call it. */
  cell(rowNow: string, rowThen: string, col: string, theirs: string, mine: string): boolean;
  /** You gave this row or column the name it has. */
  name(of: "keys" | "heads", theirs: string, mine: string): boolean;
  /** You took this row or column out. */
  gone(of: "keys" | "heads", name: string): boolean;
  /** You put it in while AI was writing. */
  late(of: "keys" | "heads", name: string): boolean;
}

export function tableHands(h: Hands | undefined): TableHands | null {
  const steps = (h?.steps ?? []).flatMap(s => { const was = seen(s.was), is = seen(s.is); return was && is ? [{ was, is, late: !!s.late }] : []; });
  if (!h || !steps.length) return null;
  const { asked } = h;
  return {
    cell: (now, then, col, theirs, mine) => !sameValue(theirs, mine) && ledTo(steps, says(asked, norm(theirs)), ({ was, is }) => {
      const a = was.cell(then, col) ?? was.cell(now, col), b = is.cell(now, col) ?? is.cell(then, col);
      return a !== undefined && b !== undefined && !sameValue(a, b) && norm(a) === norm(theirs);
    }, ({ is }) => norm(is.cell(now, col) ?? is.cell(then, col) ?? "\0") === norm(mine)),
    name: (of, theirs, mine) => ledTo(steps, says(asked, norm(theirs)), ({ was, is }) => was[of].includes(norm(theirs)) && !was[of].includes(norm(mine)) && !is[of].includes(norm(theirs)), ({ is }) => is[of].includes(norm(mine))),
    gone: (of, name) => !!norm(name) && ledTo(steps, named(asked, name), ({ was }) => was[of].includes(norm(name)), ({ is }) => !is[of].includes(norm(name))),
    late: (of, name) => steps.some(({ was, is, late }) => late && is[of].includes(norm(name)) && !was[of].includes(norm(name))),
  };
}

export function flowHands(h: Hands | undefined): FlowHands | null {
  const boxes = (text: string) => { const code = findFlow(text), f = code === null ? null : readFlow(code); return f && new Map([...f.nodes].map(([id, n]) => [id, shownLabel(n.label)])); };
  const steps = (h?.steps ?? []).flatMap(s => { const was = boxes(s.was), is = boxes(s.is); return was && is ? [{ was, is, late: !!s.late }] : []; });
  if (!h || !steps.length) return null;
  const has = (m: Map<string, string>, label: string) => [...m.values()].includes(label);
  return {
    gone: label => { const ids = steps.flatMap(({ was }) => [...was].filter(([, l]) => l === label).map(([id]) => id)); return ids.some(id => ledTo(steps, named(h.asked, label), ({ was }) => was.get(id) === label, ({ is }) => !is.has(id) && !has(is, label))); },
    words: (id, theirs, mine) => theirs !== mine && ledTo(steps, says(h.asked, theirs), ({ was, is }) => was.get(id) === theirs && is.get(id) !== theirs, ({ is }) => is.get(id) === mine),
    late: label => steps.some(({ was, is, late }) => late && has(is, label) && ![...is].some(([id, l]) => l === label && was.has(id))),
  };
}
