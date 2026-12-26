// Which typed signs make the request-box trigger, and where a request box may open (pure rules, no editor).
import type { EditorState, Text } from "@codemirror/state";
import { contextAt } from "../core";

/** Signs that make up the trigger: for ";;" both widths, mixed; for your own trigger, its own signs. */
export function signsOf(trigger: string): (c: string) => boolean {
  if (!trigger || trigger === ";;") return c => c === ";" || c === "；";
  return c => trigger.includes(c);
}

/**
 * Read the end of `text` (what was typed just now, `typedLen` chars of it by keys): the trigger there, or null.
 * deep = three of the default signs, or your trigger followed by its last sign once more.
 */
export function triggerAtEnd(text: string, typedLen: number, trigger: string): { len: number; deep: boolean } | null {
  const t = trigger || ";;";
  if (t === ";;") {
    const m = /[;；]+$/.exec(text);
    if (!m || m[0].length < 2) return null;
    const len = Math.min(3, m[0].length);
    // every sign taken must have been typed just now (a pasted or old ";" stays where it is)
    if (len > typedLen) return null;
    return { len, deep: len === 3 };
  }
  const deepT = t + t.charAt(t.length - 1);
  if (text.endsWith(deepT) && deepT.length <= typedLen) return { len: deepT.length, deep: true };
  if (text.endsWith(t) && t.length <= typedLen) return { len: t.length, deep: false };
  return null;
}

/** Does `text` (up to the cursor) end in the first sign of the trigger, alone, where one more would open the box? */
export function loneSign(text: string, trigger: string): boolean {
  const t = trigger || ";;", sign = signsOf(t), c = text.slice(-1);
  return t.length > 1 && !!c && (t === ";;" ? sign(c) : c === t.charAt(0)) && !sign(text.slice(-2, -1));
}

/** Is `pos` in the properties block at the top of the note? */
function inProps(doc: Text, pos: number): boolean {
  if (doc.lines < 2 || doc.line(1).text !== "---") return false;
  for (let i = 2; i <= Math.min(doc.lines, 400); i++) {
    const l = doc.line(i);
    if (l.text === "---" || l.text === "...") return pos <= l.to;
  }
  return true;
}

/** The place rules: running text only (not code, formulas, the properties block, an address, a path, `code`). */
export function placeAllows(state: EditorState, pos: number): boolean {
  const zone = contextAt(state.doc, pos).zone;
  if (zone !== "text") return false;
  if (inProps(state.doc, pos)) return false;
  const line = state.doc.lineAt(pos), before = line.text.slice(0, pos - line.from);
  if (/[:/\\]$/.test(before)) return false;
  if (/(?:^|\s)(?:[a-z][\w+.-]*:\/\/|www\.)\S*$/i.test(before)) return false;
  if ((before.match(/`/g)?.length ?? 0) % 2 === 1) return false;
  return true;
}
