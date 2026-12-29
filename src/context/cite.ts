// What a sentence of an answer rests on, as AI says it: small tags right after the sentence. They are read here, taken
// out, and never shown (not while the answer is written, not when it is cut short, not in the note).
//   <src n="2">the exact words</src>        from text number 2 (context/sent.ts), copied character for character
//   <calc>(19.8+20.1+20.4)/3 = 20.1%</calc>  worked out from numbers of those texts
//   <guess/>  AI's own conclusion     <known/>  general knowledge     <plain/>  (once) nothing here states a fact
//   <src none/>  this sentence only says that those texts do not have something: there is no sentence to quote for that
// AI only says so: whether it is true is checked by the plugin (services/answer-check.ts). No Obsidian here.
import { gapSum, gapWords } from "./gap";
import { type Sent, docName } from "./sent";

export interface Tag {
  kind: "src" | "calc" | "guess" | "known" | "plain" | "none";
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

/** The tags of `was` after `change` was made to it: a change that goes from left to right, and never over a tag, so the text before a tag tells where it stands. */
export function retagBy(tags: readonly Tag[], was: string, change: (s: string) => string): Tag[] {
  return tags.map(t => ({ ...t, at: lettersIn(change(firstLetters(was, t.at))) }));
}
/** The beginning of a text with so many letters and digits, and the signs right after them on that line. */
function firstLetters(s: string, letters: number): string {
  let n = 0, i = 0;
  for (; i < s.length; i++) if (/[\p{L}\p{N}]/u.test(s[i]) && ++n > letters) break; else if (n >= letters && s[i] === "\n") break;
  return s.slice(0, i);
}

/** The tags of `was` as they stand in `now`, where whole lines in between were written anew (drawings: cleaned, or left out). */
export function retag(tags: readonly Tag[], was: string, now: string): Tag[] {
  const a = was.split("\n"), b = now.split("\n"), pair = sameLines(a, b), before = (l: string[]) => { let n = 0; return l.map(x => { n += lettersIn(x); return n; }); }, ends = before(a), nows = before(b), all = nows[nows.length - 1];
  return tags.map(t => {
    const i = ends.findIndex(e => e >= t.at);
    if (i < 0) return { ...t, at: all };
    if (pair[i] >= 0) return { ...t, at: nows[pair[i]] - (ends[i] - t.at) };
    // In a line that is another one now: right after what stands in its place
    const next = pair.slice(i).find(j => j >= 0) ?? b.length, was1 = Math.max(-1, ...pair.slice(0, i)), one = next - was1 === 2 && (pair[i - 1] ?? -1) === was1 && (pair[i + 1] ?? b.length) === next;
    const from = was1 < 0 ? 0 : nows[was1], to = next > 0 ? nows[next - 1] : 0;
    return { ...t, at: one ? inLine(a[i], b[next - 1], t.at - (ends[i] - lettersIn(a[i]))) + from : to };
  });
}
/** One line written anew: what stands before the change stays, what stands after it moves along. */
function inLine(was: string, now: string, at: number): number {
  let same = 0;
  while (same < was.length && was[same] === now[same]) same++;
  const upTo = lettersIn(was.slice(0, same));
  return at > upTo ? Math.max(upTo, at + lettersIn(now) - lettersIn(was)) : at;
}
/** Which line of `b` each line of `a` is (-1 = none), as many as can be, in order. */
function sameLines(a: readonly string[], b: readonly string[]): number[] {
  const long = a.map(() => new Array<number>(b.length + 1).fill(0)).concat([new Array<number>(b.length + 1).fill(0)]);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) long[i][j] = a[i] === b[j] ? long[i + 1][j + 1] + 1 : Math.max(long[i + 1][j], long[i][j + 1]);
  const out = a.map(() => -1);
  for (let i = 0, j = 0; i < a.length && j < b.length;) if (a[i] === b[j]) out[i++] = j++; else if (long[i + 1][j] >= long[i][j + 1]) i++; else j++;
  return out;
}

/** <src none/>, also with an end of its own: AI has nothing to quote, as nothing is there. */
const NOTHING = /^<src\s+none\b[^>]*>\s*(?:<\/|$)/i;

/** Stands where a tag was, until the spaces around it are put right. */
const HERE = "\ue002";

