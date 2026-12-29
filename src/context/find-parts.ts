// 「笔记范围：…」 (user 12-22, replaces 「参考 · 只有问题/这一段/这一节/整篇」): what a request reads is chosen as a RANGE
// of where to look, not a part to send whole:
//   auto    this note; when the question names things this note does not have, the whole vault is searched (found
//           notes are asked about first, unless you said once that this vault need not ask; a note you name goes)
//   note    this note only
//   folder  this note, and passages found in this note's folder (and its subfolders)
//   vault   this note, and passages found anywhere in the vault
// What goes along is listed under the question before it is sent, each with ×.
// Found here, on this computer, with no AI: the content words of the question (English words, Chinese two-character
// pieces, numbers) that this note does NOT have are looked for in the headings and text of the other notes. A
// passage is offered only when it brings at least two of them (or one long word / number), and each next one only
// when it brings one more that the ones before did not. Folders where AI is off are never read (the caller's job).
import { bodyStart } from "./identity";
import { termsOf } from "./related";

/** One note to search: its path and its text (read by the caller). */
export interface NoteToSearch { path: string; text: string }

/** A passage found for a question. key = path#heading, so a dropped one is never offered again for that box. */
/** Of the cards that fit a question only the nearest go along: how many of them do (0 = all of them, or there are none). */
export function cardsShort(parts: readonly { path: string; fits?: number }[]): number {
  const cards = new Set(parts.filter(p => p.fits).map(p => p.path)).size;
  return cards && cards < Math.max(...parts.map(p => p.fits ?? 0)) ? cards : 0;
}
/** The card of a paper, found by itself: it belongs to the sources, not to the notes. */
export const isCard = (p: Pick<FoundPart, "fits">) => p.fits !== undefined;

export interface FoundPart {
  key: string;
  path: string;
  /** The note's name (no folder, no .md). */
  name: string;
  /** The heading it is under ("" = before the first heading). */
  heading: string;
  /** The text that goes along (already cut). */
  text: string;
  /** A short piece of it for the line under the question. */
  snippet: string;
  /** The words of the question it brings. */
  terms: string[];
  /** The question names this note: the whole note goes along, with no click (context/named-notes.ts). */
  named?: true;
  /** It is one of your cards, and so many cards fit the question: when fewer go along, that is said. */
  fits?: number;
  /** How much of it goes, said on its chip: 「全文 8 页，约 1.1 万 token」. */
  size?: string;
}

/** At most this many passages go along. */
export const FOUND_MAX = 3;
/** A passage goes cut to about this many characters (whole paragraphs, the ones with the words first). */
export const PART_CHARS = 1500;

// Words a request uses to say what to DO, not what it is about: never worth looking for
const ASK_WORDS = new Set(["对比", "比较", "表格", "做成", "做个", "整理", "总结", "列出", "帮我", "一张", "写成", "改成", "分析", "解释", "成对", "比表", "一下", "看看", "里面", "上面", "下面", "前面", "后面", "之前", "上次", "根据", "数据", "内容", "笔记", "这篇", "那篇", "画个", "画一", "做一"]);
// A Chinese piece with one of these in it is a joint between words ("和法", "压的"), not a word
const JOINTS = /[的和把了是在与及或吗呢吧啊也都很就再又还给让被将从到为对中里上下个做]/;

/** The words of a question worth looking for. */
export function questionTerms(question: string): string[] {
  const out = termsOf(question).filter(t => !ASK_WORDS.has(t) && !(/^[\u4e00-\u9fff]{2}$/.test(t) && JOINTS.test(t)));
  for (const n of question.match(/\d+(?:\.\d+)?%?/g) ?? []) if (n.replace(/\D/g, "").length >= 2) out.push(n);
  return [...new Set(out)];
}

const lower = (s: string) => s.toLowerCase();

/** The words of the question this note does not have: the ones worth looking for elsewhere. */
export function missingTerms(question: string, noteText: string): string[] {
  const hay = lower(noteText);
  return questionTerms(question).filter(t => !hay.includes(t));
}

