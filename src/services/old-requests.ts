// Request lines left in notes by versions before 0.5.3 (";;request", ";;;question"). From 0.5.3 on a request is
// written only in the request box, so these are never made any more; the ones already there stay until you remove
// them yourself (command "Tidy up old request lines": a list first, then one step that one undo takes back; a line
// that carries a discussion becomes a discussion at the same place, services/old-lines.ts).
// Never touched: code blocks, `code`, the properties block, addresses and paths, table rows.
import type { Text } from "@codemirror/state";
import { contextAt } from "../core";
import { bodyStart } from "../context/identity";
import { askedOn } from "./ask";

export interface OldRequest {
  /** Line number (from 1). */
  line: number;
  /** What would be removed: [cutFrom, cutTo) (the whole line with its line break when nothing else is on it). */
  cutFrom: number;
  cutTo: number;
  /** The request as written after the signs, and whether it was a ";;;" one. */
  request: string;
  deep: boolean;
  /** Text on the same line before the request (stays). */
  before: string;
  /** The signs alone ([signFrom, signTo): ";;;" and the spaces after it): taking only them leaves the question as text. */
  signFrom: number;
  signTo: number;
  /**
   * Maybe not a request at all (user 12-20: then it stays as it is unless you say otherwise): it follows other text on
   * its line, or stands in a quote or callout (often an example of the syntax).
   */
  unsure: boolean;
}

/** Every old request line of the note, top to bottom. */
export function findOldRequests(doc: Text, trigger: string): OldRequest[] {
  const out: OldRequest[] = [];
  const start = bodyStart(doc);
  for (let n = 1; n <= doc.lines; n++) {
    const l = doc.line(n);
    if (l.to <= start || l.text.trimStart().startsWith("|")) continue;
    if ((trigger || ";;") === ";;" ? !/[;；]{2}/.test(l.text) : !l.text.includes(trigger)) continue;
    const a = askedOn(l.text, trigger);
    if (!a) continue;
    const zone = contextAt(doc, l.from + a.start).zone;
    if (zone !== "text") continue; // never in formulas (or code, properties: not text either)
    const before = l.text.slice(0, a.start);
    const whole = !before.trim();
    // a line alone between two blank lines takes one of them along (no double gap left behind)
    const gap = whole && n > 1 && n < doc.lines && !doc.line(n - 1).text.trim() && !doc.line(n + 1).text.trim();
    const cutFrom = whole ? (gap ? doc.line(n - 1).from : l.from) : l.from + before.trimEnd().length;
    const cutTo = whole ? (n < doc.lines ? l.to + 1 : l.to) : l.to;
    // a last line removed whole takes the line break before it instead (no empty line left at the end)
    const signTo = l.from + l.text.indexOf(a.request, a.start);
    const unsure = !whole || /^\s*>/.test(l.text);
    out.push({ line: n, cutFrom: whole && n === doc.lines && n > 1 ? l.from - 1 : cutFrom, cutTo, request: a.request, deep: !!a.deep, before: before.trim(), signFrom: l.from + a.start, signTo, unsure });
  }
  return out;
}

/** What is done with one: taken out with its line ("cut"), or only its signs go and the question stays as text ("strip"). */
export type OldFix = "cut" | "strip";
/** The changes for the chosen ones (one transaction, so one undo gives all of them back). */
export function cutsOf(list: readonly OldRequest[], fix: (r: OldRequest) => OldFix = () => "cut"): { from: number; to: number }[] {
  return list.map(r => (fix(r) === "strip" ? { from: r.signFrom, to: r.signTo } : { from: r.cutFrom, to: r.cutTo }));
}
