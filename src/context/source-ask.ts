// A source for text you wrote (「给这句话加上出处」, 0.5.5; user 12-29): AI looks through what was sent, copies the sentences
// that bear on each statement, and judges: supported, only partly, or the opposite. It never sends your sentence back:
// the reply has no place for a new version of it, so nothing it writes can change yours (papers/stand.ts puts the links
// in). The sentences come before the judgement, so that it is made from them. Pure.
import { standIs, type StandIs } from "../core/stand";

/** At most so many sentences for one statement. */
const MOST = 3;
/** The first words of the rule: a prompt with them gets a reply of this form. */
const MARK = "A program puts sources into the user's text.";
export const asksStand = (prompt: string): boolean => prompt.includes(MARK);

export const SOURCE_RULE = `${MARK} You only find the sentences and judge; you never write, correct or repeat the text itself.
Take each statement of the selected text that a document can support or contradict (mostly there is just one; leave out what states nothing).
1. Look through everything that was sent for sentences about the same thing: those that agree with it, and just as carefully those that do not. Copy the most telling ones first, at most ${MOST}, one whole sentence each, character by character, in its own language; two when only both together show it (one for each side of a comparison). Only sentences of the documents themselves: on a card those are the ones between quotation marks after a link, never its other lines.
2. Hold the statement against them part by part: is it the same thing, the same direction, the same amount, under the same condition, compared with the same, and as sure ("up to", "sometimes", "may", "about", "in this design")?
3. Then judge:
"supports" = every part of the statement is in those sentences.
"partly" = a part of it is not there, or holds only under a condition or a limit the statement leaves out, or the documents disagree with each other.
"opposite" = they say the contrary.
"none" = no sentence that was sent bears on it.
Between two of these take the more careful one. A sentence that is only about the same subject supports nothing.
Reply with only this JSON:
{"statements": [{"text": "the statement, copied from the selected text", "found": [{"quote": "the sentence", "side": "for" or "against", "link": "only where the sentence stands in a note: the web address or footnote that note gives for it, else leave this out"}], "differs": "what the statement says otherwise than they do, or what it leaves out, in one short sentence in the language of the selected text (\\"\\" when nothing)", "is": "supports" or "partly" or "opposite" or "none"}]}`;

/** Selected text and a request for a source for it. */
export function sourcePrompt(a: { request: string; text: string; before?: string; after?: string }): string {
  const around = a.before || a.after ? `\n\nThe note it belongs to, to understand it (it goes at ⟨SELECTED TEXT⟩); not a source:\n"""${a.before ?? ""}⟨SELECTED TEXT⟩${a.after ?? ""}"""` : "";
  return `The user selected a piece of their note in Obsidian and asks for a source for it. ${SOURCE_RULE}

The selected text:
"""${a.text}"""${around}

Request: ${a.request}`;
}

/** One sentence AI found, as it said it. */
export interface FoundSaid { quote: string; link: string; against: boolean }
export interface StandSaid { is: StandIs; text: string; why: string; found: FoundSaid[] }

/** A lone \\ of a formula makes JSON unreadable: it is one that was meant. */
const parse = (s: string): unknown => { for (const x of [s, s.replace(/\\(?!["\\/bfnrtu])/g, "\\\\")]) try { return JSON.parse(x); } catch { /* the next one */ } return null; };
/** AI's reply (null = it is not one). */
export function readStands(raw: string): StandSaid[] | null {
  const from = raw.indexOf("{"), to = raw.lastIndexOf("}"), j = from >= 0 && to > from ? parse(raw.slice(from, to + 1)) : null;
  const o = (v: unknown) => (v && typeof v === "object" ? v : {}) as Record<string, unknown>, str = (v: unknown) => (typeof v === "string" ? v.trim() : ""), list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v ? [v] : []);
  if (!j || !("statements" in o(j))) return null;
  return list(o(j).statements).slice(0, 12).flatMap(v => {
    const s = o(v), is = standIs(s.is);
    return is ? [{ is, text: str(s.text), why: str(s.differs).replace(/\s+/g, " ").slice(0, 160), found: list(s.found).slice(0, MOST + 1).flatMap(f => (str(o(f).quote) ? [{ quote: str(o(f).quote), link: str(o(f).link), against: str(o(f).side).toLowerCase() === "against" }] : [])) }] : [];
  });
}
