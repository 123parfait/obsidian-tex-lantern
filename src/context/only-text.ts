// Only the text that goes into the note, out of what AI sent back (real AI, 12-26: a rewrite came back as
// <content>…</content>, then as an English remark and "Shorter version: …"; live preview hides such tags, so they
// stayed in the note unseen).
//   A change to selected text is asked for inside <new>…</new>: only what is inside is taken. Without the pair it is
//   taken as it came only when nothing in it looks like AI talking; else AI is asked once more, and when that gives
//   no pair either, nothing goes into the note (services/task-runner.ts).
//   Everywhere else a pair such as <content> or <answer> around the answer goes. Real HTML (details, u, sub…) is
//   never touched, nor what is in code, nor a tag that you wrote yourself (in the selected text or the request).
// Done before the <src> tags are read (context/cite.ts): those stay where they are. No Obsidian here.
import { T } from "../i18n";

/** Said instead of an answer when it stays unclear, with AI's own words after it (they can be read, never taken). */
export const UNCLEAR = () => T("分不清哪些是改好的文字，所以没有写进正文。AI 的原话：", "It is not clear which part is the new text, so nothing went into the note. AI wrote:");

/** What the answer is to: the selected text it changes (none = new text), and what was asked. */
export interface AskedFor { selected?: string; request: string }

/** Names a model puts around an answer by itself. None of them is HTML that shows in a note. */
const NAMES = "content|text|answer|output|result|response|reply|final|final[_-]answer|insert|inserted[_-]text|new|new[_-]text|rewrite|rewritten|rewritten[_-]text|revised|revised[_-]text|translation|markdown";
/** The source tags of cite.ts, right after something. */
const CITED = /^(?:\s*(?:<(src|calc)\b[^>]*>[\s\S]*?<\/\s*\1\s*>|<(?:guess|known|plain)\b[^>]*>(?:\s*<\/\w+\s*>)?))*/i;
const OPENS = new RegExp(`^[ \\t]*<(${NAMES})>[ \\t]*`, "i"), CLOSES = new RegExp(`</(${NAMES})>(?=[ \\t]*$|[ \\t]*<(?:src|calc|guess|known|plain)\\b)`, "gi");

/** The pair asked for around a change to this text: one the text itself does not have. */
export const newTag = (selected: string) => ["new", "new-text", "tl-new-text"].find(n => !selected.includes(`<${n}>`)) ?? "tl-new";

/** Said with a request to change selected text. */
export function onlyNewRule(selected: string): string {
  const n = newTag(selected);
  return `Reply with <${n}>the new text</${n}> and nothing else. A program puts exactly what is between the two tags in the place of the selected text, so no title, remark, explanation or second version goes in there. Write it in the language of the selected text, unless the request asks for another language.`;
}

/** Asked once by itself when a reply does not say which part of it is the new text. */
export function onlyNewPrompt(a: AskedFor, reply: string): string {
  return `The user selected a piece of their note and asked for a change to it. You replied, but a program cannot tell which part of your reply is the new text.

The selected text:
"""${a.selected ?? ""}"""

What was asked: ${a.request}

Your reply:
"""${reply}"""

${onlyNewRule(a.selected ?? "")} Change nothing else about it.`;
}

