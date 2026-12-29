// What is sent to AI for a ";;" (quick) or ";;;" (deep) request. Each kind has its own short prompt and carries only
// what it needs: a quick request the last lines of the note, a deep one the note
// around it, a change to an answer just that answer, a change to selected text just the selection.
// Every answer must be text that can go straight into the note: no chat around it. Part of the context layer
// (what goes along with a request); no Obsidian, no editor here.
import { type Earlier, leftOut, ownNumbers } from "./earlier";
export type { Earlier } from "./earlier";
import { MISSING } from "./missing";
import { onlyDrawing } from "../core/drawing";
import { flowBlock } from "../core/flow";
import { withOptions } from "./ask-options";
import { wholeTable } from "../core/table";
import type { Where } from "./where";
import { Attached, attachedBlock } from "./attached";
import { newTag, onlyNewRule } from "./only-text";

/** How much of the note goes with a quick request that leans on it, and with a deep one (characters). */
export const QUICK_BEFORE = 1500, QUICK_AFTER = 300;
export const DEEP_BEFORE = 9000, DEEP_AFTER = 3000;

const ONLY = `No greeting, no "Here is…", no closing remarks, no code fence and no tags around the whole answer.`;
const FORMULAS = "Formulas: $...$ in a sentence, $$...$$ on their own line (aligned for several steps).";
/** Said with every request: the subject comes from the note, not from guesses, and nothing is claimed about what was not sent. */
const HONEST = "Tell the subject and the level from the note, where one was sent. Only this text was sent: never say you saw a picture, an attachment or a file that is not attached.";

/** AI said what it lacks from the user's other notes (「笔记范围」, user 12-22): its key words (null = it did not). */
export function neededBack(reply: string): string | null {
  const m = /^\s*<need>([\s\S]*?)(?:<\/need>)?\s*$/i.exec(reply);
  return m && m[1].trim() ? m[1].trim().slice(0, 200) : null;
}

/** AI asked back instead of answering: the question (null = it answered). Only a reply that is a question as a whole. */
export function askedBack(reply: string): string | null {
  const m = /^\s*<ask>([\s\S]*?)(?:<\/ask>)?\s*$/i.exec(reply);
  return m && m[1].trim() ? withOptions(m[1].trim()) : null;
}
const own = (rules: string[], styleNote: string) =>
  "\n" + HONEST + "\n" + MISSING + (styleNote ? "\n" + styleNote : "") + (rules.length ? "\nThe user's own rules:\n" + rules.map(r => "- " + r).join("\n") : "");

/**
 * A quick request (";;"): AI writes it for you. A structure (formula, table, list, diagram) or words (continue,
 * translate, polish, a short summary). The last lines of the note always go along (user
 * 12-29): whether a request is about them cannot be told from its words, so AI tells it.
 */
