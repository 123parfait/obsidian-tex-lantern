import { Intent, Suggestion, allIntents } from "../../core";
import { DEF_BY_ID } from "./defs";
import { formatCommand, formatHint, formatHintEn } from "./format";
import { addWords, norm, peel, understand, wholeWords } from "./parse";
import { rememberEn as remember } from "./en-hints";
import { TOPIC_IDS, topicOf } from "./topic";

const packWordsAdded = new Set<string>();
/** Add-ons can bring their own intents (registerPack): their words count like ours. */
function packIntents(): Intent[] {
  const extra = allIntents().filter(i => !DEF_BY_ID.has(i.id));
  for (const i of extra) if (!packWordsAdded.has(i.id)) { packWordsAdded.add(i.id); addWords(i.id, i.words); }
  return extra;
}

/**
 * A line that is just a request ("表格", "帮我做一个三行五列的表格", "waiting list", "make a 3x5 table") → that
 * structure, replacing the words. "123加粗" / "bold 123" → the text formatted. Anything that reads like a sentence
 * stays quiet. atTop: the line is the first line of the note (properties go only there).
 */
/** Words that ask for nothing to be made: "不要", "先不", "不用", "别列", "don't", "no need"… */
const NEGATED = /不要|先不|不用|不必|无需|不需要|没必要|别(?:列|做|加|建|写|画|弄|生成|插入)|\bdon'?t\b|\bdo not\b|\bno need\b|\bwithout\b/i;

export function intentRules(lineBefore: string, lineAfter: string, pos: number, userWords: Record<string, string>, atTop = false): Suggestion[] {
  if (lineAfter.trim()) return [];
  // One or two spaces in front are a slip (phones, 12-23) and go with the words; more is an indented line, left alone
  if (!/^[ \u3000]{0,2}\S/.test(lineBefore)) return [];
  const line = lineBefore.trim();
  if (/[#$`*>|[\-=_%!~]/.test(line[0])) return []; // already typing syntax
  const zh = /[一-龥]/.test(line);
  if (zh ? line.length > 24 : line.length > 60) return [];
  if (zh && line.length === 1) return []; // one character ("表", "标") is the start of almost any sentence
  if (NEGATED.test(line)) return []; // "先不要列清单", "don't add a table": asked not to
  const from = pos - lineBefore.length;
  const extra = packIntents();
  const out: Suggestion[] = [];
  // A bare word with nothing asking for it ("表格", "标题", "table"): it may be the start of a sentence ("表格里的数据不对"),
  // so it is less sure and waits for a pause in typing (core/confidence.ts, editor/ghost-field.ts). "做个表格" is sure.
  // "需要注意…" is the start of a sentence too: words in front that do not ask to make anything leave it bare
  const forms = peel(norm(line)), core = forms[forms.length - 1];
  const asks = forms.length > 1 && /做|插入|加|建|生成|帮|来|画|写|弄|给|make|add|insert|create|draw|write|give|need a|want a/i.test(forms[0].slice(0, forms[0].length - core.length));
  const bare = !asks && !/[\d一二三四五六七八九十两×x*]/i.test(line) && (zh ? core.length <= 4 && line.length <= 6 : core.split(" ").length <= 2 && line.split(" ").length <= 3);
  // A known word typed in full ("表格", "biaoge", "todo list") is shown at once, so Tab takes it right away (user
  // review, 0.5.0); a guess, a typo or a word still being typed waits for the pause
  const whole = bare ? wholeWords(line, atTop) : new Set<string>();
  const add = (id: string, tpl: string, hint: string, en: string, sure?: number) => {
    if (out.some(o => o.id === "intent:" + id)) return;
    out.push(remember({ id: "intent:" + id, from, pos, insert: tpl, replace: true, hint, math: false, label: id, sure: sure ?? (bare && !whole.has(id) ? 40 : undefined) }, en));
  };
  // Your own words first (learned from AI answers you took)
  const mine = userWords[line.toLowerCase()] ?? userWords[norm(line)];
  if (mine) {
    const d = DEF_BY_ID.get(mine), x = extra.find(i => i.id === mine);
    if (d) { const b = d.build({}); add(mine, b.tpl, b.zh, b.en); } else if (x) add(x.id, x.tpl, x.zh, x.en);
  }
  const found = understand(line, atTop);
  // The topic you wrote stays, as a heading over the list or table ("读书笔记表格" → "## 读书笔记" + table)
  const topic = found.some(f => f.sure && TOPIC_IDS.has(f.id)) ? topicOf(line) : null;
  for (const m of found.filter(f => f.sure)) {
    const b = DEF_BY_ID.get(m.id)!.build(m.params);
    if (topic && TOPIC_IDS.has(m.id)) add(m.id, `## ${topic}\n\n${b.tpl}`, `${b.zh}，「${topic}」当标题`, `${b.en}, titled "${topic}"`);
    else add(m.id, b.tpl, b.zh, b.en);
  }
  // Add-on intents: their exact words
  const w = norm(line);
  for (const x of extra) if (x.words.some(v => norm(v) === w)) add(x.id, x.tpl, x.zh, x.en);
  // "123加粗", "bold 123": format what is on the line
  if (!out.length) {
    const f = formatCommand(line);
    if (f) out.push(remember({ id: "format:" + f.kind, from, pos, insert: f.out + "§", replace: true, hint: formatHint(f), math: false, label: "format:" + f.kind }, formatHintEn(f)));
  }
  // Guesses while still typing, or with a small typo
  for (const m of found.filter(f => !f.sure && f.id !== "date")) { // "今天" begins half of all diary lines: the date only when asked for in full
    const b = DEF_BY_ID.get(m.id)!.build(m.params);
    add(m.id, b.tpl, b.zh + "？", b.en + "?", 30);
  }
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
