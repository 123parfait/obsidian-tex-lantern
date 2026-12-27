// What is sent to AI for a ";;" (quick) or ";;;" (deep) request. Each kind has its own short prompt and carries only
// what it needs: a quick request the last lines of the note (and only when it leans on them), a deep one the note
// around it, a change to an answer just that answer, a change to selected text just the selection.
// Every answer must be text that can go straight into the note: no chat around it. Part of the context layer
// (what goes along with a request); no Obsidian, no editor here.
import type { Where } from "./where";
import { Attached, attachedBlock } from "./attached";
import { newTag, onlyNewRule } from "./only-text";

/** How much of the note goes with a quick request that leans on it, and with a deep one (characters). */
export const QUICK_BEFORE = 1500, QUICK_AFTER = 300;
export const DEEP_BEFORE = 9000, DEEP_AFTER = 3000;

const ONLY = `No greeting, no "Here is…", no closing remarks, no code fence and no tags around the whole answer.`;
const FORMULAS = "Formulas: $...$ in a sentence, $$...$$ on their own line (aligned for several steps).";
/**
 * Said with every request: the subject comes from the note, not from guesses; a gap is shown, never filled in; and
 * nothing is claimed about what was not sent.
 */
const HONEST = `Tell the subject and the level from the note itself. If something the answer needs is not in the note or the request (a number, a name, a source), do not make it up: leave a short placeholder such as [value?] and go on. Only this text was sent: never say you saw a picture, an attachment or a file that is not attached.
If the answer needs facts the user wrote down in other notes (records, results, numbers) that were not sent, reply with only <need>a few key words of what is missing</need> (in the language of the request) instead of an answer: those notes are then looked for on the user's computer.`;
/** ";;;": a question back is part of thinking together. ";;": the text is to be written, a question only when there is nothing to write. */
const ASK_BACK = "\nIf the request cannot be answered at all without something only the user knows, reply with only <ask>one short question</ask> (in the language of the request) instead of an answer. Otherwise never ask questions back.";
const JUST_WRITE = "\nWrite it with what you have and never ask questions back. Only when not a single line can be written without something only the user knows, reply with only <ask>one short question</ask> (in the language of the request) instead.";

/** AI said what it lacks from the user's other notes (「会读」, user 12-22): its key words (null = it did not). */
export function neededBack(reply: string): string | null {
  const m = /^\s*<need>([\s\S]*?)(?:<\/need>)?\s*$/i.exec(reply);
  return m && m[1].trim() ? m[1].trim().slice(0, 200) : null;
}

/** AI asked back instead of answering: the question (null = it answered). Only a reply that is a question as a whole. */
export function askedBack(reply: string): string | null {
  const m = /^\s*<ask>([\s\S]*?)(?:<\/ask>)?\s*$/i.exec(reply);
  return m && m[1].trim() ? m[1].trim() : null;
}
const own = (rules: string[], styleNote: string, deep = false) =>
  "\n" + HONEST + (deep ? ASK_BACK : JUST_WRITE) + (styleNote ? "\n" + styleNote : "") + (rules.length ? "\nThe user's own rules:\n" + rules.map(r => "- " + r).join("\n") : "");

/** Does the request lean on the text around it? Then it is worked out from it each time and never kept. */
export function needsContext(request: string): boolean {
  return /上式|上面|上一|前面|前文|刚才|这个式|这个公式|该式|此式|上述|下式|左边|右边|这段|这一段|本段|这句|这篇|本文|全文|续写|接着写|继续写|往下写|总结|概括|摘要|归纳|润色|翻译|译成|改写|扩写|缩写|above|previous|preceding|this (formula|equation|expression|paragraph|sentence|text|note|section)|that (formula|equation)|the last|\bit\b|continue|go on|summar|polish|proofread|translat|rewrite|rephrase/i.test(request);
}

/**
 * A quick request (";;"): AI writes it for you. A structure (formula, table, list, diagram) or words (continue,
 * translate, polish, a short summary). The last lines of the note go along only when the request leans on them.
 */
