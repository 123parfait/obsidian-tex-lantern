// What is sent to AI for a ";;" (quick) or ";;;" (deep) request. Each kind has its own short prompt and carries only
// what it needs: a quick request the last lines of the note (and only when it leans on them), a deep one the note
// around it, a change to an answer just that answer, a change to selected text just the selection.
// Every answer must be text that can go straight into the note: no chat around it. No Obsidian here.
import type { Where } from "./selection-rewrite";

/** How much of the note goes with a quick request that leans on it, and with a deep one (characters). */
export const QUICK_BEFORE = 1500, QUICK_AFTER = 300;
export const DEEP_BEFORE = 9000, DEEP_AFTER = 3000;

const ONLY = `No greeting, no "Here is…", no closing remarks, no questions back, no code fence around the whole answer.`;
const FORMULAS = "Formulas: $...$ in a sentence, $$...$$ on their own line (aligned for several steps).";
const own = (rules: string[], styleNote: string) =>
  (styleNote ? "\n" + styleNote : "") + (rules.length ? "\nThe user's own rules:\n" + rules.map(r => "- " + r).join("\n") : "");

/** Does the request lean on the text around it? Then it is worked out from it each time and never kept. */
export function needsContext(request: string): boolean {
  return /上式|上面|上一|前面|前文|刚才|这个式|这个公式|该式|此式|上述|下式|左边|右边|这段|这一段|本段|这句|这篇|本文|全文|续写|接着写|继续写|往下写|总结|概括|摘要|归纳|润色|翻译|译成|改写|扩写|缩写|above|previous|preceding|this (formula|equation|expression|paragraph|sentence|text|note|section)|that (formula|equation)|the last|\bit\b|continue|go on|summar|polish|proofread|translat|rewrite|rephrase/i.test(request);
}

/**
 * A quick request (";;"): AI writes it for you. A structure (formula, table, list, diagram) or words (continue,
 * translate, polish, a short summary). The last lines of the note go along only when the request leans on them.
 */
export function askPrompt(request: string, before: string, inMath: boolean, rules: string[], styleNote = ""): string {
  const ctx = needsContext(request) ? `\nThe note so far (the request may refer to it, e.g. "the formula above", "this paragraph"):\n${before.slice(-QUICK_BEFORE)}\n` : "";
  return `You help write a note in Obsidian (Markdown + LaTeX). The user typed a short request where the cursor is; reply with the text that takes its place in the note.
It may ask for a structure (a formula, a derivation, a table, a list, to-dos, a plan, a Mermaid diagram in a \`\`\`mermaid block, a callout) or for words (continue the text, translate, polish, a short summary, a short explanation). Do exactly what is asked and keep it short: one formula, one table, one list or one short paragraph (about 150 words, or 300 Chinese characters), unless the request itself asks for more. Write in the language of the request unless it asks for another.
${FORMULAS}
Reply with ONLY that text. ${ONLY}${inMath ? " The cursor is INSIDE a formula: answer with LaTeX only, no $ signs." : ""}${own(rules, styleNote)}${ctx}
Request: ${request}`;
}

/** ";;" with nothing after it, then Tab: go on from what is written. Only the last lines of the note go along. */
export function continuePrompt(before: string, after: string, rules: string[], styleNote = ""): string {
  return `You help write a note in Obsidian (Markdown + LaTeX). Go on writing at the place marked ⟨HERE⟩: what comes next, in the note's own language, voice, symbols and layout. If the text before ⟨HERE⟩ stops in the middle of a sentence, a list or a derivation, finish that first. Write a few sentences at most (or the next list item, or the next step): not a whole essay, and nothing the note already says.
${FORMULAS}
Reply with ONLY the text that goes in at ⟨HERE⟩. ${ONLY}${own(rules, styleNote)}

The note:
"""${before.slice(-QUICK_BEFORE)}⟨HERE⟩${after.slice(0, QUICK_AFTER)}"""`;
}

