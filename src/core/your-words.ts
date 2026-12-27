// Words of an answer that are your own ("豆子：山雨" after you typed 「这次的豆子叫山雨」; user test 12-26: it was called
// 没有依据). What is found is the clause you typed, to be shown as you wrote it: that you said it is true whatever AI made
// of it. A question says nothing ("会不会更苦" is no word for 更苦), and neither does a clause that says no where the
// answer says yes. Pure.

const QUESTION = /吗|呢\s*$|什么|多少|怎|哪|谁|几(?!乎)|为何|是否|能否|如何|([\p{Script=Han}])[不没]\1|\b(?:what|which|who|whose|when|where|why|how|whether)\b|^\s*(?:is|are|was|were|does|do|did|can|could|should|will|would)\b/iu;
const NOT = /[不没无未别非勿]|\b(?:not|no|never|without)\b|n['’]t\b/i;
/** Words that only join: they say nothing by themselves. */
const JOINS = new Set([..."的地得是叫为了这那个", "is", "are", "was", "were", "a", "an", "the", "it", "called", "named"]);
const WORD = /\p{Script=Han}|[\p{L}\p{N}]+/gu;

/** The clauses of a text; one that ends with a question mark, or asks in words, is left out. */
export function clausesSaid(text: string): string[] {
  return [...text.replace(/\.(?=\s|$)/g, "。").matchAll(/([^。！!？?；;，,\n]+)([。！!？?；;，,\n]|$)/g)].filter(m => !/[？?]/.test(m[2]) && !QUESTION.test(m[1])).map(m => m[1].trim()).filter(Boolean);
}
const wordsOf = (s: string) => (s.toLowerCase().match(WORD) ?? []);
const isHan = (w: string) => /\p{Script=Han}/u.test(w);

/** Does all of `answer` stand in `typed`, in runs that say something (two signs, or one word in letters)? */
function within(answer: readonly string[], typed: readonly string[]): boolean {
  const has = new Set(typed);
  if (!answer.length || answer.some(w => !has.has(w) && !JOINS.has(w))) return false;
  const row = " " + typed.join(" ") + " ";
  let some = false;
  for (let i = 0; i < answer.length;) {
    let n = 0;
    while (i + n < answer.length && row.includes(" " + answer.slice(i, i + n + 1).join(" ") + " ")) n++;
    const run = answer.slice(i, i + n), says = run.some(w => !isHan(w) && !JOINS.has(w)) || run.filter(w => !JOINS.has(w)).length > 1;
    if (says) some = true;
    else if (!answer.slice(i, i + Math.max(1, n)).every(w => JOINS.has(w))) return false;
    i += Math.max(1, n);
  }
  return some;
}

/**
 * The clause you typed that a clause of an answer says again; the newest one first (`said` = oldest first).
 * value = what stands after a colon is enough ("名字：山雨").
 */
function saidAs(clause: string, said: readonly { text: string; words: string[] }[], value: boolean): string | undefined {
  const all = wordsOf(clause), after = value ? wordsOf(/[:：](.*)$/.exec(clause)?.[1] ?? "") : [], no = NOT.test(clause);
  if (all.length > 60) return undefined;
  for (let i = said.length - 1; i >= 0; i--) if (NOT.test(said[i].text) === no && (within(all, said[i].words) || within(after, said[i].words))) return said[i].text;
  return undefined;
}

/** The clauses you typed that an answer says again. every = only when all it says are such words. */
export function yourWords(answer: string, typed: string, every = false): string[] {
  const said = clausesSaid(typed).map(text => ({ text, words: wordsOf(text) })), found = (answer.replace(/\.(?=\s|$)/g, "。").match(/[^。！!？?；;，,\n]+/g) ?? []).filter(c => wordsOf(c).length).map(c => saidAs(c, said, !every));
  return every && found.includes(undefined) ? [] : [...new Set(found.filter((x): x is string => x !== undefined))];
}
