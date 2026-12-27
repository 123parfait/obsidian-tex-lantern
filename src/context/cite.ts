// What a sentence of an answer rests on, as AI says it: small tags right after the sentence. They are read here, taken
// out, and never shown (not while the answer is written, not when it is cut short, not in the note).
//   <src n="2">the exact words</src>        from text number 2 (context/sent.ts), copied character for character
//   <calc>(19.8+20.1+20.4)/3 = 20.1%</calc>  worked out from numbers of those texts
//   <guess/>  AI's own conclusion     <known/>  general knowledge     <plain/>  (once) nothing here states a fact
// AI only says so: whether it is true is checked by the plugin (services/answer-check.ts). No Obsidian here.
import { gapWords } from "./gap";
import type { Sent } from "./sent";

export interface Tag {
  kind: "src" | "calc" | "guess" | "known" | "plain";
  /** Which text (src only; undefined = AI did not say). */
  n?: number;
  /** The words it quotes, or the sum. */
  text: string;
  /** How many letters and digits of the answer stand before it: this holds when the answer is tidied or cut. */
  at: number;
}

/** A tag; one written with an end of its own (<guess></guess>), or an end left over. */
const TAG = /<(src|calc)\b([^>]*[^>/]|)>([\s\S]*?)<\/\s*\1\s*>|<(guess|known|plain)\b[^>]*>(?:\s*<\/\4\s*>)?|<\/(?:src|calc|guess|known|plain)\s*>|<(?:src|calc)\b[^>]*\/>/gi;
/** A tag that has begun and is not finished: from there on nothing is shown yet. */
const OPEN = /<(?:(?:src|calc)\b[\s\S]*|\/?\s*(?:s|sr|src|c|ca|cal|calc|g|gu|gue|gues|guess|k|kn|kno|know|known|p|pl|pla|plai|plain)?\s*\/?)$/i;

export const lettersIn = (s: string) => (s.match(/[\p{L}\p{N}]/gu) ?? []).length;

/** Stands where a tag was, until the spaces around it are put right. */
const HERE = "\ue002";

/** The answer without its tags, and the tags. A line that holds only tags goes with them. more = it is still being written. */
export function readTags(raw: string, more = false): { text: string; tags: Tag[] } {
  const found: (Omit<Tag, "at"> | null)[] = [], tags: Tag[] = [];
  const marked = raw.split(HERE).join("").replace(TAG, (all: string, pair?: string, more?: string, words?: string, alone?: string) => {
    const n = pair ? /\bn\s*=\s*["']?\s*(\d+)/i.exec(more ?? "")?.[1] : undefined, kind = (pair ?? alone)?.toLowerCase() as Tag["kind"] | undefined;
    found.push(kind ? { kind, ...(n ? { n: Number(n) } : {}), text: (words ?? "").trim() } : null);
    return HERE;
  });
  let text = "", last = 0;
  for (const m of marked.matchAll(/[ \t]*\ue002[ \t\ue002]*/g)) {
    text += marked.slice(last, m.index);
    last = m.index + m[0].length;
    const here = found.splice(0, m[0].split(HERE).length - 1), quoted = here.flatMap(t => (t?.kind === "src" ? [t.text] : []));
    const gap = quoted.length ? gapWords(text, marked.slice(last).split(HERE).join(""), quoted, more) : "";
    const starts = !text || text.endsWith("\n"), ends = last === marked.length || marked[last] === "\n";
    if (gap) text += gap;
    else if (starts && ends) { if (text) text = text.slice(0, -1); else last++; }
    // Between two words of a line the space stays, but not after a Chinese full stop, nor before a full stop
    else if (!starts && !ends && /[ \t]/.test(m[0]) && !/[\u3000-\u303f\uff00-\uffef]$/.test(text) && !/[.,;:!?)\u3000-\u303f\uff00-\uffef]/.test(marked[last])) text += " ";
    const at = lettersIn(text);
    for (const t of here) if (t) tags.push({ ...t, at });
  }
  text += marked.slice(last);
  const open = OPEN.exec(text);
  return { text: open ? text.slice(0, open.index) : text, tags };
}

/** The answer so far, while it is written: no tag, and not the beginning of one. */
export const hideTags = (partial: string) => (partial.includes("<") ? readTags(partial, true).text : partial);

const inQuotes = (s: string) => `"${s.replace(/"/g, "'")}"`;
const named = (s: Sent, i: number) => `[${i + 1}] ${s.known ? "sentences quoted earlier, from " : ""}${s.here ? "the note being written" : `the ${s.kind === "file" ? "file" : "note"} ${inQuotes(s.name)}`}${s.heading ? `, under ${inQuotes(s.heading)}` : ""}`;

