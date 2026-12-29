// The card of one document (0.5.5 整理资料): an ordinary note whose properties are the row of the table. AI's columns
// are filled once and never again by itself; 我的笔记 and the text of the card are yours alone. Pure.
import { PARTS, type PartName } from "./ask";
import { everyNumber, standsIn } from "../core/facts";
import { unmarked } from "./beside";
import type { Checked, FlowStep, Item, Quote } from "./check";
import { type Outline, figName } from "./outline";
import { cleanWords, readLink, sourceLink } from "./link";
import { accented } from "./pdf-text";
import { PREFIX, TAGS, topicTag } from "./topic";

/** The properties of a card, in the language the cards were begun in. */
export interface Fields extends Record<PartName, string> { source: string; by: string; data: string; use: string; topic: string; proof: string; doi: string; file: string; read: string; id: string; /** The papers of yours it is meant for: links to their project notes. Yours, like 我的笔记. */ project: string; /** Its own number: stays when the file is changed, renamed or put in place of another. */ uid: string; /** Card version 2 (user 12-28). */ outline: string; figures: string; keywords: string; /** What the cells said when they were compared (papers/edits.ts). */ check: string }
export const FIELDS: Record<"zh" | "en", Fields> = {
  zh: { source: "资料", by: "作者和年份", question: "研究问题", finding: "核心结论", method: "研究方法", data: "关键数据", limits: "局限性", use: "我的笔记", topic: TAGS, proof: "原文依据", doi: "DOI", file: "原文件", read: "读了哪几页", id: "文件指纹", project: "项目", uid: "资料编号", check: "核对记录", about: "文章概要", outline: "文章结构", figures: "原图与原表", keywords: "关键词" },
  en: { source: "Source", by: "Author and year", question: "Question", finding: "Main result", method: "Method", data: "Key data", limits: "Limitations", use: "My notes", topic: TAGS, proof: "Quoted from", doi: "DOI", file: "Original file", read: "Pages read", id: "File fingerprint", project: "Projects", uid: "Source number", check: "Compared", about: "Overview", outline: "Structure", figures: "Figures and tables", keywords: "Keywords" },
};
export type Lang = keyof typeof FIELDS;
/** …in cards from before the first release (papers/names.ts): the table of cards from then. */
const oldNames = (l: Lang): Fields => ({ ...FIELDS[l], ...(l === "zh" ? { source: "论文", use: "对我的用途" } : { source: "Paper", use: "Use to me" }) });
/** Looks for the plugin's own style of a card (styles/76-papers.css). */
export const CARD_CLASS = "tl-source-card";
/** Cards there are already say which language this folder is in; none = the one you use now. */
export const fieldsOf = (cards: readonly Record<string, unknown>[], now: Lang): Lang => (["zh", "en"] as const).find(l => cards.some(c => FIELDS[l].source in c)) ?? now;

/** What is known of a document, ready to be a card. */
export interface Draft extends Omit<Checked, "wrong"> {
  /** What AI wrote and did not hold: its part is empty for another reason than "not found". */
  wrong?: readonly string[];
  /** Where it is (in the vault, or on this computer), and what its links go to (papers/link.ts). */
  path: string;
  link: string;
  doi: string;
  /** Its file name, for one that is not in the vault: without the plugin its link opens nothing, so the card says which file it was. */
  file?: string;
  /** Its content told by a fingerprint: known again under another name, on another device. */
  id: string;
  count: number;
  /** The pages that were read, all of them or in part ([] = none: a scan). */
  read: number[];
  /** Every word of it was read. */
  all?: boolean;
  /** Its headings, figures and tables, as the plugin found them in its text (papers/outline.ts). */
  outline?: Outline;
}

