// What is said of the numbers of an answer that do not hold, and what may be put in their place (0.5.5, user 12-27):
// "found nowhere" and "does not match the text" are said in different words, the second always with the sentence or
// the sum that shows it, and with a button that takes what stands there ("用 88 ℃"). Only you press it; the answer
// itself stays as AI wrote it (Mark.use). No Obsidian and no editor here.
import type { Mark } from "../core/source";
import { quoteToRead } from "../context/plain-note";
import { T } from "../i18n";

export interface Fix { label: string; these: { mark: Mark; use: string }[] }
export interface Say { text: string; fix?: Fix }
interface Answer { answer: string; marks?: readonly Mark[] }

const wordOf = (r: Answer, m: Mark) => r.answer.slice(m.from, m.to).replace(/\*\*|==|~~/g, "").trim();
const listed = (l: readonly string[]) => [...new Set(l)].join(T("、", ", "));
/** The sentence that shows it, short enough for one line. */
const short = (s: string) => { const q = quoteToRead(s).trim().replace(/[。.]$/, ""); return q.length > 60 ? q.slice(0, 60) + "…" : q; };

/** What may stand there instead, written the way the answer writes it (undefined = nothing sure, or inside a formula). */
export function useOf(r: Answer, m: Mark): string | undefined {
  const word = r.answer.slice(m.from, m.to), right = m.is === "number" && m.was && !m.was.calc ? m.was.now : m.why?.right?.length === 1 ? m.why.right[0] : undefined;
  if (!right || /[\\*=~$]/.test(word)) return undefined;
  if (m.is === "soft") return right;
  if (!/\d/.test(right)) return undefined;
  // "35" in a cell whose unit stands in the head takes "25" of "25 ℃"; "35 ℃" takes "25 ℃" of a cell "25"
  const unit = (s: string) => /[^\d\s.,，:：/~–—+\-−].*$/.exec(s)?.[0] ?? "", bare = (s: string) => s.slice(0, s.length - unit(s).length).trim();
  return !unit(word) ? bare(right) : !unit(right) ? right.trim() + word.slice(bare(word).length) : right;
}

/** A button for these marks, when all of them have something to take. */
function fixOf(r: Answer, marks: readonly Mark[], label?: string): { fix?: Fix } {
  const these = marks.flatMap(mark => { const use = useOf(r, mark); return use ? [{ mark, use }] : []; });
  return these.length && these.length === marks.length ? { fix: { label: label ?? T(`用 ${these[0].use}`, `use ${these[0].use}`), these } } : {};
}

/** Marks that say the same thing for the same reason, together, in the order they come. */
function groups(marks: readonly Mark[], key: (m: Mark) => string): Mark[][] {
  const by = new Map<string, Mark[]>();
  for (const m of marks) by.set(key(m), [...(by.get(key(m)) ?? []), m]);
  return [...by.values()];
}

/** The numbers that do not match, each with what shows it: one line for each sentence, row or sum. */
export function notMatching(r: Answer): Say[] {
  const marks = (r.marks ?? []).filter(m => (m.is === "number" || m.is === "other" || m.is === "half") && m.why && !m.use && !m.was);
  return groups(marks, m => JSON.stringify([m.why!.is, m.why!.text, m.why!.says, m.why!.of, m.why!.row ? "" : wordOf(r, m)])).map(l => {
    const { is, text, says = "", of = "", row } = l[0].why!, words = listed(l.map(m => wordOf(r, m))), said = T(`原文：${short(text)}`, `The text: ${short(text)}`);
    if (is === "sides") return { text: T(`只找到一边的数：「${short(text)}」，另一边没有`, `A value for one side only: “${short(text)}”; none for the other`) };
    if (is === "sum") return { text: T(`${words} 算得不对：${text}`, `${words}: the sum is wrong, ${text}`), ...fixOf(r, l) };
    if (row) { const right = listed(l.flatMap(m => m.why!.right ?? [])); return { text: T(`原文 ${says} 行：${right}。${words.replace(/、([^、]*)$/, " 和 $1")} 在 ${of} 行`, `The text has ${right} for ${says}; ${words} belongs to ${of}`), ...fixOf(r, l, l.length > 1 ? T(`用 ${says} 行的数`, `use the ones of ${says}`) : undefined) }; }
    return { text: is === "whose" ? said + T(`。${words} 是${/^[a-z\d]/i.test(of) ? " " : ""}${of}的`, `. ${words} belongs to ${of}`) : said, ...fixOf(r, l) };
  });
}

/** 「用 90 ℃」 for a value you, or the note, changed since. */
export const newer = (r: Answer, text: string): { fix?: Fix } => fixOf(r, (r.marks ?? []).filter(m => m.is === "number" && m.was && !m.was.calc && !m.use && wordOf(r, m) === text));
/** All there is to take, for the line behind a gray answer. */
export const fixesOf = (r: Answer): Fix[] => [...new Set((r.marks ?? []).filter(m => m.was && !m.use).map(m => wordOf(r, m)))].map(w => newer(r, w)).concat(notMatching(r)).flatMap(s => s.fix ?? []);

/** Words nobody gave for a sum that is right: "33 g × 5 d = 165 g，算得对；笔记里没写「每周」". */
export function onlySaid(r: Answer, m: Mark): Say {
  const says = m.why?.says || wordOf(r, m), use = useOf(r, m);
  return { text: (m.sums?.length ? T(`${m.sums[0]}，算得对；`, `${m.sums[0]}, that is right; `) : "") + T(`笔记里没写「${says}」`, `your notes do not say “${says}”`), ...(use ? { fix: { label: T(`改成「${use}」`, `make it “${use}”`), these: [{ mark: m, use }] } } : {}) };
}
export const softOf = (r: Answer) => (r.marks ?? []).filter(m => m.is === "soft" && !m.use);

/** Why this very number or word is marked, for the mouse. */
export function whyMarked(r: Answer, m: Mark): string {
  if (m.was?.calc) return T(`这是用旧的 ${m.was.calc} 算的，要重新算`, `Worked out from the old ${m.was.calc}: work it out again`);
  if (m.was?.note) return T(`笔记里后来更正成了 ${m.was.now}`, `The note itself corrects this to ${m.was.now}`);
  if (m.was) return T(`这是旧的，你后来改成了 ${m.was.now}`, `This is the old value: you changed it to ${m.was.now}`);
  if (m.is === "soft") return onlySaid(r, m).text;
  if (m.why) return notMatching({ answer: r.answer, marks: [m] })[0]?.text ?? "";
  return m.is === "other" ? T("AI 引的那句里没有这个数", "This number is not in the sentence AI quoted") : m.is === "new" ? T("你原文里没有这个数", "This number is not in your text") : T(`读过的笔记里没找到 ${wordOf(r, m)}`, `${wordOf(r, m)}: in none of the notes that were read`);
}

/** Numbers you took something else for: what AI wrote and what goes in, to take back. */
export const taken = (r: Answer) => (r.marks ?? []).filter(m => m.use);