export function askPrompt(request: string, before: string, inMath: boolean, rules: string[], styleNote = "", chosen?: { before: string; after: string }): string {
  // Text of the note handed back changed (translated, polished, rewritten) comes back whole: it is as long as it was
  const ctx = chosen ? (chosen.before || chosen.after ? `\nThe note around the request, to see what the request is about; ⟨HERE⟩ marks where your text goes. Where the request is about something else, leave the note aside: neither use nor mention it. If the request is to translate, polish or rewrite a part of it, return that whole part, however long: "keep it short" is for new text only.\n"""${chosen.before}⟨HERE⟩${chosen.after}"""\n` : "")
    : before.trim() ? `\nThe note right before the request (its last part, not the whole note), to see what the request is about, e.g. "these numbers", "the formula above", "its derivative". Where the request is about something else, leave it aside: neither use nor mention it. If the request is to translate, polish or rewrite a part of it, return that whole part, however long: "keep it short" is for new text only.\n"""${before.slice(-QUICK_BEFORE)}"""\n` : "";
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
 * Longer answers are read in a discussion box, where single sentences and blocks can be kept and put into the
 * note without the rest: the answer is asked for in a form that survives that.
 */
const PICKABLE = "The user may keep only some of your sentences or paragraphs: each must read well on its own (name the thing, no \"it\" or \"as above\" pointing back; a paragraph starts with its point), and a longer formula, a table or code gets a block of its own. Sections of a long text get Markdown headings (###), not numbered list items; an answer of a few paragraphs gets no heading at all. A table never goes inside a list item (it starts at the line start, with a blank line before and after).";
/** A question is answered first (user 12-29: the answer came last, under two big headings; then it was four paragraphs for two values, and one of them took back the one before). */
const FIRST = "A question is answered in the first sentence, with the value or name it asks for (or that the texts do not have it); then only what is needed to trust or use that answer, nothing twice. As long as the question is simple, so is the answer: a few sentences for a value or a yes or no, one paragraph for each thing that is asked; more only where the user asks for more. No sentence takes back another one: what limits a statement (a case, a range, a doubt) is said with it, in the same sentence.";
/** A picture is there when words do not do it, never to decorate. */
const DIAGRAM = " A Mermaid diagram (in a ```mermaid block) only when the request asks for one, or when a flow, a structure or an order cannot be made clear in a few sentences: at most one, small, and only with what the text says.";

/**
 * A deep request (";;;"): AI thinks it through. The note around the request goes with it (deep work is about what
 * you are writing), with the place marked. before / after = the note's text on either side of the request.
 */
export function deepPrompt(request: string, before: string, after: string, inMath: boolean, rules: string[], styleNote = ""): string {
  return `The user is writing a note in Obsidian (Markdown + LaTeX) and asks for careful work at the place marked ⟨HERE⟩: a rigorous derivation, a proof, a worked solution, an analysis, a comparison, whatever the request needs.
Reply with ONLY the text that goes into the note at ⟨HERE⟩ (it takes the place of the request).
Write in the language of the request. Formulas: $...$ in a sentence, $$...$$ on their own lines (aligned for a derivation with several steps). Use the note's own symbols and names.
${ONLY}${inMath ? " ⟨HERE⟩ is INSIDE a formula: answer with LaTeX only, no $ signs." : " " + FIRST + " " + PICKABLE + DIAGRAM}${own(rules, styleNote)}

The note:
"""${before.slice(-DEEP_BEFORE)}⟨HERE⟩${after.slice(0, DEEP_AFTER)}"""

Request: ${request}`;
}

/** AI changed "18 g" into "18 mg" when asked for mg (user test 12-27). */
const AMOUNTS = "Every quantity stays the same amount: when its unit changes, convert the number too (2 km becomes 2000 m, never 2 m), unless the request itself gives the new number or says that only the sign of the unit is wrong.";
/** …and "not as bitter" into "clearly less bitter", asked for a formal tone (user 12-29). */
const AS_MUCH = "The new text claims just what the old one claims: how far something goes, how sure it is, how often it was seen and whether it was noticed, tried or measured stay as they are, whatever tone or length is asked for, unless the request asks to change the claim itself. Where a finer word would say more or less than the user did, take the plainer one.";
/** What a change to selected text is built from. */
export interface ChangeAsk {
  request: string;
  /** The selected text to change. */
  text: string;
  /** What of a table or flowchart may change, in words. */
  part?: string;
  /** ";;;": think it through; the note around goes along (before / after). */
  deep: boolean;
  /** The text stands inside a formula. */
  math: boolean;
  before?: string;
  after?: string;
}

const around = (a: ChangeAsk, mark: string) => a.deep && (a.before || a.after)
  ? `\n\nThe note it belongs to (it goes at ${mark}):\n"""${(a.before ?? "").slice(-DEEP_BEFORE)}${mark}${(a.after ?? "").slice(0, DEEP_AFTER)}"""` : "";

/** What going on with a discussion is built from. */
export interface FollowAsk {
  request: string;
  /** ";;;": think it through; the note around the discussion goes along (before / after). */
  deep: boolean;
  /** The discussion stands inside a formula. */
  math: boolean;
  /** The selected text the discussion is about changing. */
  selected?: string;
  /** The part of the discussion you point at (an earlier answer on screen, a piece you quoted). */
  quote?: string;
  /** Notes and text files put on this one question. */
  files?: readonly Attached[];
  before?: string;
  after?: string;
  /** before / after are the part the user chose: sent as they are, not cut. */
  whole?: boolean;
  /** A discussion with no note at all (新的讨论 in a tab). */
  free?: boolean;
}

/**
 * Going on with a discussion (typed in its box, or ";;…" right after its request): one prompt whether the answer
 * before was put into the note or not. Its rounds so far go along (withEarlier); AI tells from them and from what
 * is said now whether a question is asked (answer only that) or a change (the new version in full).
 */
export function followPrompt(a: FollowAsk, rules: string[], styleNote = ""): string {
  const b = a.before ?? "", f = a.after ?? "", cut = (x: string, n: number, end: boolean) => (a.whole ? x : end ? x.slice(-n) : x.slice(0, n));
  const note = b || f ? `\n\nThe note (the discussion is about the place marked ⟨HERE⟩):\n"""${cut(b, a.deep ? DEEP_BEFORE : QUICK_BEFORE, true)}⟨HERE⟩${cut(f, a.deep ? DEEP_AFTER : QUICK_AFTER, false)}"""` : "";
  const who = a.free ? "The user is talking with you in Obsidian (Markdown + LaTeX); this discussion belongs to no note yet." : "The user is writing a note in Obsidian (Markdown + LaTeX) and goes on with a discussion they have with you about one place in it.";
  const sel = a.selected !== undefined ? `\n\nThe text the user selected in the note (the discussion is about changing it):\n"""${a.selected}"""\nFor a change to it, put the new version between <${newTag(a.selected)}> and </${newTag(a.selected)}> and write nothing else; it is in the language of the selected text unless they ask for another. ${AMOUNTS} ${AS_MUCH} An answer to a question has no such tags.` : "";
  const quote = a.quote ? `\n\nThe part of the discussion the user points at (what they say now is about it):\n"""${a.quote}"""` : "";
  return `${who} The rounds so far are below; the last line is what they say now.
Tell from the discussion and from what they say now which of the two they want:
- A question about an answer, or something more (why, how, what a step means, an example, a check, a comparison): answer only that, as briefly as it can be answered well. Do not repeat the earlier answer and do not rewrite it.
- A change to an earlier answer (shorter, longer, another language or form, a step corrected, "改成…", "换成…"): reply with the new version of that answer in full, keeping everything they did not ask to change.
When it is not clear which, answer the question and leave the earlier answer as it is.
Reply with ONLY text that can go into the note as it is. ${ONLY} ${FORMULAS}${a.math ? " The discussion stands INSIDE a formula: LaTeX only, no $ signs." : a.deep ? " " + FIRST + " " + PICKABLE + DIAGRAM : ""}${own(rules, styleNote)}${sel}${quote}${note}${attachedBlock(a.files)}

Request: ${a.request}`;
}

const WHERE: Record<Where, string> = {
  text: "",
  math: " It stands INSIDE a LaTeX formula: answer with LaTeX only, no $ signs.",
  list: " It is part of a Markdown list: keep it a valid list.",
  table: " It is part of a Markdown table: keep valid table rows (| cells |).",
  quote: " It is inside a quote (its lines start with >).",
};

/** Said with a whole table (0.5.5): it comes back whole, so what changed can be told cell by cell. */
const WHOLE_TABLE = " Answer with the whole table, every row and column of it, unless the request asks for something other than a table; copy the cells that need no change character for character, and keep the order of rows and columns unless asked to change it.";
/** Said with any other drawing in Mermaid code (a progress chart, a mind map…). */
const WHOLE_DRAWING = " It is a drawing in Mermaid code: answer with the whole ```mermaid block, of the same kind, unless the request asks for something else; copy every line that needs no change character for character.";
/** Said with a flowchart. */
const WHOLE_FLOW = " It is a Mermaid flowchart: answer with the whole ```mermaid block, unless the request asks for something else. Keep the id, words and shape of every box that needs no change, and its lines; give new boxes new ids.";

/**
 * Selected text + ";;request": change the selection as asked. Only the selection goes along (a deep request also
 * takes the note around it). The answer takes the place of the selection, nothing else is touched.
 */
export function rewritePrompt(a: ChangeAsk, where: Where, rules: string[], styleNote = ""): string {
  return `The user selected a piece of their note in Obsidian (Markdown + LaTeX) and asks you to change it (translate it, polish it, shorten it, turn it into a table or a formula, correct it: whatever the request says).
${onlyNewRule(a.text)} Keep what the request does not ask to change. ${AMOUNTS} ${AS_MUCH}${WHERE[where]}${wholeTable(a.text) ? WHOLE_TABLE + (a.part ? ` The user picked only ${a.part}: change only those (a new row or column they ask for is fine).` : "") : flowBlock(a.text) ? WHOLE_FLOW + (a.part ? ` The user picked only ${a.part}: change only those and what is between them (new boxes and arrows there are fine).` : "") : onlyDrawing(a.text)?.kind === "mermaid" ? WHOLE_DRAWING : ""} ${FORMULAS}${own(rules, styleNote)}

The selected text:
"""${a.text}"""${around(a, "⟨SELECTED TEXT⟩")}

Request: ${a.request}`;
}

/**
 * The discussion so far goes along with a request that continues it: what was asked and what came back, oldest
 * first. It stands right before the request, so a short one ("shorter", "the English version") reads as a follow-up.
 */
export function withEarlier(prompt: string, earlier: readonly Earlier[], seen = ""): string {
  const saw = seen ? `What you read earlier in the pictures of this discussion (they are not sent again; Read = plainly there, Inferred = concluded, [?] = unsure):\n"""${seen}"""` : "";
  if (!earlier.length) return saw ? beforeRequest(prompt, saw) : prompt;
  const no = (i: number) => earlier[i].n ?? i + 1;
  const rounds = earlier.map((r, i) => (r.gap ? `(${r.gap} ${r.gap === 1 ? "round" : "rounds"} between [${no(i - 1)}] and [${no(i)}] left out here)\n\n` : "") + `[${no(i)}] ${r.pin ? "(the user pinned this round: it holds for the whole discussion) " : ""}Asked: ${r.request || "(go on writing)"}\n` + (r.asked
    ? `You asked back: ${r.answer}` : `Answer${r.taken ? " (the user put it into the note)" : ""}:\n"""${r.answer}"""`)).join("\n\n");
  return beforeRequest(prompt, `Earlier in this discussion (oldest first). The request below continues it: read it in the light of these rounds (a short request such as "shorter" or "in English" is about the last answer; after a question of yours it is the user's reply; "go on" / "继续" means continue the last answer from where it stopped, without repeating it). When it asks for an earlier answer in another form (translated, polished, reworded), return the whole of it, however long: "keep it short" is for new text only. Where two rounds say different things, what the user said later counts. Answer only the new request.${leftOut(earlier)}${ownNumbers(earlier)}\n${rounds}${saw ? "\n\n" + saw : ""}`);
}

/** Any block put right before the request (what the pictures are, for one). */
export const withBlock = (prompt: string, block: string) => (block ? beforeRequest(prompt, block) : prompt);

/** What the note is (identity.ts aboutText) goes along, right before the request ("" = nothing). */
export const withAbout = (prompt: string, about: string) => (about ? beforeRequest(prompt, about) : prompt);

/** A block put right before the request line of a prompt (at its end when it has none). */
function beforeRequest(prompt: string, block: string): string {
  const at = prompt.lastIndexOf("\nRequest: ");
  const text = "\n\n" + block + "\n";
  return at < 0 ? prompt + text : prompt.slice(0, at) + text + prompt.slice(at);
}