const base = (path: string) => (path.split(/[\\/]/).pop() ?? path).replace(/\.[^.]+$/, "");
/** Letters no file name or link may have. */
const plain = (s: string) => s.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+|\.+$/g, "");
const LONG = 40;
function short(title: string): string {
  const head = plain(title.split(/\s*[:：—]\s*/)[0].length >= 6 ? title.split(/\s*[:：—]\s*/)[0] : title);
  if (head.length <= LONG) return head;
  const cut = head.slice(0, LONG), space = cut.lastIndexOf(" ");
  return (space > LONG / 2 ? cut.slice(0, space) : cut).trim();
}
/** Printed in capitals beside a first name ("Jane SMITH-LEE"): written as a name is. One word alone may be an institute ("NASA"): as it is. */
const written = (name: string, whole: string) => (name !== whole && name.length > 1 && name === name.toUpperCase() && name !== name.toLowerCase() && !name.includes(".") ? name.toLowerCase().replace(/(^|[^\p{L}\p{M}])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : name);
/** "Jane A. Smith" → Smith, "Smith, J." → Smith, 张三 → 张三. */
export function family(printed: string): string {
  const author = accented(printed);
  const a = plain(author.replace(/\bet al\.?/i, "").replace(/[\d*†‡]+$/, ""));
  if (/[\u3400-\u9fff]/.test(a)) return a.replace(/\s+/g, "");
  const [before, after] = author.split(",");
  if (after?.trim() && before.trim().split(/\s+/).length <= 2) return written(plain(before), a);
  return written(a.split(" ").pop() ?? a, a);
}
/** How it is spoken of: 「作者 年份」, or the name of its file where nobody is printed on it. */
export const shownName = (d: Pick<Draft, "author" | "year" | "title" | "path">) => [family(d.author), d.year].filter(Boolean).join(" ") && d.author ? [family(d.author), d.year].filter(Boolean).join(" ") : d.title ? short(d.title) : base(d.path);
/** The name of its card: 「作者 年份 短标题」. */
export function cardName(d: Pick<Draft, "author" | "year" | "title" | "path">, taken: (name: string) => boolean): string {
  const name = plain([d.author && d.title ? family(d.author) : "", d.author && d.title ? d.year : "", d.title ? short(d.title) : base(d.path)].filter(Boolean).join(" ")) || "card";
  if (!taken(name)) return name;
  for (let n = 2; ; n++) if (!taken(`${name} ${n}`)) return `${name} ${n}`;
}

export const pageWord = (l: Lang, from: number, to?: number) => (l === "zh" ? `第 ${from}${to ? `–${to}` : ""} 页` : to ? `pp. ${from}–${to}` : `p. ${from}`);
/** The page of a sentence, with the number the journal printed on it where that is another one: 「第 1 页（刊印 149）」. `inside` = in brackets already. */
export function quotePage(l: Lang, q: Pick<Quote, "page" | "pageEnd" | "print">, inside = false): string {
  const at = pageWord(l, q.page, q.pageEnd), to = q.print && q.pageEnd ? `–${q.print + q.pageEnd - q.page}` : "";
  if (!q.print) return at;
  return l === "zh" ? (inside ? `${at}，刊印 ${q.print}${to}` : `${at}（刊印 ${q.print}${to}）`) : inside ? `${at}, printed ${q.print}${to}` : `${at} (printed ${q.print}${to})`;
}
/** [1, 2, 3, 14] → "1–3, 14". */
export function pageList(ns: readonly number[]): string {
  const out: [number, number][] = [];
  for (const n of [...ns].sort((a, b) => a - b)) { const l = out[out.length - 1]; if (l && n === l[1] + 1) l[1] = n; else out.push([n, n]); }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(", ");
}
/** What a card says of the pages that were read: of most only the parts that matter. */
const readWords = (d: Pick<Draft, "read" | "count" | "all">, zh: boolean) => d.all ? (zh ? `全文，共 ${d.count} 页` : `All ${d.count} pages`) : zh ? `第 ${pageList(d.read)} 页里的有关段落，共 ${d.count} 页` : `Parts of pages ${pageList(d.read)}, of ${d.count}`;
/** …read back, however it was written: [1, 2, 3, 14]. */
export function pagesOf(said: string, count: number): number[] {
  if (/^(?:全文|All )/.test(said)) return Array.from({ length: count }, (_, i) => i + 1);
  return (/\d+(?:–\d+)?(?:, \d+(?:–\d+)?)*/.exec(said)?.[0] ?? "").split(", ").flatMap(x => { const [a, b = a] = x.split("–").map(Number); return a && b < 10000 ? Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i) : []; });
}

