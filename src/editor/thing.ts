// A thing in the note (0.5.5 灯笺): a table, a flowchart or a chart. Obsidian draws it in place of its text, so the
// lantern of its discussion stands beside it, not at a line end nobody sees, and tells how the thing came to be.
import type { Text } from "@codemirror/state";
import { T } from "../i18n";

export interface Thing { kind: "table" | "flow" | "chart" | "plan" | "map" | "drawing"; from: number; to: number }
/** One step of how a thing came to be: what you asked, or what AI changed in it. */
export interface ThingStep { at?: number; kind: "insert" | "rewrite"; request: string; /** What AI changed, in a few words. */ did?: string }

const row = (s: string) => /^\s*\|.*\|\s*$/.test(s), rule = (s: string) => /^\s*\|\s*:?-+/.test(s);
const opens = (s: string) => /^\s*```+\s*mermaid\b/.test(s), closes = (s: string) => /^\s*```+\s*$/.test(s);
const MOST = 400;

/** The table or drawing that line `n` is a line of. */
function thingOn(doc: Text, n: number): Thing | null {
  const at = (i: number) => doc.line(i).text;
  if (row(at(n))) {
    let a = n, b = n;
    while (a > 1 && n - a < MOST && row(at(a - 1))) a--;
    while (b < doc.lines && b - n < MOST && row(at(b + 1))) b++;
    return b > a && rule(at(a + 1)) ? { kind: "table", from: doc.line(a).from, to: doc.line(b).to } : null;
  }
  let a = n;
  while (a >= 1 && n - a < MOST && !opens(at(a))) { if (a < n && closes(at(a))) return null; a--; }
  if (a < 1 || !opens(at(a))) return null;
  for (let b = a + 1; b <= doc.lines && b - a < MOST; b++) if (closes(at(b))) {
    const first = doc.sliceString(doc.line(a).to + 1, doc.line(b).from).split("\n").map(l => l.trim()).find(l => l && !l.startsWith("%%")) ?? "";
    return { kind: /^(?:flowchart|graph)\b/.test(first) ? "flow" : /^xychart/.test(first) ? "chart" : /^gantt/.test(first) ? "plan" : /^mindmap/.test(first) ? "map" : "drawing", from: doc.line(a).from, to: doc.line(b).to };
  }
  return null;
}

/** Asked for every discussion on every key: kept as long as the note's text is the same. */
const known = new WeakMap<Text, Map<string, Thing | null>>();
/** The first thing that [from, to) has part of (null = only words). */
export function thingIn(doc: Text, from: number, to: number): Thing | null {
  if (from > doc.length || to > doc.length) return null;
  const key = `${from}-${to}`, here = known.get(doc) ?? new Map<string, Thing | null>();
  known.set(doc, here);
  let t = here.get(key);
  if (t !== undefined) return t;
  t = null;
  const last = doc.lineAt(to).number;
  for (let n = doc.lineAt(from).number; n <= last && !t; n++) {
    const s = doc.line(n).text;
    if (n > doc.lineAt(from).number && !row(s) && !opens(s)) continue; // inside: a thing starts here or not at all
    t = thingOn(doc, n);
  }
  here.set(key, t);
  return t;
}

/** The one table or drawing that [from, to) has part of (none, or several: null). */
export function oneThing(doc: Text, from: number, to: number): Thing | null {
  const t = thingIn(doc, from, to);
  return t && (t.to + 1 > to || !thingIn(doc, t.to + 1, to)) ? t : null;
}

/** A place to put the cursor that does not open the thing itself: the start of the line after it. */
export const afterThing = (doc: Text, t: Thing) => Math.min(t.to + 1, doc.length);

export function thingWord(k: Thing["kind"]): string {
  return k === "table" ? T("表格", "table") : k === "flow" ? T("流程图", "flowchart") : k === "chart" ? T("图表", "chart") : k === "plan" ? T("进度图", "progress chart") : k === "map" ? T("导图", "mind map") : T("图", "drawing");
}
