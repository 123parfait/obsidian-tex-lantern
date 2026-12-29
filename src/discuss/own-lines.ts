// Your own words from the rounds that stay behind (0.5.5 long discussions): one line each, without AI's answer. The
// search of choose.ts brings two places whole; a question asked in other words than back then ("几点测的", said as
// "7:30 到 8:30") is not found by any search for words. So all your lines go along, as many as fit, the nearest to
// the question first; with one about the wording alone ("再短一点", only-form.ts) only what you asked for from then on ("以后都…", "不要写…").
// A line costs a few words, and it is what you really said. Pure.

import { onlyForm } from "./only-form";

/** All lines together, in characters (about 1,600 tokens in Chinese); at most this many of what holds from then on (the newest ones); a long line is cut. */
const TOTAL = 2400, HOLDS = 8, LINE = 90;
/** A line this near to the question is about it (its characters, weighed by how rare they are among your lines). */
const ENOUGH = 5;
/** Holds from then on, for whatever is written. */
const STANDING = /以后|今后|始终|一直用|每[个次段张].{0,8}[都要不]|统一|一律|都[用按写取带]|(?:^|[^要])不要|不许|别[再写用出超]|不出现|\b(?:always|never|from now on|every time|don'?t)\b/i;
const ASKS = /[?？]|[吗么呢]\s*[。.]?\s*$/;
/** Characters that say nothing by themselves. */
const EMPTY = /[的了是在我你他她它们这那个一不有没和与就都也还再把被给吗呢吧啊么怎什多少几要能会可以到从为对上下来去说用写做弄第次样后前时候点些之其所让很太更最得着过两各分别]/;

/** Lines looked at before: the same ones come with every question. */
const known = new Map<string, ReadonlySet<string>>();
function marks(text: string): ReadonlySet<string> {
  const had = known.get(text);
  if (had) return had;
  const out = new Set<string>();
  for (const [part] of text.toLowerCase().matchAll(/[a-z][a-z\d_]+|[\u4e00-\u9fff]+/g)) {
    if (/^[a-z]/.test(part)) { out.add(part); continue; }
    for (let i = 0; i < part.length; i++) { if (!EMPTY.test(part[i])) out.add(part[i]); if (i && !(EMPTY.test(part[i - 1]) && EMPTY.test(part[i]))) out.add(part.slice(i - 1, i + 1)); }
  }
  if (known.size > 2000) known.clear();
  known.set(text, out);
  return out;
}

export const ownLine = (request: string) => { const s = request.replace(/\s+/g, " ").trim(); return s.length > LINE ? s.slice(0, LINE) + "…" : s; };

/** Which of the rounds `left` behind (places in `said`, your words round by round) give their line for `question`, oldest first. */
export function ownLines(said: readonly string[], left: readonly number[], question: string): number[] {
  const all = said.map(marks), rows = left.filter(i => said[i].trim()), score = new Map<number, number>();
  for (const m of marks(question)) {
    const hits = all.filter(s => s.has(m)).length;
    if (hits) for (const i of rows) if (all[i].has(m)) score.set(i, (score.get(i) ?? 0) + Math.log2((said.length + 2) / (hits + 1)));
  }
  const near = (i: number) => score.get(i) ?? 0, holds = rows.filter(i => STANDING.test(said[i]) && !ASKS.test(said[i])).slice(-HOLDS), out = new Set(holds);
  // What you only asked says little about what you have; a word or two ("短一点") says nothing
  const more = !onlyForm(question) ? rows.filter(i => near(i) >= ENOUGH || (said[i].trim().length > 5 && !ASKS.test(said[i]))) : [];
  let room = TOTAL - holds.reduce((n, i) => n + ownLine(said[i]).length, 0);
  for (const i of more.sort((a, b) => near(b) - near(a) || b - a)) { room -= out.has(i) ? 0 : ownLine(said[i]).length; if (room < 0) break; out.add(i); }
  return [...out].sort((a, b) => a - b);
}