/** What was looked for and is not on the card. (That AI named no limitation says nothing of whether the paper has one: the card never says so, user 12-29.) */
export const missing = (d: Draft): (PartName | "data")[] => (d.read.length ? ([...PARTS, "data"] as const).filter(p => p !== "about" && (p === "data" ? !d.data.length : !d[p].say)) : []);

/** The sentences a card rests on, each once, with what they are for. */
function proofs(d: Draft, l: Lang): { what: string; q: Quote }[] {
  const f = FIELDS[l], out: { what: string; q: Quote }[] = [];
  for (const [what, q] of [...(["finding", "about", "question", "method", "limits"] as const).flatMap(p => d[p].quotes.map(q => [f[p], q] as const)), ...d.data.flatMap(x => x.quotes.map(q => [f.data, q] as const))]) if (q.text && !out.some(x => x.q.text === q.text)) out.push({ what, q });
  return out;
}

/** A DOI as an ordinary link: it opens with or without the plugin. */
const doiLink = (doi: string) => `[${doi}](https://doi.org/${encodeURI(doi).replace(/[()<>]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase())})`;
/** The DOI of a card, from its link or as you typed it. */
export const doiOf = (v: unknown): string => (typeof v === "string" ? /10\.\d{4,9}\/[^\s\]]+/.exec(/^\[([^\]]+)\]/.exec(v)?.[1] ?? v)?.[0] ?? "" : "");

/** The sentence of a line that has its numbers (the most of them): its link goes there (user 12-29: it went to the first one, whatever that said). */
function quoteOf(x: Item): Quote | undefined {
  const nums = everyNumber(unmarked(x.say)), has = (q: Quote) => { const there = everyNumber(q.text); return nums.filter(n => standsIn(n, there)).length; }, most = Math.max(0, ...x.quotes.map(has));
  return x.quotes.find(q => has(q) === most);
}