/** Lines outside code, each given to `f` (what it gives back takes its place; null = the line goes). */
function outsideCode(text: string, f: (line: string) => string | null): string {
  let fence = "";
  return text.split("\n").flatMap(l => {
    const m = /^\s*(```+|~~~+)/.exec(l)?.[1];
    if (fence) { if (m?.startsWith(fence)) fence = ""; return [l]; }
    if (m) { fence = m; return [l]; }
    const to = f(l);
    return to === null ? [] : [to];
  }).join("\n");
}

/** A pair around the whole of it goes, one layer (`<content>x</content>` → `x`); null = there is none. */
function peel(text: string, name: string): string | null {
  const m = new RegExp(`^\\s*<${name}>([\\s\\S]*)</${name}>\\s*$`, "i").exec(text);
  return m && !new RegExp(`</${name}>[\\s\\S]*<${name}>`, "i").test(m[1]) ? m[1] : null;
}

/** The answer without the tags AI put around it (raw = as it came, its <src> tags still in it). Whole pairs only. */
export function unwrapped(raw: string, a: AskedFor): string {
  if (!new RegExp(`</(?:${NAMES})>`, "i").test(raw)) return raw;
  const yours = (name: string) => (a.selected ?? "").toLowerCase().includes(`<${name}`) || a.request.toLowerCase().includes(`<${name}`);
  let text = raw;
  // Yours stays: only a second layer of it, put around by AI, goes
  for (const name of NAMES.split("|")) if (yours(name)) { const once = peel(text, name); if (once !== null && peel(once, name) !== null) text = once; }
  const open: Record<string, number> = {}, shut: Record<string, number> = {};
  const names = (l: string) => { const o = OPENS.exec(l)?.[1].toLowerCase(); if (o) open[o] = (open[o] ?? 0) + 1; for (const c of l.matchAll(CLOSES)) { const n = c[1].toLowerCase(); shut[n] = (shut[n] ?? 0) + 1; } return l; };
  outsideCode(text, names);
  const goes = (n: string) => { const k = n.toLowerCase(); return !yours(k) && !!open[k] && open[k] === shut[k]; };
  return outsideCode(text, l => {
    const bare = l.replace(OPENS, (all, n: string) => (goes(n) ? "" : all)).replace(CLOSES, (all, n: string) => (goes(n) ? "" : all));
    return bare !== l && !bare.trim() ? null : bare;
  });
}

/** Words that only stand around a text, never in it: "Here is…", "Shorter version:", 「改写后：」, a remark in <…>. */
const LEAD = /^(?:(?:here(?:'|’)?s|here is|here are|sure|certainly|of course|okay|ok)\b[^\n]*[:：.!，,]|(?:[a-z]+[ -]){0,3}(?:version|rewrite|rewritten text|new text|translation|revision|result|answer)\s*[:：]|(?:好的|当然|以下是|下面是|这是)[^\n]{0,30}[:：。，,]|(?:更|较)?(?:改写|修改|精简|简短|简洁|润色|调整|翻译|新的?)(?:后|后的|的|版|版本|文字|文本|结果|如下)*\s*[:：])/i;
const TAIL = /(?:^|\n)[ \t]*(?:[*_(（]*(?:note|notes|changes?|explanation|说明|注|备注|修改说明|改动)[*_]*\s*[:：])[^\n]*\s*$/i;
/** <the note text is a …>: a remark in angle brackets (a name, then words with no = of an attribute). */
const REMARK = /<[a-z]+(?: [^<>=\n]+){2,}>/i;
const chinese = (s: string) => (s.match(/[\u4e00-\u9fff]/g) ?? []).length;
/** Six English words in a row, not in code and not in a formula. */
const english = (s: string) => /(?:\b[A-Za-z]{2,}[ ,]+){5,}[A-Za-z]{2,}\b/.test(s.replace(/```[\s\S]*?```|`[^`\n]*`|\$\$[\s\S]*?\$\$|\$[^$\n]*\$|\\[A-Za-z]+/g, " "));
/** The request asks for another language (then the letters say nothing). */
const TRANSLATES = /译|语|英文|中文|日文|韩文|法文|德文|translat|language|english|chinese|japanese|korean|french|german|spanish/i;

/** Nothing in this answer to a change looks like AI talking about it. */
function plain(text: string, a: AskedFor): boolean {
  const was = (a.selected ?? "").trim(), t = text.trim();
  if ((LEAD.test(t) && !LEAD.test(was)) || (TAIL.test(t) && !TAIL.test(was)) || (REMARK.test(t) && !REMARK.test(was))) return false;
  // Chinese text that comes back with an English sentence in it that was not there
  return !(chinese(was) > 3 && !TRANSLATES.test(a.request) && english(t) && !english(was));
}

/** Is the pair asked for in this prompt (a change to selected text)? Going on with one, AI may just as well answer a question. */
export const asksNew = (prompt: string, a: AskedFor) => a.selected !== undefined && prompt.includes(onlyNewRule(a.selected));

/** The new text of a change to selected text, out of the raw reply. sure = false: it cannot be told which part is it. */
export function newTextIn(raw: string, a: AskedFor): { text: string; sure: boolean } {
  const n = newTag(a.selected ?? ""), from = raw.search(new RegExp(`<${n}>`, "i"));
  if (from >= 0) {
    const rest = raw.slice(from + n.length + 2), to = rest.toLowerCase().lastIndexOf(`</${n}>`);
    if (to < 0) return { text: unwrapped(rest, a), sure: true }; // (not finished: too long is told apart from this)
    const inside = rest.slice(0, to), after = CITED.exec(rest.slice(to + n.length + 3))?.[0] ?? "";
    // Two versions: which one is meant is not ours to say
    if (inside.toLowerCase().includes(`<${n}>`)) return { text: unwrapped(raw, a), sure: false };
    return { text: unwrapped(inside, a) + after.trim(), sure: true };
  }
  const text = unwrapped(raw, a);
  return { text, sure: plain(text.replace(/<(src|calc)\b[^>]*>[\s\S]*?<\/\s*\1\s*>|<(?:guess|known|plain)\b[^>]*>/gi, ""), a) };
}

/** The answer so far, while it is written: nothing of a pair around it, not even begun. A change shows from its <new> on (`must` = nothing before it). */
export function partialText(sofar: string, a: AskedFor, must: boolean): string {
  let text = sofar;
  if (a.selected !== undefined) {
    const n = newTag(a.selected), from = text.toLowerCase().indexOf(`<${n}>`);
    if (from < 0 && must) return "";
    if (from >= 0) text = text.slice(from + n.length + 2);
    const to = text.toLowerCase().indexOf(`</${n}>`);
    if (from >= 0 && to >= 0) text = text.slice(0, to);
  }
  const yours = `${a.selected ?? ""}\n${a.request}`.toLowerCase(), m = new RegExp(`^\\s*<(${NAMES})>`, "i").exec(text);
  if (m && !yours.includes(`<${m[1].toLowerCase()}`)) { text = text.slice(m[0].length); const to = text.toLowerCase().lastIndexOf(`</${m[1].toLowerCase()}>`); if (to >= 0) text = text.slice(0, to) + text.slice(to + m[1].length + 3); }
  // The beginning of a tag at the very start, or of its end at the very end
  return text.replace(/^\s*<[a-z_-]*$/i, "").replace(/<\/?[a-z_-]*$/i, "");
}