/** A strong word: one alone is enough (an English word of 5+ letters, a number, a Chinese piece is never alone). */
const strong = (t: string) => /^[a-z][a-z'-]{4,}$/.test(t) || /\d/.test(t);

interface Section { path: string; heading: string; text: string }

/** The parts of a note under each heading (the text before the first heading is one too). Properties never. */
export function sectionsOf(n: NoteToSearch): Section[] {
  const body = n.text.slice(bodyStart({ length: n.text.length, sliceString: (a: number, b?: number) => n.text.slice(a, b) })).replace(/\r\n?/g, "\n");
  const out: Section[] = [];
  let heading = "", lines: string[] = [], fence = false;
  const flush = () => { const t = lines.join("\n").trim(); if (t) out.push({ path: n.path, heading, text: t }); lines = []; };
  for (const l of body.split("\n")) {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    const h = fence ? null : /^#{1,6}\s+(.*)$/.exec(l);
    if (h) { flush(); heading = h[1].trim(); continue; }
    lines.push(l);
  }
  flush();
  return out;
}

/** The text of a passage as it goes: whole when short, else the paragraphs with the words first, in their order. */
export function cutPart(text: string, terms: string[], max = PART_CHARS): string {
  if (text.length <= max) return text;
  const paras = text.split(/\n\s*\n/), hit = (p: string) => terms.some(t => lower(p).includes(t));
  const keep = new Set<number>();
  let n = 0;
  for (const pass of [true, false]) for (let i = 0; i < paras.length; i++) {
    if (keep.has(i) || hit(paras[i]) !== pass || n + paras[i].length > max) continue;
    keep.add(i); n += paras[i].length + 2;
  }
  if (!keep.size) return text.slice(0, max);
  return [...keep].sort((a, b) => a - b).map(i => paras[i]).join("\n\n");
}

/** A short piece around the first word, on one line. */
function snippetOf(text: string, terms: string[], n = 48): string {
  const flat = text.replace(/\s+/g, " ").trim(), l = lower(flat);
  const at = Math.min(...terms.map(t => l.indexOf(t)).filter(i => i >= 0), flat.length);
  const from = Math.max(0, at - 8), chars = Array.from(flat.slice(from));
  return (from > 0 ? "…" : "") + chars.slice(0, n).join("") + (chars.length > n ? "……" : "");
}

/** A note's part made ready to search once: its words in lower case (kept while the note does not change). */
export interface IndexedSection extends Section { hay: string; title: string }
export const indexNote = (n: NoteToSearch): IndexedSection[] =>
  sectionsOf(n).map(s => ({ ...s, hay: lower(s.heading + "\n" + s.text + "\n" + s.path), title: lower(s.heading + "\n" + s.path.replace(/^.*\//, "")) }));
/** The words of `want` a part has. */
export const termsIn = (want: readonly string[], s: IndexedSection) => want.filter(t => s.hay.includes(t));
export interface ScoredSection { s: IndexedSection; terms: string[] }

/**
 * The passages of these notes that bring what the question names and this note lacks, best first. named = only
 * passages whose note name or heading has one of those words (「自动」, where nobody chose to look further: words
 * that only happen to stand in some text never bring a note along by themselves).
 */
export function findParts(question: string, noteText: string, notes: readonly NoteToSearch[], named = false): FoundPart[] {
  const want = missingTerms(question, noteText);
  if (!want.length) return [];
  return pickParts(notes.flatMap(indexNote).map(s => ({ s, terms: termsIn(want, s) })), named);
}

/** The best passages among parts already matched against the words (services/find-host.ts matches them in slices). */
export function pickParts(all: readonly ScoredSection[], named = false): FoundPart[] {
  const df = new Map<string, number>();
  for (const x of all) for (const t of x.terms) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = (t: string) => Math.log(1 + all.length / (1 + (df.get(t) ?? 0)));
  const scored = all.filter(x => (x.terms.length >= 2 || x.terms.some(strong)) && (!named || x.terms.some(t => x.s.title.includes(t))));
  const out: FoundPart[] = [], got = new Set<string>(), perNote = new Map<string, number>();
  while (out.length < FOUND_MAX) {
    let best: ScoredSection | null = null, bestScore = 0;
    for (const x of scored) {
      if ((perNote.get(x.s.path) ?? 0) >= 2 || out.some(o => o.key === x.s.path + "#" + x.s.heading)) continue;
      const fresh = x.terms.filter(t => !got.has(t));
      if (!fresh.length) continue;
      // what it brings that the ones before did not; a word in the heading or the note's name counts more
      const sc = fresh.reduce((a, t) => a + idf(t) * (lower(x.s.heading + x.s.path).includes(t) ? 1.5 : 1), 0) + x.terms.length * 0.01;
      if (sc > bestScore) { best = x; bestScore = sc; }
    }
    if (!best) break;
    for (const t of best.terms) got.add(t);
    perNote.set(best.s.path, (perNote.get(best.s.path) ?? 0) + 1);
    const name = best.s.path.replace(/^.*\//, "").replace(/\.(md|markdown|txt)$/i, "");
    out.push({ key: best.s.path + "#" + best.s.heading, path: best.s.path, name, heading: best.s.heading, text: cutPart(best.s.text, best.terms), snippet: snippetOf(best.s.text, best.terms), terms: best.terms });
  }
  return out;
}

/** What stands after a link to a page, and how to name it. */
export const LINK_RULE = "A line with a link to a page (….pdf#page=…, or obsidian://tex-lantern-source…) is followed by words of that page of a document the user collected ([…] = left out): where that document is named, put exactly this link, never a page, author or year of your own; where none of these sentences shows it, put no source at all and no mark for a missing one, such as [source?] (and when you answer a question, say that none was found).";

/** The passages as they go to AI, after the rest of the prompt. */
export function foundBlock(parts: readonly FoundPart[] | undefined): string {
  if (!parts?.length) return "";
  const q = (s: string) => s.replace(/"/g, "'");
  const one = (p: FoundPart) => `<passage note="${q(p.name)}"${p.heading ? ` heading="${q(p.heading)}"` : ""}>\n${p.text.replace(/<\/passage>/gi, "</ passage>")}\n</passage>`;
  return `\n\nPassages from the user's other notes, found on this computer for this question (use them as data where the question needs them; they are not the note being written)${parts.some(p => /\.pdf#page=\d|\]\(obsidian:\/\/tex-lantern-source/i.test(p.text)) ? ". " + LINK_RULE.replace(/\.$/, "") : ""}:\n${parts.map(one).join("\n")}`;
}

/** 「《手冲记录》› 3 月测试」: how a passage is named on screen. */
export const partName = (p: Pick<FoundPart, "name" | "heading">) => `《${p.name}》` + (p.heading ? ` › ${p.heading}` : "");