/** What the properties of a card say. AI's part only: what is yours is not in here. */
export function cardData(d: Draft, l: Lang): Record<string, unknown> {
  const f = FIELDS[l], zh = l === "zh", none = missing(d), lost = none.filter(p => d.wrong?.some(w => w.startsWith(p + ","))), never = none.filter(p => p !== "limits" && !lost.includes(p)), title = cleanWords(d.title || base(d.path));
  const at = (q: Quote) => quotePage(l, q, true);
  const read = !d.read.length ? (zh ? "没有文字，没读" : "no text in it, not read")
    : readWords(d, zh) + (never.length ? (zh ? `，没找到：${never.map(p => f[p]).join("、")}` : `; not found: ${never.map(p => f[p]).join(", ")}`) : "") + (lost.length ? (zh ? `，和原文没对上，所以空着：${lost.map(p => f[p]).join("、")}` : `; did not hold against the document, so left empty: ${lost.map(p => f[p]).join(", ")}`) : "");
  const by = [d.author, d.year, d.venue].filter(Boolean).join(" · "), page = (a: number, b: number) => pageWord(l, a, b > a ? b : undefined), sep = zh ? "，" : ", ";
  const figs = (list: readonly { kind: "fig" | "table"; n: string }[]) => list.map(x => figName(x, zh)).join(zh ? "、" : ", ");
  // The parts of version 2 that have nothing to say are not written at all: nothing empty to look at, with the plugin or without
  const outline = (d.outline?.sections ?? []).map(x => sourceLink(d.link, x.page, cleanWords(`${x.level === 2 ? "· " : ""}${x.name}${zh ? "（" : " ("}${x.figs.length ? figs(x.figs) + sep : ""}${page(x.page, x.to)}${zh ? "）" : ")"}`)));
  const figures = (d.outline?.figures ?? []).map(x => sourceLink(d.link, x.page, cleanWords(`${figName(x, zh)} · ${x.caption}${zh ? "（" : " ("}${page(x.page, x.page)}${zh ? "）" : ")"}`)));
  return {
    // (the year stands once: beside who wrote it, or after the title where nobody is named)
    [f.source]: sourceLink(d.link, undefined, title + (d.year && !d.author ? (zh ? `（${d.year}）` : ` (${d.year})`) : "")),
    [f.by]: by,
    ...Object.fromEntries(PARTS.filter(p => p !== "about" || d.about.say).map(p => [f[p], d[p].say])),
    ...(outline.length ? { [f.outline]: outline } : {}), ...(figures.length ? { [f.figures]: figures } : {}), ...(d.keywords.length ? { [f.keywords]: d.keywords.map(cleanWords) } : {}),
    [f.data]: d.data.map(x => { const q = quoteOf(x); return q ? sourceLink(d.link, q.page, cleanWords(x.say) + (zh ? `（${at(q)}）` : ` (${at(q)})`), q.spot) : cleanWords(x.say); }),
    [f.topic]: [topicTag(d.topic)].filter(Boolean),
    [f.proof]: proofs(d, l).map(({ what, q }) => { const words = `${what}${zh ? "，" : ", "}${quotePage(l, q)}${zh ? "：" : ": "}“${q.text}”`; return cleanWords(words) === words ? sourceLink(d.link, q.page, words, q.spot) : words; }),
    ...(d.doi ? { [f.doi]: doiLink(d.doi) } : {}),
    ...(d.file ? { [f.file]: zh ? `${d.file}（在电脑上，不在笔记库里）` : `${d.file} (on the computer, not in the vault)` } : {}),
    [f.read]: read,
    [f.id]: d.id,
  };
}
/** What a source is told by, whatever becomes of its name, its place and its content; a card from before has only its fingerprint. */
export const uidOf = (data: Record<string, unknown>): string => { for (const f of Object.values(FIELDS)) for (const k of [f.uid, f.id]) if (typeof data[k] === "string" && data[k]) return data[k]; return ""; };
export const newUid = (): string => [...crypto.getRandomValues(new Uint8Array(10))].map(b => (b % 36).toString(36)).join("");
/** A new card: AI's part, and the place for yours. */
export function newCard(d: Draft, l: Lang, uid = newUid()): Record<string, unknown> {
  const f = FIELDS[l], all = cardData(d, l), order = [f.source, f.by, f.finding, f.data, f.use, f.project, f.about, f.question, f.outline, f.figures, f.method, f.limits, f.proof, f.keywords, f.topic, f.doi, f.file, f.read, f.id, f.uid];
  return { cssclasses: CARD_CLASS, ...Object.fromEntries(order.filter(k => k === f.use || k === f.project || k === f.uid || k in all).map(k => [k, k === f.uid ? uid : k === f.project ? [] : all[k] ?? ""])) };
}
const inBox = (s: string) => s.replace(/["`]/g, "'").replace(/#/g, "#35;").replace(/</g, "#lt;").replace(/>/g, "#gt;").replace(/\s+/g, " ").trim();
/**
 * 研究流程 (a name for an experiment and for a calculation as well) as a note keeps it: Mermaid in a callout Obsidian folds by itself, each step with its page under it ("" = the
 * document describes no procedure). Written once, into the text of a new card; said to be AI's arrangement, not a figure of the paper.
 */
export function flowNote(flow: readonly FlowStep[], l: Lang): string {
  if (flow.length < 2) return "";
  const zh = l === "zh", boxes = flow.map((x, i) => `  s${i + 1}["${inBox(x.say)}${x.quotes[0] ? `<br/>${pageWord(l, x.quotes[0].page)}` : ""}"]`), arrows = flow.flatMap((x, i) => x.after.map(a => `  s${a + 1} --> s${i + 1}`));
  const lines = [`[!note]- ${zh ? "研究流程（AI 整理）" : "How the work went (arranged by AI)"}`, "```mermaid", "flowchart TD", ...boxes, ...arrows, "```",
    zh ? "这张图是 AI 按论文里的句子整理的，不是论文的原图；每一步下面是它在论文里的页码。" : "Arranged by AI from sentences of the paper, not a figure of the paper; under each step is its page there."];
  return lines.map(x => "> " + x).join("\n") + "\n";
}

/** Where the document of this card is (null = this is no card). */
export function cardLink(data: Record<string, unknown> | undefined): { link: string; words: string } | null {
  for (const f of Object.values(FIELDS)) { const v = data?.[f.source]; if (typeof v === "string" && f.finding in data!) return readLink(v); }
  return null;
}

/** Is this .base the table of the cards (yours may have other columns by now)? */
export const isTable = (text: string) => [...Object.values(FIELDS), oldNames("zh"), oldNames("en")].some(f => text.includes(f.source) && (text.includes(f.id) || text.includes(f.finding)));
/** The table of all cards, for Obsidian's own Bases: made once, never written again (you may change it as you like). A card stays in it wherever you move it, also when you rename their folder. */
export function baseFile(folder: string, l: Lang, old = false): string {
  const f = old ? oldNames(l) : FIELDS[l], zh = l === "zh", q = (s: string) => `'${s.replace(/'/g, "''")}'`;
  // The broad name of its topic: of the first tag with two levels, whatever tags of your own stand beside it
  const two = `file.tags.filter(value.toString().contains("/"))`, broad = `if(file.tags.isEmpty(), "${zh ? "没有主题" : "No topic"}", if(${two}.isEmpty(), file.tags, ${two})[0].toString().replace("#", "").replace("${zh ? PREFIX.zh : PREFIX.en}", "").split("/")[0])`;
  // (who and when: an answer names a source so, user 12-29)
  const columns = [["note." + f.source, 260], ["note." + f.by, 170], ["formula.file", 130], ["formula.card", 96], ["note." + f.finding, 300], ["note." + f.use, 220], ["note." + f.project, 140]] as const;
  // The name its file has now (Obsidian keeps the link up to date): so a PDF in the list on the left is found here (user 12-29)
  const doc = `note[${JSON.stringify(f.source)}]`, file = `if(${doc}.asFile(), ${doc}.asFile().basename, note[${JSON.stringify(f.file)}])`;
  const view = (name: string, more: string) => `  - type: table\n    name: ${name}\n    rowHeight: medium\n${more}    order:\n${columns.map(([p]) => `      - ${q(p)}\n`).join("")}    columnSize:\n${columns.map(([p, w]) => `      ${q(p)}: ${w}\n`).join("")}`;
  return `filters:\n  and:\n    - ${q(`!note[${JSON.stringify(f.source)}].isEmpty()`)}\n    - ${q(`file.hasProperty(${JSON.stringify(f.id)}) || file.inFolder(${JSON.stringify(folder)})`)}\nformulas:\n  card: link(file, icon("panel-right"))\n  file: ${q(file)}\n  topic: ${q(broad)}\nproperties:\n  ${q("note." + f.source)}:\n    displayName: ${FIELDS[l].source}\n  ${q("note." + f.use)}:\n    displayName: ${FIELDS[l].use}\n  formula.file:\n    displayName: ${zh ? "文件" : "File"}\n  formula.card:\n    displayName: ${zh ? "卡片" : "Card"}\n  formula.topic:\n    displayName: ${zh ? "主题" : "Topic"}\nviews:\n`
    + view(zh ? "全部资料" : "All sources", `    sort:\n      - property: file.ctime\n        direction: DESC\n`)
    + view(zh ? "按主题" : "By topic", `    groupBy:\n      property: formula.topic\n      direction: ASC\n`);
}
