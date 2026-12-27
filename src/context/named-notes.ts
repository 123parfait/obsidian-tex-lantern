// Which notes a question names (user 12-26: a note you name goes along without a click, one the plugin found is asked
// about first). A note is named when its whole name stands in the question, and either
//   it is marked as a name there: [[…]], 《…》, 「…」, quotes, or
//   the name is long enough not to be ordinary words: 咖啡记录 B, 2026-05-01, not 计划 or Week 12.
// Not sure = not named: then the note is only offered. The same goes for a name two notes have, unless a link says
// which. A name inside a longer one (咖啡记录 in 咖啡记录 B) is the longer one. No AI, only names are read here.
import { noteName } from "./sent";

const OPEN = "[《「『“\"'‘`【", CLOSE = "]》」』”\"'’`】|#";
const latin = (c: string | undefined) => !!c && /[\p{Script=Latin}\d]/u.test(c);
const tidy = (s: string) => s.normalize("NFKC").toLowerCase();
/** A name counts as such by itself from this much on: a Chinese character, a number or a single letter 1, a word 2. */
const ENOUGH = 5;

function distinctive(name: string): boolean {
  if ((name.match(/\d/g) ?? []).length >= 6) return true; // a date
  let n = 0;
  for (const w of name.match(/\d+|[\p{Script=Latin}]+|\p{L}/gu) ?? []) n += /^\p{Script=Latin}{2,}$/u.test(w) ? 2 : 1;
  return n >= ENOUGH;
}

/** Where a name stands in the text, spaces in it being free (咖啡记录B = 咖啡记录 B), never as part of a longer word. */
function placesOf(name: string, text: string): [number, number][] {
  const re = new RegExp(name.split(/\s+/).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).map(w => w.replace(/([^\p{Script=Latin}\d])(?=[\p{Script=Latin}\d])/gu, "$1\\s*")).join("\\s*"), "gu");
  const out: [number, number][] = [];
  for (const m of text.matchAll(re)) {
    const from = m.index, to = from + m[0].length;
    if (m[0] && !(latin(m[0][0]) && latin(text[from - 1])) && !(latin(m[0].at(-1)) && latin(text[to]))) out.push([from, to]);
  }
  return out;
}

export interface NamedNotes { paths: string[]; /** The question without those names: what is left to look for. */ rest: string }

/** The notes of `paths` that the question names, in the order they are named. */
export function namedNotes(question: string, paths: readonly string[]): NamedNotes {
  const text = tidy(question), flat = text.replace(/\s+/g, ""), by = new Map<string, string[]>();
  for (const p of paths) {
    const name = tidy(noteName(p)).trim();
    if (name && flat.includes(name.replace(/\s+/g, ""))) by.set(name, [...(by.get(name) ?? []), p]);
  }
  const found = [...by].flatMap(([name, at]) => placesOf(name, text).map(([from, to]) => ({ name, at, from, to })));
  const got = new Map<string, number>(), cut: [number, number][] = [];
  for (const f of found) {
    if (found.some(g => g !== f && g.from <= f.from && g.to >= f.to && g.to - g.from > f.to - f.from)) continue;
    const before = text.slice(0, f.from), marked = OPEN.includes(before.slice(-1) || " ") && CLOSE.includes(text[f.to] ?? " ");
    // [[文件夹/计划]]: the link says which of the notes of that name
    const dir = /\[\[([^[\]|#]*\/)$/.exec(before)?.[1], at = dir ? f.at.filter(p => tidy(p).startsWith(dir)) : f.at;
    if (at.length !== 1 || !(dir || marked || distinctive(f.name))) continue;
    if (!got.has(at[0])) got.set(at[0], f.from);
    cut.push([f.from, f.to]);
  }
  const chars = text.length === question.length ? question : text;
  let rest = "", end = 0;
  for (const [a, b] of cut.sort((x, y) => x[0] - y[0])) { rest += chars.slice(end, a) + " "; end = Math.max(end, b); }
  return { paths: [...got].sort((a, b) => a[1] - b[1]).map(([p]) => p), rest: rest + chars.slice(end) };
}