export function askPrompt(request: string, before: string, inMath: boolean, rules: string[], styleNote = "", chosen?: { before: string; after: string }): string {
  // Text of the note handed back changed (translated, polished, rewritten) comes back whole: it is as long as it was
  const ctx = chosen ? (chosen.before || chosen.after ? `\nThe part of the note the user chose to send along (the request may refer to it); ⟨HERE⟩ marks where your text goes. If the request is to translate, polish or rewrite a part of it, return that whole part, however long: "keep it short" is for new text only.\n"""${chosen.before}⟨HERE⟩${chosen.after}"""\n` : "")
    : needsContext(request) ? `\nThe note so far (the request may refer to it, e.g. "the formula above", "this paragraph"). If the request is to translate, polish or rewrite a part of it, return that whole part, however long: "keep it short" is for new text only.\n${before.slice(-QUICK_BEFORE)}\n` : "";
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
const PICKABLE = "The user may keep only some of your sentences or paragraphs: each must read well on its own (name the thing, no \"it\" or \"as above\" pointing back; a paragraph starts with its point), and a longer formula, a table or code gets a block of its own. Sections get Markdown headings (###), not numbered list items; a table never goes inside a list item (it starts at the line start, with a blank line before and after).";
/** A picture is there when words do not do it, never to decorate. */
const DIAGRAM = " A Mermaid diagram (in a ```mermaid block) only when the request asks for one, or when a flow, a structure or an order cannot be made clear in a few sentences: at most one, small, and only with what the text says.";

/**
 * A deep request (";;;"): AI thinks it through. The note around the request goes with it (deep work is about what
 * you are writing), with the place marked. before / after = the note's text on either side of the request.
 */
export function deepPrompt(request: string, before: string, after: string, inMath: boolean, rules: string[], styleNote = ""): string {
  return `The user is writing a note in Obsidian (Markdown + LaTeX) and asks for careful work at the place marked ⟨HERE⟩: a rigorous derivation, a proof, a worked solution, an analysis, a comparison, whatever the request needs.
Think it through and check every step before you answer. Then reply with ONLY the text that goes into the note at ⟨HERE⟩ (it takes the place of the request).
Write in the language of the request. Formulas: $...$ in a sentence, $$...$$ on their own lines (aligned for a derivation with several steps). Use the note's own symbols and names.
${ONLY}${inMath ? " ⟨HERE⟩ is INSIDE a formula: answer with LaTeX only, no $ signs." : " " + PICKABLE + DIAGRAM}${own(rules, styleNote, true)}

The note:
"""${before.slice(-DEEP_BEFORE)}⟨HERE⟩${after.slice(0, DEEP_AFTER)}"""

Request: ${request}`;
}

/** AI changed "18 g" into "18 mg" when asked for mg (user test 12-27). */
const AMOUNTS = "Every quantity stays the same amount: when its unit changes, convert the number too (2 km becomes 2000 m, never 2 m), unless the request itself gives the new number or says that only the sign of the unit is wrong.";
/** What a change to selected text is built from. */
export interface ChangeAsk {
  request: string;
  /** The selected text to change. */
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
  const sel = a.selected !== undefined ? `\n\nThe text the user selected in the note (the discussion is about changing it):\n"""${a.selected}"""\nFor a change to it, put the new version between <${newTag(a.selected)}> and </${newTag(a.selected)}> and write nothing else; it is in the language of the selected text unless they ask for another. ${AMOUNTS} An answer to a question has no such tags.` : "";
  const quote = a.quote ? `\n\nThe part of the discussion the user points at (what they say now is about it):\n"""${a.quote}"""` : "";
  return `${who} The rounds so far are below; the last line is what they say now.${a.deep ? " Think it through and check every step before you answer." : ""}
Tell from the discussion and from what they say now which of the two they want:
- A question about an answer, or something more (why, how, what a step means, an example, a check, a comparison): answer only that, as briefly as it can be answered well. Do not repeat the earlier answer and do not rewrite it.
- A change to an earlier answer (shorter, longer, another language or form, a step corrected, "改成…", "换成…"): reply with the new version of that answer in full, keeping everything they did not ask to change.
When it is not clear which, answer the question and leave the earlier answer as it is.
Reply with ONLY text that can go into the note as it is. ${ONLY} ${FORMULAS}${a.math ? " The discussion stands INSIDE a formula: LaTeX only, no $ signs." : a.deep ? " " + PICKABLE + DIAGRAM : ""}${own(rules, styleNote, a.deep)}${sel}${quote}${note}${attachedBlock(a.files)}

Request: ${a.request}`;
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
${onlyNewRule(a.text)} Keep what the request does not ask to change. ${AMOUNTS}${WHERE[where]} ${FORMULAS}${own(rules, styleNote, a.deep)}

The selected text:
"""${a.text}"""${around(a, "⟨SELECTED TEXT⟩")}

Request: ${a.request}`;
}

/** One earlier round of the discussion a request belongs to (discuss/talks.ts). */
export interface Earlier { request: string; answer: string; taken: boolean; asked?: boolean; gap?: number; cut?: boolean; bare?: boolean }

/** Said only when something of the discussion stays behind (user, 12-26): AI must not take it for never said, nor fill it in. */
function leftOut(earlier: readonly Earlier[]): string {
  const gap = earlier.some(r => r.gap), cut = earlier.some(r => r.cut);
  if (!gap && !cut) return "";
  return ` This is not the whole discussion: ${[gap ? "rounds in the middle are left out (it says where and how many)" : "", cut ? "[…] stands where the middle of a long answer is left out" : ""].filter(Boolean).join(", and ")}. You do not know what was said there. When the request needs something from the discussion that you do not find below, never say that it was not discussed or that the user did not tell you, and never fill it in: say in one short sentence that some earlier rounds of this discussion were not sent to you this time and that it is not in the ones you have, and answer the rest. If nothing can be answered without it, reply with only <ask>one short question that says so and asks for it</ask>. Never use <need> for it: <need> is only for the user's other notes, and what was said in this discussion is not found there.`;
}

/** Said only when an earlier answer has numbers with nothing behind them (user, 12-26: what AI said itself is no basis). */
const ownNumbers = (earlier: readonly Earlier[]) => (earlier.some(r => r.bare) ? " Numbers you gave below as general knowledge or without a source are no source now either: when you use one again, mark it as general knowledge again, never as a fact about the user's material." : "");

/**
 * The discussion so far goes along with a request that continues it: what was asked and what came back, oldest
 * first. It stands right before the request, so a short one ("shorter", "the English version") reads as a follow-up.
 */
export function withEarlier(prompt: string, earlier: readonly Earlier[], seen = ""): string {
  const saw = seen ? `What you read earlier in the pictures of this discussion (they are not sent again; Read = plainly there, Inferred = concluded, [?] = unsure):\n"""${seen}"""` : "";
  if (!earlier.length) return saw ? beforeRequest(prompt, saw) : prompt;
  const rounds = earlier.map((r, i) => (r.gap ? `(${r.gap} ${r.gap === 1 ? "round" : "rounds"} between [${i}] and [${i + 1}] left out here)\n\n` : "") + (r.asked
    ? `[${i + 1}] Asked: ${r.request || "(go on writing)"}\nYou asked back: ${r.answer}`
    : `[${i + 1}] Asked: ${r.request || "(go on writing)"}\nAnswer${r.taken ? " (the user put it into the note)" : ""}:\n"""${r.answer}"""`)).join("\n\n");
  return beforeRequest(prompt, `Earlier in this discussion (oldest first). The request below continues it: read it in the light of these rounds (a short request such as "shorter" or "in English" is about the last answer; after a question of yours it is the user's reply; "go on" / "继续" means continue the last answer from where it stopped, without repeating it). When it asks for an earlier answer in another form (translated, polished, reworded), return the whole of it, however long: "keep it short" is for new text only. Answer only the new request.${leftOut(earlier)}${ownNumbers(earlier)}\n${rounds}${saw ? "\n\n" + saw : ""}`);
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
