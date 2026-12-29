// What AI does when something it needs is not there: one order for every request that writes or answers (user 12-29;
// before, a gap in the text, a look into other notes, a question back and "not in the note" stood side by side, and AI
// took any of them). Never a placeholder inside a sentence (user 12-28, 「[仪器型号?]」): what is missing is named after the
// answer in a tag of its own, taken out here and said under the answer, never put into the note. No Obsidian here.
import { T } from "../i18n";

/** The order, for a prompt. */
export const MISSING = `If something the answer needs is not in what was sent (a number, a name, a source), never make it up. Take the first of these that fits:
1. Most of it can be written: write that, and leave what is missing out of the sentences, with no placeholder for it (in a table, leave that cell empty). Then name it on a last line of its own: <missing>what is missing, in a few words</missing>.
2. Nothing can be written without facts the user may have in other notes (records, results, numbers): reply with only <need>a few key words of what is missing</need>. Those notes are then looked for on the user's computer.
3. Nothing can be written without something only the user can say: reply with only <ask>one short question</ask>; when two or three answers are likely, offer them after the question, a few words each: <ask>question<option>first</option><option>second</option></ask>.
Write these in the language of the request. Otherwise never ask questions back.`;

const PAIR = /[ \t]*<missing>([\s\S]*?)<\/missing>[ \t]*/gi;
/** One that has begun and is not finished, or the first letters of one at the very end. */
const OPEN = /\n?[ \t]*<(?:missing>[\s\S]*|m(?:i(?:s(?:s(?:i(?:n(?:g)?)?)?)?)?)?)$/i;
/** Inside code it is the user's own text (a page of HTML, say), not ours. */
const outsideCode = (text: string, f: (part: string) => string) => text.split(/(^[ \t]*(?:```|~~~)[\s\S]*?^[ \t]*(?:```|~~~)[ \t]*$)/m).map((p, i) => (i % 2 ? p : f(p))).join("");

/** The answer without what it says is missing, and that ("" = nothing). */
export function splitMissing(raw: string): { answer: string; lacks: string } {
  if (!/<missing>/i.test(raw)) return { answer: raw, lacks: "" };
  const found: string[] = [], take = (_: string, words: string) => { const w = words.replace(/\s+/g, " ").trim(); if (w) found.push(w); return ""; };
  const answer = outsideCode(raw, p => p.replace(PAIR, take).replace(OPEN, all => { take("", all.replace(/^\s*<missing>/i, "")); return ""; }));
  return found.length ? { answer: answer.replace(/\n{3,}/g, "\n\n").trimEnd(), lacks: [...new Set(found)].join("；").slice(0, 200) } : { answer, lacks: "" };
}

/** Said of it, under the answer. */
export const lacksWords = (lacks: string) => T(`还缺：${lacks}`, `Missing: ${lacks}`);

/** The answer so far, while it is written: nothing of the tag is shown. */
export const hideMissing = (partial: string) => (partial.includes("<") ? outsideCode(partial, p => p.replace(PAIR, "").replace(OPEN, "")) : partial);