const SRC = `<src n="1">the exact words</src> after what comes from one of those texts, n = its number. Copy the words character for character: one whole sentence, one whole table row or one whole list item, at most 300 characters; never shorten, translate or join them (two places: two tags).`;
const WHOLE = "What stands inside a tag is not shown: every sentence has to say what it says without its tags, so write the words or the number in the sentence too, never \"the note says:\" with only a tag after it. The tags of a table or list go right after it: never add a sentence only to carry tags, or one that says a table's numbers over again.";
const CALC = `<calc>(19.8+20.1+20.4)/3 = 20.1%</calc> after a number you worked out: the sum with the numbers as they stand in the texts, only + - * / and brackets (for a ratio like 1:3 or "3 times", the division). Rounding is worked out too. A number of the texts in another unit is not missing from them: change it yourself, and write <calc>2 km = 2000 m</calc>, never the factor.`;

/**
 * Asked for with a request that takes texts along. quick (";;") = only facts and numbers taken from them are tagged;
 * else every sentence says what it rests on.
 */
export function citeRules(sent: readonly Sent[], o: { quick: boolean; partly?: boolean }): string {
  if (!sent.length) return "";
  const earlier = sent.map((s, i) => (s.known ? `\n[${i + 1}]\n${s.text}` : "")).join("");
  const list = `The texts sent with this request, by number: ${sent.map(named).join("; ")}.${earlier ? `\nThe sentences quoted earlier, word for word:${earlier}` : ""}`;
  const part = o.partly || sent.some(s => !s.doc && !s.known) ? "\nOnly parts of the notes were sent: never say a note does not have something, say it is not in the part you read." : "";
  const never = WHOLE + " The tags are read by a program and never shown: do not write about them, and never put one inside a formula, a table or code (after it, on the next line).";
  if (o.quick) return `${list}
Right after a sentence, list item or table that takes a fact or a number from those texts, write where it comes from:
- ${SRC}
- ${CALC}
- <known/> after a number with a unit that is general knowledge and in none of the texts.
Nothing else needs a tag: no tags for a structure, a formula, a translation or a rewording. ${never} A number with a unit that is in none of the texts, not in the request and not worked out must not be made up.${part}`;
  return `${list}
Say what every sentence, list item and table rests on, right after it:
- ${SRC}
- ${CALC}
- <guess/> after what you conclude yourself, <known/> after general knowledge that is in none of the texts. One of these also covers the sentences right before it in the same paragraph or list that have no tag.
${never} No tag after headings, formulas, code and lines that only lead over. A number with a unit must be in a <src>, in a <calc>, or in the user's own words; if it is in none, say that it is not in the texts instead of giving one. If the whole reply states no fact at all (a title, an outline, a translation, a rewording), write only <plain/> once at its end.${part}`;
}

/** For a change to selected text: only a number that was worked out anew needs a word. */
export const CALC_RULE = `If you work out a number that is not in the texts (a mean, a difference), write how right after its sentence: ${CALC.slice(0, CALC.indexOf(" after "))}, with the numbers as they stand. The tag is read by a program and never shown.`;

/** One place of an answer that did not match, and what is wrong with it. */
export interface Unmatched { item: string; why: readonly string[] }

/** Asked once by itself when something did not match: only those places, with the texts to look in. */
export function fixPrompt(places: readonly Unmatched[], sent: readonly Sent[], said: string): string {
  const texts = sent.map((s, i) => `${named(s, i)}:\n"""${s.text}"""`).join("\n\n");
  return `You wrote an answer from the texts below, and a program compared it with them. These places do not match. Write each one again so that it does.
For each place reply with <fix k="1">the place written anew, in the same language and form, with its tags right after it</fix>, k = its number, and nothing else around it. Keep what was right.
- ${SRC}
- ${CALC}
- <guess/> after what you conclude yourself, <known/> after general knowledge.
If something is in none of the texts and does not follow from them (by a sum, or in another unit), say so in the sentence and leave that number out; every number that is right stays. Never make up a number or a quotation.

The texts:
${texts}
${said ? `\nWhat the user asked: ${said}\n` : ""}
The places:
${places.map((p, i) => `[${i + 1}] """${p.item.trim()}"""\n${p.why.map(w => "- " + w).join("\n")}`).join("\n")}`;
}

/** The places written anew: k (from 1) → its text with its tags. */
export function readFixes(reply: string): Map<number, string> {
  const out = new Map<number, string>();
  for (const m of reply.matchAll(/<fix\s+k\s*=\s*["']?(\d+)["']?\s*>([\s\S]*?)<\/fix>/gi)) if (m[2].trim()) out.set(Number(m[1]), m[2].trim());
  return out;
}
