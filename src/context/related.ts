// Stage 3 S8 (user 12-20): notes of the vault that may belong with a discussion, found on this computer only: by
// links, tags, titles and other names, headings, the words of the question and the formulas in it. No AI, no index
// of meanings, nothing sent: a note goes with a question only once you add it. Each one says why it is offered.
import { T } from "../i18n";

/** What is known of one note without reading it (Obsidian's own cache): its body is read only for a few. */
export interface NoteFacts {
  path: string;
  name: string;
  aliases: readonly string[];
  tags: readonly string[];
  headings: readonly string[];
  /** The notes it links to (paths). */
  links: readonly string[];
  mtime?: number;
}

export interface Related { path: string; name: string; score: number; why: string[] }

// Words that say nothing about a subject (questions, small words), in Chinese two-character pieces and in English
const ZH_STOP = new Set(["什么", "为什", "么这", "这个", "那个", "怎么", "如何", "可以", "一个", "我们", "你们", "他们", "是不", "不是", "就是", "还是", "因为", "所以",
  "如果", "这样", "那么", "时候", "一下", "一些", "这些", "没有", "已经", "需要", "应该", "能不", "不能", "等于", "成立", "问题", "为何", "一定", "要写", "写出"]);
const EN_STOP = new Set(["the", "and", "for", "with", "that", "this", "what", "why", "how", "does", "can", "you", "are", "was", "not", "but", "from", "have", "has",
  "will", "would", "should", "could", "into", "about", "there", "their", "them", "then", "than", "when", "which", "who", "its", "it's", "also", "must", "show", "give"]);

/** The words of a text worth looking for: English words of 3+ letters, and two-character pieces of Chinese. */
export function termsOf(text: string): string[] {
  const out = new Set<string>();
  const plain = text.replace(/\$\$[\s\S]*?\$\$|\$[^$\n]*\$/g, " ").replace(/\[\[[^\]]*\]\]/g, " ");
  for (const w of plain.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? []) if (!EN_STOP.has(w)) out.add(w);
  for (const run of plain.match(/[\u4e00-\u9fff]{2,}/g) ?? []) for (let i = 0; i + 2 <= run.length; i++) { const b = run.slice(i, i + 2); if (!ZH_STOP.has(b)) out.add(b); }
  return [...out];
}

/** The formulas of a text, written the same way whatever the spaces: "\frac{\sin x}{x}" and "\frac{\sin x}{x}" match. */
export function formulasOf(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/\$\$([\s\S]+?)\$\$|\$([^$\n]+)\$/g)) {
    const tex = (m[1] ?? m[2] ?? "").replace(/\s+/g, "");
    if (tex.length < 4) continue;
    out.add(tex);
    // its larger pieces too (a fraction, a limit…), so one formula inside another still counts
    for (const p of tex.match(/\\(?:frac|lim|int|sum|sqrt|prod)(?:_\{[^}]*\})?(?:\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}){1,2}/g) ?? []) if (p.length >= 8) out.add(p);
  }
  return [...out];
}

const has = (hay: string, term: string) => hay.toLowerCase().includes(term);
const short = (s: string, n = 24) => (Array.from(s).length > n ? Array.from(s).slice(0, n - 1).join("") + "…" : s);

/**
 * The notes that may belong with a discussion in `me` about `words` (the questions, what you are typing, the place),
 * best first, at most `n`. `bodies` = the text of the notes that were read (a few: see attach-notes.ts).
 */
export function rankRelated(me: NoteFacts | null, words: string, others: readonly NoteFacts[], bodies: ReadonlyMap<string, string> = new Map(), n = 8): Related[] {
  const terms = termsOf(words + (me ? "\n" + me.name : "")), formulas = formulasOf(words);
  const linkedBy = new Set(others.filter(o => me && o.links.includes(me.path)).map(o => o.path));
  const out: Related[] = [];
  for (const o of others) {
    if (me && o.path === me.path) continue;
    let score = 0;
    const why: string[] = [];
    const say = (s: number, text: string) => { score += s; if (why.length < 2) why.push(text); };
    if (me?.links.includes(o.path)) say(5, T("这篇笔记链接到它", "this note links to it"));
    if (linkedBy.has(o.path)) say(4, T("它链接到这篇笔记", "it links to this note"));
    const tags = me ? o.tags.filter(t => me.tags.includes(t)) : [];
    if (tags.length) say(3 * Math.min(tags.length, 2), T("同标签 ", "same tag ") + tags.slice(0, 2).join(" "));
    const inName = terms.filter(t => has(o.name, t) || o.aliases.some(a => has(a, t)));
    if (inName.length) say(3 * Math.min(inName.length, 3), T(`标题有「${short(inName.join(""), 10)}」`, `title has “${short(inName.join(" "), 16)}”`));
    const heads = o.headings.filter(h => terms.some(t => has(h, t)));
    if (heads.length) say(2 * Math.min(heads.length, 2), T(`小标题「${short(heads[0], 14)}」`, `heading “${short(heads[0], 18)}”`));
    const body = bodies.get(o.path);
    if (body) {
      const flat = body.replace(/\s+/g, "");
      const f = formulasOf(body).length ? formulas.find(x => flat.includes(x)) : undefined;
      if (f) say(4, T("也有公式 ", "has the formula ") + short(f, 22));
      const hits = terms.filter(t => !inName.includes(t) && has(body, t));
      if (hits.length >= 2) say(Math.min(hits.length * 0.5, 3), T(`正文提到「${short(hits.slice(0, 3).join("、"), 12)}」`, `mentions “${short(hits.slice(0, 3).join(", "), 20)}”`));
    }
    if (score >= 2) out.push({ path: o.path, name: o.name, score, why });
  }
  return out.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, n);
}

/** Which notes to read (their bodies, for words and formulas): the best by what is known without reading, and the latest changed. */
export function worthReading(me: NoteFacts | null, words: string, others: readonly NoteFacts[], n = 60): string[] {
  const first = rankRelated(me, words, others, new Map(), n).map(r => r.path);
  const recent = [...others].filter(o => o.path !== me?.path).sort((a, b) => (b.mtime ?? 0) - (a.mtime ?? 0)).slice(0, n).map(o => o.path);
  return [...new Set([...first, ...recent])];
}
