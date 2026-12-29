// AI asks back with two or three answers to choose from (0.5.5 灯笺 ⑪). They travel inside its question, as a list after
// it, so a kept discussion (and one read by an older version) simply shows them as words.

const MOST = 4, LONG = 60;

/** 「question<option>a</option><option>b</option>」 → the question with its answers as a list after it. */
export function withOptions(asked: string): string {
  const list = [...asked.matchAll(/<option>([\s\S]*?)(?=<\/?option>|$)/gi)].map(m => m[1].replace(/\s+/g, " ").trim()).filter(Boolean);
  const q = asked.replace(/<option>[\s\S]*$/i, "").trim(), own = [...new Set(list)].filter(o => o.length <= LONG).slice(0, MOST);
  return own.length > 1 && q ? `${q}\n${own.map(o => "- " + o).join("\n")}` : q || asked.replace(/<\/?option>/gi, " ").trim();
}

/** A question as it is kept → its words and its answers (none = you type yours). */
export function splitAsk(asked: string): { q: string; options: string[] } {
  const m = /^([\s\S]*?)((?:\n- [^\n]+){2,4})$/.exec(asked);
  return m && m[1].trim() ? { q: m[1].trim(), options: m[2].trim().split("\n").map(l => l.slice(2)) } : { q: asked, options: [] };
}

/** 「2」 to a question with answers = the second one; anything else is what you said. */
export function optionSaid(asked: string | undefined, text: string): string {
  const n = /^\s*([1-9])[.、)）]?\s*$/.exec(text)?.[1];
  return (n && asked && splitAsk(asked).options[+n - 1]) || text;
}
/** On one line, for the gray hint: 「question  1 a  2 b」. */
export const askLineOf = (asked: string) => { const { q, options } = splitAsk(asked); return [q, ...options.map((o, i) => `${i + 1} ${o}`)].join("\u3000"); };
