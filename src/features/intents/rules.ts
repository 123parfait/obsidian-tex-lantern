import { Intent, Suggestion, allIntents } from "../../core";

const SENTENCE_STARTS = "第首我你他她它这那今明昨在一有是不但因所如和对从把被让用当每其另还先再";

/** Short line that names a structure ("表格", "todo", "待") → that structure, replacing the word. */
export function intentRules(lineBefore: string, lineAfter: string, pos: number, userWords: Record<string, string>): Suggestion[] {
  if (lineAfter.trim()) return [];
  const w = lineBefore.trim().toLowerCase();
  if (!w || lineBefore !== lineBefore.trimStart()) return [];
  const cjk = /[\u4e00-\u9fa5]/.test(w);
  if (cjk ? w.length > 8 : (w.length < 3 || w.length > 16)) return [];
  if (/[#$`*>|[\-=_%!]/.test(w[0])) return []; // already typing syntax
  const all: Intent[] = allIntents();
  const make = (id: string, exact: boolean): Suggestion | null => {
    const it = all.find(i => i.id === id);
    if (!it) return null;
    return { id: "intent:" + id, from: pos - lineBefore.length, pos, insert: it.tpl, replace: true, hint: it.zh + (exact ? "" : "？"), math: false, label: it.id };
  };
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  const add = (id: string, exact: boolean) => { if (seen.has(id)) return; const s = make(id, exact); if (s) { seen.add(id); out.push(s); } };
  if (userWords[w]) add(userWords[w], true);                                 // your own words first
  for (const it of all) if (it.words.includes(w)) add(it.id, true);
  // Words that start with what was typed — but not one character that starts many ordinary sentences ("第1次…")
  if (!(cjk && w.length === 1 && SENTENCE_STARTS.includes(w))) for (const it of all) if (it.words.some(x => x.startsWith(w) && x !== w)) add(it.id, false);
  return out;
}

/** Which structure an inserted template is, so a word that AI understood can be learned. */
export function intentOf(insert: string): string | null {
  const t = insert.replace(/§/g, "").trimStart();
  const tests: [RegExp, string][] = [
    [/^\|.*\|/, "table"], [/^- \[ \]/, "todo"], [/^- \[x\]/i, "task-done"], [/^```mermaid/, "mermaid"], [/^```query/, "query"],
    [/^~~/, "strike"], [/^> \[![a-z]+\]-/i, "fold-callout"], [/^#[^#\s]/, "tag"], [/^1\. /, "ol"], [/^[-*+] /, "ul"], [/^#{1,6} /, "heading"],
    [/^\*\*/, "bold"], [/^==/, "highlight"], [/^> \[!/, "callout"], [/^> /, "quote"], [/^```/, "code"],
    [/^\$\$/, "display-math"], [/^\$/, "formula"], [/^!\[\[/, "image"], [/^\[\[/, "link"], [/^---/, "hr"],
    [/^\[\^/, "footnote"], [/^%%/, "comment"], [/^`[^`]/, "inline-code"], [/^\*[^*]/, "italic"],
  ];
  return tests.find(([re]) => re.test(t))?.[1] ?? null;
}