/** The answer without its tags, and the tags. A line that holds only tags goes with them. more = it is still being written. */
export function readTags(raw: string, more = false): { text: string; tags: Tag[] } {
  const found: (Omit<Tag, "at"> | null)[] = [], tags: Tag[] = [];
  const marked = raw.split(HERE).join("").replace(TAG, (all: string, pair?: string, more?: string, words?: string, alone?: string) => {
    if (NOTHING.test(all)) { found.push({ kind: "none", text: "" }); return HERE; }
    const n = pair ? /\bn\s*=\s*["']?\s*(\d+)/i.exec(more ?? "")?.[1] : undefined, kind = (pair ?? alone)?.toLowerCase() as Tag["kind"] | undefined;
    found.push(kind ? { kind, ...(n ? { n: Number(n) } : {}), text: (words ?? "").trim() } : null);
    return HERE;
  });
  let text = "", last = 0;
  for (const m of marked.matchAll(/[ \t]*\ue002[ \t\ue002]*/g)) {
    text += marked.slice(last, m.index);
    last = m.index + m[0].length;
    const here = found.splice(0, m[0].split(HERE).length - 1), quoted = here.flatMap(t => (t?.kind === "src" ? [t.text] : []));
    const rest = marked.slice(last).split(HERE).join(""), sum = here.find(t => t?.kind === "calc")?.text;
    const gap = (quoted.length ? gapWords(text, rest, quoted, more, /[ \t]$/.test(m[0])) : "") || (sum && !(more && !rest) ? gapSum(text + (/^[ \t]/.test(m[0]) ? " " : ""), rest, sum, /[ \t]$/.test(m[0])) : "");
    // 「（<src>…</src>）」: nothing is left between the brackets, so they go too
    const round = !gap && here.some(Boolean) ? /[（(][ \t]*(?:(?:见|参见|出自|来源|see)[:：]?[ \t]*)?$/i.exec(text) : null, shut = round && /^[ \t]*[）)]/.exec(marked.slice(last));
    if (round && shut) { text = text.slice(0, round.index).replace(/[ \t]+$/, ""); last += shut[0].length; }
    const starts = !text || text.endsWith("\n"), ends = last === marked.length || marked[last] === "\n";
    if (gap) text += gap;
    else if (!shut && starts && ends) { if (text) text = text.slice(0, -1); else last++; }
    // Between two words of a line the space stays, but not after a Chinese full stop, nor before a full stop
    else if (!shut && !starts && !ends && /[ \t]/.test(m[0]) && !/[\u3000-\u303f\uff00-\uffef]$/.test(text) && !/[.,;:!?)\u3000-\u303f\uff00-\uffef]/.test(marked[last])) text += " ";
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
const named = (s: Sent, i: number) => `[${i + 1}] ${s.known ? "sentences quoted earlier, from " : ""}${s.here ? "the note being written" : `the ${s.kind === "file" ? "file" : docName(s.name) !== s.name ? "document" : "note"} ${inQuotes(docName(s.name))}`}${s.heading ? `, under ${inQuotes(s.heading)}` : ""}`;

const SRC = `<src n="1">the exact words</src> after what comes from one of those texts, n = its number. Copy the words character for character: one whole sentence, one whole table row or one whole list item, at most 300 characters; never shorten, translate or join them (two places: two tags).`;
const WHOLE = "What stands inside a tag is not shown: every sentence has to say what it says without its tags, so write the words or the number in the sentence too, never \"the note says:\" with only a tag after it. The tags of a table or list go right after it: never add a sentence only to carry tags, or one that says a table's numbers over again.";
/** What is said in other words has to say as much (user 12-29: "very warm, above 60 °C" came back as 「比较热」, without the number). Which words are weaker or stronger is for AI to weigh, no list here. */
const AS_MUCH = "A sentence says as much as the words copied for it, no more and no less: as far, as sure, for as many cases. A judgement of theirs that comes with a value is given with that value, and a value with the condition it holds under.";
const CALC = `<calc>(19.8+20.1+20.4)/3 = 20.1%</calc> after a number you worked out: the sum with the numbers as they stand in the texts, only + - * / and brackets (for a ratio like 1:3 or "3 times", the division). For "20.1 ± 0.3" write only the sum of the mean, with every value in it. Rounding is worked out too. A number of the texts in another unit is not missing from them: change it yourself, and write <calc>2 km = 2000 m</calc>, never the factor.`;

/**
 * Asked for with a request that takes texts along. quick (";;") = only facts and numbers taken from them are tagged;
 * else every sentence says what it rests on.
 */
export function citeRules(sent: readonly Sent[], o: { quick: boolean; partly?: boolean }): string {
  if (!sent.length) return "";
  const earlier = sent.map((s, i) => (s.known ? `\n[${i + 1}]\n${s.text}` : "")).join("");
  const list = `The texts sent with this request, by number: ${sent.map(named).join("; ")}.${earlier ? `\nThe sentences quoted earlier, word for word:${earlier}` : ""}`;
  const part = o.partly || sent.some(s => !s.doc && !s.known) ? "\nOnly parts of the notes were sent: never say a note does not have something, say it is not in the part you read." : "";
  const never = WHOLE + " " + AS_MUCH + " The tags are read by a program and never shown: do not write about them, and never put one inside a formula, a table or code (after it, on the next line).";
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
- <src none/> after a sentence that only says that something asked for is not in those texts. What it says beside that is a sentence of its own, with its own tag.
${never} No tag after headings, formulas, program code and lines that only lead over. A number with a unit must be in a <src>, in a <calc>, or in the user's own words; if it is in none, never give one: say that it is not in the texts when it is what was asked, else name it in <missing>. If the whole reply states no fact at all (a title, an outline, a translation, a rewording), write only <plain/> once at its end.${part}`;
}

/** For a change to selected text: only a number that was worked out anew needs a word. */
export const CALC_RULE = `If you work out a number that is not in the texts (a mean, a difference), write how right after its sentence: ${CALC.slice(0, CALC.indexOf(" after "))}, with the numbers as they stand (never inside a formula, a table or code: after it, on the next line). The tag is read by a program and never shown.`;