/**
 * A deep request (";;;"): AI thinks it through. The note around the request goes with it (deep work is about what
 * you are writing), with the place marked. before / after = the note's text on either side of the request.
 */
export function deepPrompt(request: string, before: string, after: string, inMath: boolean, rules: string[], styleNote = ""): string {
  return `The user is writing a note in Obsidian (Markdown + LaTeX) and asks for careful work at the place marked ⟨HERE⟩: a rigorous derivation, a proof, a worked solution, an analysis, a comparison, whatever the request needs.
Think it through and check every step before you answer. Then reply with ONLY the text that goes into the note at ⟨HERE⟩ (it takes the place of the request).
Write in the language of the request. Formulas: $...$ in a sentence, $$...$$ on their own lines (aligned for a derivation with several steps). Use the note's own symbols and names.
${ONLY}${inMath ? " ⟨HERE⟩ is INSIDE a formula: answer with LaTeX only, no $ signs." : ""}${own(rules, styleNote)}

The note:
"""${before.slice(-DEEP_BEFORE)}⟨HERE⟩${after.slice(0, DEEP_AFTER)}"""

Request: ${request}`;
}

/** What a change to an answer, or to selected text, is built from. */
export interface ChangeAsk {
  request: string;
  /** The text to change: the answer as it stands now, or the selected text. */
  text: string;
  /** ";;;": think it through; the note around goes along (before / after). */
  deep: boolean;
  /** The text stands inside a formula. */
  math: boolean;
  before?: string;
  after?: string;
}

const around = (a: ChangeAsk, mark: string) => a.deep && (a.before || a.after)
  ? `\n\nThe note it belongs to (it goes at ${mark}):\n"""${(a.before ?? "").slice(-DEEP_BEFORE)}${mark}${(a.after ?? "").slice(0, DEEP_AFTER)}"""` : "";

/**
 * ";;request" typed on an answer: the next version of it. Only the version on screen goes along (not the earlier
 * ones, not the requests before), so a long back-and-forth never grows.
 */
export function revisePrompt(a: ChangeAsk, rules: string[], styleNote = ""): string {
  return `The user asked for a piece of text for their note in Obsidian (Markdown + LaTeX) and got the version below. Now they ask for a change to it.${a.deep ? " Think it through and check every step before you answer." : ""}
Reply with the new version in full: it takes the place of the version below, so keep everything the request does not ask to change. ${FORMULAS}
Reply with ONLY that text. ${ONLY}${a.math ? " It stands INSIDE a formula: LaTeX only, no $ signs." : ""}${own(rules, styleNote)}

The version now:
"""${a.text}"""${around(a, "⟨HERE⟩")}

Change asked for: ${a.request}`;
}

const WHERE: Record<Where, string> = {
  text: "",
  math: " It stands INSIDE a LaTeX formula: answer with LaTeX only, no $ signs.",
  list: " It is part of a Markdown list: keep it a valid list.",
  table: " It is part of a Markdown table: keep valid table rows (| cells |).",
  quote: " It is inside a quote (its lines start with >).",
};

/**
 * Selected text + ";;request": change the selection as asked. Only the selection goes along (a deep request also
 * takes the note around it). The answer takes the place of the selection, nothing else is touched.
 */
export function rewritePrompt(a: ChangeAsk, where: Where, rules: string[], styleNote = ""): string {
  return `The user selected a piece of their note in Obsidian (Markdown + LaTeX) and asks you to change it (translate it, polish it, shorten it, turn it into a table or a formula, correct it: whatever the request says).${a.deep ? " Think it through and check every step before you answer." : ""}
Reply with ONLY the new text that takes the place of the selected text: keep what the request does not ask to change, and add nothing around it.${WHERE[where]} ${FORMULAS}
${ONLY}${own(rules, styleNote)}

The selected text:
"""${a.text}"""${around(a, "⟨SELECTED TEXT⟩")}

Request: ${a.request}`;
}
