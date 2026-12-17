// What is sent to AI for a ";;" (quick) or ";;;" (deep) request. Each kind has its own short prompt and carries only
// what it needs: a quick request the last lines of the note (and only when it leans on them), a deep one the note
// around it, a change to an answer just that answer, a change to selected text just the selection.
// Every answer must be text that can go straight into the note: no chat around it. Part of the context layer
// (what goes along with a request); no Obsidian, no editor here.
import type { Where } from "./where";

/** How much of the note goes with a quick request that leans on it, and with a deep one (characters). */
export const QUICK_BEFORE = 1500, QUICK_AFTER = 300;
export const DEEP_BEFORE = 9000, DEEP_AFTER = 3000;

const ONLY = `No greeting, no "Here is…", no closing remarks, no code fence around the whole answer.`;
const FORMULAS = "Formulas: $...$ in a sentence, $$...$$ on their own line (aligned for several steps).";
/**
 * Said with every request: the subject comes from the note, not from guesses; a gap is shown, never filled in; and
 * nothing is claimed about what was not sent.
 */
const HONEST = `Tell the subject and the level from the note itself. If something the answer needs is not in the note or the request (a number, a name, a source), do not make it up: leave a short placeholder such as [value?] and go on. Only this text was sent: never say you saw a picture, an attachment or a file that is not attached.
If the request cannot be answered at all without something only the user knows, reply with only <ask>one short question</ask> (in the language of the request) instead of an answer. Otherwise never ask questions back.`;

/** AI asked back instead of answering: the question (null = it answered). Only a reply that is a question as a whole. */
export function askedBack(reply: string): string | null {
  const m = /^\s*<ask>([\s\S]*?)(?:<\/ask>)?\s*$/i.exec(reply);
  return m && m[1].trim() ? m[1].trim() : null;
}
const own = (rules: string[], styleNote: string) =>
  "\n" + HONEST + (styleNote ? "\n" + styleNote : "") + (rules.length ? "\nThe user's own rules:\n" + rules.map(r => "- " + r).join("\n") : "");

/** Does the request lean on the text around it? Then it is worked out from it each time and never kept. */
export function needsContext(request: string): boolean {
  return /上式|上面|上一|前面|前文|刚才|这个式|这个公式|该式|此式|上述|下式|左边|右边|这段|这一段|本段|这句|这篇|本文|全文|续写|接着写|继续写|往下写|总结|概括|摘要|归纳|润色|翻译|译成|改写|扩写|缩写|above|previous|preceding|this (formula|equation|expression|paragraph|sentence|text|note|section)|that (formula|equation)|the last|\bit\b|continue|go on|summar|polish|proofread|translat|rewrite|rephrase/i.test(request);
}

/**
 * A quick request (";;"): AI writes it for you. A structure (formula, table, list, diagram) or words (continue,
 * translate, polish, a short summary). The last lines of the note go along only when the request leans on them.
 */
export function askPrompt(request: string, before: string, inMath: boolean, rules: string[], styleNote = ""): string {
  // Text of the note handed back changed (translated, polished, rewritten) comes back whole: it is as long as it was
  const ctx = needsContext(request) ? `\nThe note so far (the request may refer to it, e.g. "the formula above", "this paragraph"). If the request is to translate, polish or rewrite a part of it, return that whole part, however long: "keep it short" is for new text only.\n${before.slice(-QUICK_BEFORE)}\n` : "";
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

/** One earlier round of the discussion a request belongs to (discuss/talks.ts). */
export interface Earlier { request: string; answer: string; taken: boolean; asked?: boolean }

/**
 * The discussion so far goes along with a request that continues it: what was asked and what came back, oldest
 * first. It stands right before the request, so a short one ("shorter", "the English version") reads as a follow-up.
 */
export function withEarlier(prompt: string, earlier: readonly Earlier[], seen = ""): string {
  const saw = seen ? `What you read earlier in the pictures of this discussion (they are not sent again; Read = plainly there, Inferred = concluded, [?] = unsure):\n"""${seen}"""` : "";
  if (!earlier.length) return saw ? beforeRequest(prompt, saw) : prompt;
  const rounds = earlier.map((r, i) => r.asked
    ? `[${i + 1}] Asked: ${r.request || "(go on writing)"}\nYou asked back: ${r.answer}`
    : `[${i + 1}] Asked: ${r.request || "(go on writing)"}\nAnswer${r.taken ? " (the user put it into the note)" : ""}:\n"""${r.answer}"""`).join("\n\n");
  return beforeRequest(prompt, `Earlier in this discussion (oldest first). The request below continues it: read it in the light of these rounds (a short request such as "shorter" or "in English" is about the last answer; after a question of yours it is the user's reply; "go on" / "继续" means continue the last answer from where it stopped, without repeating it). When it asks for an earlier answer in another form (translated, polished, reworded), return the whole of it, however long: "keep it short" is for new text only. Answer only the new request.\n${rounds}${saw ? "\n\n" + saw : ""}`);
}

/** Any block put right before the request (what the pictures are, for one). */
export const withBlock = (prompt: string, block: string) => (block ? beforeRequest(prompt, block) : prompt);

/** What the note is (identity.ts aboutText) goes along, right before the request ("" = nothing). */
export const withAbout = (prompt: string, about: string) => (about ? beforeRequest(prompt, about) : prompt);

/** A block put right before the request line of a prompt (at its end when it has none). */
function beforeRequest(prompt: string, block: string): string {
  const at = Math.max(prompt.lastIndexOf("\nRequest: "), prompt.lastIndexOf("\nChange asked for: "));
  const text = "\n\n" + block + "\n";
  return at < 0 ? prompt + text : prompt.slice(0, at) + text + prompt.slice(at);
}
