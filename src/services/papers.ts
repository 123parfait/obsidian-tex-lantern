// 整理资料 (0.5.5): one document → one card. Read here, asked, compared with its pages (papers/check.ts), shown to you,
// and only when you accept it a card is made. Nothing is written before that; the document itself is never touched.
import { type App, Notice, TFile, normalizePath, stringifyYaml } from "obsidian";
import type { AskHow } from "../ai/client";
import { aiOffFor } from "../context/privacy";
import { LANG, T } from "../i18n";
import { PARTS, paperPrompt, readReply } from "../papers/ask";
import { type Draft, FIELDS, type Fields, type Lang, baseFile, isTable, cardData, cardLink, cardName, doiOf, fieldsOf, flowNote, newCard, pageList } from "../papers/card";
import { type Checked, better, checkReply, nothing, stillHolds } from "../papers/check";
import { type Work, cardTakes, maybeSame, roughly, workOf } from "../papers/many";
import { marksOf, oldTopic, update } from "../papers/edits";
import { type Lines, merge, onCard, settled, topicOn } from "../papers/merge";
import { mustHave } from "../papers/must";
import { type Page, SCAN, doiIn, letters, readable } from "../papers/pdf-text";
import { type Picked, forCard, full, lookAt } from "../papers/sections";
import { outlineOf } from "../papers/outline";
import { type Style, editCard, inStyle, styleOf } from "../papers/names";
import { PREFIX, TAGS, asThere, tagsOf, topicsIn } from "../papers/topic";
import { propsOf } from "./card-face";
import { freePath, libraryFolder, makeFolder, ownFolder } from "./own-folder";
import { type Doc, keepPlace, keepSize, linkFor, pathOf } from "./pdf-docs";
import { type PdfFile, openPdf } from "./pdf-file";

export interface PapersHost {
  app: App;
  settings(): { paperFolder: string; aiOffPaths: string[] };
  ask(prompt: string, how: AskHow): Promise<string>;
  mayAsk(): boolean;
}
export interface Card { file: TFile; data: Record<string, unknown> }
/** What came of reading one: a card to look at, or why there is none. new = a topic none of your cards has yet. */
export interface Result extends Draft { newTopic: boolean; /** Every word of it was read. */ all: boolean; /** So many of its pages have no text (a picture, a blank one): all the others were read, there is nothing more to read. */ blank?: number; /** Put together with what there is already (a card, or what was read before and not saved yet), line by line. */ lines?: Lines; old?: Record<string, unknown>; /** What did not hold (in English, for the log only); [] = all of it does. */ wrong: string[] }
export type Trouble = "off" | "no-ai" | "password" | "broken" | "no-reader" | "stopped";
export interface ReadOpts { /** What its card says already, all of it is kept (papers/merge.ts). */ old?: Record<string, unknown>; /** All of its pages, not only the first ones and the conclusion. */ all?: boolean; /** Topics besides those of your cards. */ topics?: string[]; step?: (say: string) => void; onStop?: (stop: () => void) => void }

const TIME = 180000;
const TABLE: Record<Lang, string> = { zh: "资料表", en: "Sources" };
export const PDF = /\.pdf$/i;

/** The names on this very card: two devices in two languages may have made one each before they knew of each other. */
const namesOn = (data: Record<string, unknown>, other: Lang): Lang => (["zh", "en"] as const).find(l => FIELDS[l].source in data && FIELDS[l].id in data) ?? other;
const withMarks = (card: Record<string, unknown>, l: Lang) => ({ ...card, [FIELDS[l].check]: marksOf(card, l) });

export class Papers {
  constructor(private h: PapersHost) {}
  private get app() { return this.h.app; }

  /** Where new cards go. Gone from there (moved while Obsidian was closed, or on another device): where your cards are now. */
  folder(): string {
    const folder = normalizePath(this.h.settings().paperFolder || ownFolder(this.app, "sources"));
    if (this.app.vault.getAbstractFileByPath(folder)) return folder;
    const last = this.made().sort((a, b) => b.file.stat.ctime - a.file.stat.ctime)[0];
    return last?.file.parent && !last.file.parent.isRoot() ? last.file.parent.path : folder;
  }
  /** Every card made here, wherever you put it since: told by the fingerprint on it. */
  private made(): Card[] {
    return this.app.vault.getMarkdownFiles().flatMap(file => { const data = propsOf(this.app, file); return data && (["zh", "en"] as const).some(l => FIELDS[l].source in data && FIELDS[l].id in data) ? [{ file, data }] : []; });
  }

  /** The cards there are, and in their folder also those you made by hand. */
  cards(): Card[] {
    const root = this.folder() + "/", out = this.made(), had = new Set(out.map(c => c.file.path));
    for (const file of this.app.vault.getMarkdownFiles()) {
      const data = file.path.startsWith(root) && !had.has(file.path) ? propsOf(this.app, file) : undefined;
      if (data && (FIELDS.zh.source in data || FIELDS.en.source in data)) out.push({ file, data });
    }
    return out;
  }
  lang(cards = this.cards()): Lang { return fieldsOf(cards.map(c => c.data), LANG === "zh" ? "zh" : "en"); }
  /** How the cards there are were written (papers/names.ts): told by the raw ones, as they stand in their files. */
  style(cards = this.cards()): Style { return styleOf(cards.map(c => (this.app.metadataCache.getFileCache(c.file)?.frontmatter) ?? c.data)); }
  fields(): Fields { return FIELDS[this.lang()]; }
  /** The topics of your cards, as AI may see them: none of a folder AI is off in. */
  topics(cards = this.cards()): string[] {
    const off = this.h.settings().aiOffPaths;
    return [...new Set(cards.filter(c => !aiOffFor(c.file.path, off)).flatMap(c => topicsIn(tagsOf(c.data[TAGS]))))];
  }
  /** The card this content has already, or the one of this very file (its content is another one now). */
  known(id: string, path: string): { card: Card; is: "same" | "changed" | "empty" | "yours" } | null {
    const all = this.index(), same = all.ids.get(id), at = same ?? all.paths.get(path);
    if (!at) return null;
    // (a card you made by hand has no fingerprint yet: with nothing said on it, it is filled in; your words stay)
    const f = FIELDS[namesOn(at.data, this.lang())], own = !at.data[f.id];
    return { card: at, is: same ? "same" : !own ? "changed" : PARTS.some(p => at.data[f[p]]) ? "yours" : "empty" };
  }
  /** All cards by the content they were made of, and by the file their source link leads to. */
  index(): { ids: Map<string, Card>; paths: Map<string, Card> } {
    const cards = this.cards(), l = this.lang(cards), ids = new Map<string, Card>(), paths = new Map<string, Card>();
    for (const c of cards) {
      const id = c.data[FIELDS[namesOn(c.data, l)].id], to = cardLink(c.data), path = to && pathOf(this.app, to.link, c.file.path);
      if (typeof id === "string" && !ids.has(id)) ids.set(id, c);
      if (path && !paths.has(path)) paths.set(path, c);
    }
    return { ids, paths };
  }
  /** Your cards as works, and the one this document may be (another copy, its preprint): told, never put together. */
  works(): Work[] { const cards = this.cards(), l = this.lang(cards); return cards.map(c => ({ name: c.file.basename, doi: doiOf(c.data[FIELDS[namesOn(c.data, l)].doi]) })); }
  like(d: Draft): string { return maybeSame(workOf(d), this.works())?.name ?? ""; }
  /** What a card links it with. */
  link(d: Pick<Doc, "path" | "name" | "outside">, id: string): string { return linkFor(this.app, d, id, this.folder() + "/x.md"); }
  /** What is read of it, looked for on this device: the whole of a paper of usual length, else its parts; `all` = every page, however long. */
  async parts(pdf: PdfFile, all: boolean, stopped: () => boolean): Promise<Picked & { pages: Page[]; /** Every page that was looked through on this device. */ every: Page[] }> {
    const pages: Page[] = [], ns = all ? Array.from({ length: pdf.count }, (_, i) => i + 1) : lookAt(pdf.count);
    for (const n of ns) { if (stopped()) break; const text = await pdf.page(n); if (readable(text)) pages.push({ n, text }); }
    if (pages.reduce((n, p) => n + letters(p.text), 0) < SCAN) return { pages: [], every: [], send: [], whole: false, none: [] };
    if (all) return { pages, every: pages, send: pages, ...full(pages, pdf.count), none: [] };
    const got = forCard(pages, pdf.count, ns.length === pdf.count), sent = new Set(got.send.map(p => p.n));
    return { ...got, pages: pages.filter(p => sent.has(p.n)), every: pages };
  }

  /** Read it, ask AI once (and once more when what it found does not hold), compare. Throws what the AI service says went wrong. */
  async read(doc: Doc, pdf: PdfFile, o: ReadOpts = {}): Promise<Result | Trouble> {
    if (!doc.outside && aiOffFor(doc.path, this.h.settings().aiOffPaths)) return "off";
    if (!this.h.mayAsk()) return "no-ai";
    let stopped = false, stop: () => void = () => {};
    o.onStop?.(() => { stopped = true; stop(); });
    const { pages, every, send, whole, blank = 0 } = await this.parts(pdf, !!o.all, () => stopped);
    if (stopped) return "stopped";
    const cards = this.cards(), mine = this.topics(cards), topics = [...new Set([...mine, ...(o.topics ?? [])])];
    const base = { path: doc.path, ...(doc.outside ? { file: doc.name } : {}), link: this.link(doc, pdf.id), doi: doiIn(pages.find(p => p.n === 1)?.text ?? ""), id: pdf.id, count: pdf.count, read: pages.map(p => p.n) };
    // A scan has nothing to compare with: its card stays empty, for you to fill in
    if (!pages.length) return { ...base, ...nothing(["no text"]), newTopic: false, all: false };
    const about = cardTakes(send);
    o.step?.(whole || blank ? T(`正在读全文 ${pdf.count} 页，约 ${roughly(about, true)} token…`, `Reading all ${pdf.count} pages, about ${roughly(about, false)} tokens…`) : T(`正在读第 ${pageList(base.read)} 页，约 ${roughly(about, true)} token…`, `Reading page ${pageList(base.read)}, about ${roughly(about, false)} tokens…`));
    const must = mustHave(pages);
    const once = async (wrong: readonly string[]): Promise<Checked> => {
      const raw = await this.h.ask(paperPrompt({ pages: send, whole, count: pdf.count, lang: this.lang(cards) === "zh" ? "Chinese" : "English", topics, must }, wrong),
        { kind: "manual", timeoutMs: TIME, parallel: true, effort: "low", maxTokens: 5000, onStop: f => { stop = f; } });
      const reply = readReply(raw);
      return reply ? checkReply(reply, { pages, whole, info: pdf.info }) : nothing(["your reply was not the JSON that was asked for"]);
    };
    let best: Checked;
    try {
      best = await once([]);
      if (!best.finding.say && !stopped) {
        o.step?.(T("和原文对不上，正在重新核对…", "It did not match the document, checking again…"));
        const again = await once(best.wrong.slice(0, 12)).catch(() => null);
        if (again) best = better(best, again);
      }
    } catch (e) { if (stopped) return "stopped"; throw e; }
    const shift = await pdf.printed();
    for (const q of [...PARTS.flatMap(p => best[p].quotes), ...best.data.flatMap(d => d.quotes), ...best.flow.flatMap(d => d.quotes)]) { q.spot = await pdf.spot(q.page, q.text, q.pageEnd); if (shift && q.page + shift > 0) q.print = q.page + shift; }
    if (stopped) return "stopped";
    best.topic = asThere(best.topic, topics);
    // Its headings, figures and tables: found in its text here, nothing of it asked of AI
    const outline = outlineOf(every);
    const r: Result = { ...base, ...best, all: whole, ...(blank ? { blank } : {}), newTopic: !!best.topic && !mine.includes(best.topic), ...(outline.sections.length || outline.figures.length ? { outline } : {}) };
    if (!o.old) return r;
    const had = topicOn(o.old, namesOn(o.old, this.lang()));
    return { ...r, ...(had ? { topic: had, newTopic: false } : {}), old: o.old, lines: await this.together(o.old, r, pdf, pages) };
  }
  /** What was read now and what its card says: each line of the card is looked up in the document again. */
  private async together(old: Record<string, unknown>, r: Result, pdf: PdfFile, pages: Page[]): Promise<Lines> {
    const l = namesOn(old, this.lang()), said = onCard(old, l).quotes.map(x => x.q), all = [...pages];
    for (const n of new Set(said.flatMap(q => (q.pageEnd ? [q.page, q.pageEnd] : [q.page])))) if (n <= pdf.count && !all.some(p => p.n === n)) { const text = await pdf.page(n); if (readable(text)) all.push({ n, text }); }
    all.sort((a, b) => a.n - b.n);
    return merge(old, r, l, (row, x) => stillHolds(row, x.say, x.quotes, said, { pages: all, whole: r.all }));
  }

  async open(doc: Doc): Promise<PdfFile | "password" | "broken" | "off"> {
    const pdf = await openPdf(await doc.data());
    if (typeof pdf !== "string") { keepSize(pdf.id, doc); if (doc.outside) keepPlace(pdf.id, doc.path); }
    return pdf;
  }

  /** What would be written now, as you left its lines. */
  private left(r: Draft & Pick<Result, "lines" | "old">): Draft { return r.lines && r.old ? settled(r, r.old, namesOn(r.old, this.lang()), r.lines) : r; }
  /** The properties of its card as they are, with what was read and not saved yet: what a further reading adds to. */
  sofar(r: Result | null, card?: TFile): Record<string, unknown> | undefined {
    const had = card && propsOf(this.app, card);
    if (!r) return had;
    const l = namesOn(had ?? {}, this.lang()), now = cardData(this.left(r), l);
    return had ? { ...had, ...update(had, now, l) } : withMarks(now, l);
  }

  /** You accepted it: a new card, or AI's columns of the card it has (never yours, never one you changed, never the text of the card). */
  async save(r: Draft & Pick<Result, "lines" | "old">, over?: TFile): Promise<TFile> {
    const d = this.left(r), cards = this.cards(), l = this.lang(cards), folder = this.folder();
    if (over) {
      await this.app.fileManager.processFrontMatter(over, (fm: Record<string, unknown>) => editCard(fm, c => { const own = namesOn(c, l), gone = oldTopic(c, own), now = inStyle(cardData(d, own), { ...this.style(cards), old: false }, PREFIX[own]); for (const [k, v] of Object.entries(update(c, now, own))) if (k !== "cssclasses" && (v !== "" || !(k in c) || c[k])) c[k] = v; if (gone) delete c[gone]; }));
      return over;
    }
    await makeFolder(this.app, folder);
    const name = cardName(d, n => !!this.app.vault.getAbstractFileByPath(`${folder}/${n}.md`));
    // (the text of the note is yours; only 研究流程 is put there, once, as a block Obsidian draws and folds by itself)
    const flow = flowNote(d.flow, l), card = await this.app.vault.create(`${folder}/${name}.md`, `---\n${stringifyYaml(inStyle(withMarks(newCard(d, l), l), this.style(cards), PREFIX[l]))}---\n${flow && "\n" + flow}`);
    if (!cards.length) await this.table(l).catch(() => null); // (yours to change or throw away afterwards)
    return card;
  }
  /** The table of all cards, right in the folder of the plugin: made with the first card, never written again. */
  async table(l: Lang): Promise<TFile | null> {
    const had = await this.tableFile();
    if (had) return had;
    const root = libraryFolder(this.app), s = this.style();
    await makeFolder(this.app, root);
    return this.app.vault.create(await freePath(this.app, root, TABLE[l], "base"), baseFile(this.folder(), l, s.old));
  }
  /** The table there is, also when you renamed or moved it: told by what it shows. */
  async tableFile(): Promise<TFile | null> {
    const near = (f: TFile) => (Object.values(TABLE).includes(f.basename) ? 0 : 2) + (f.path.startsWith(libraryFolder(this.app) + "/") || f.path.startsWith(this.folder() + "/") ? 0 : 1);
    for (const f of this.app.vault.getFiles().filter(x => x.extension === "base").sort((a, b) => near(a) - near(b))) if (isTable(await this.app.vault.cachedRead(f))) return f;
    return null;
  }
  /** Obsidian's own Bases is there and on (not known = taken as there). */
  private hasTables(): boolean {
    const core = (this.app as unknown as { internalPlugins?: { plugins?: Record<string, { enabled?: boolean } | undefined> } }).internalPlugins?.plugins;
    return !core || !!core["bases"]?.enabled;
  }
  /** Shown in a tab; one that was thrown away is made anew, since you ask for it. */
  async openTable(): Promise<void> {
    const f = await this.table(this.lang());
    if (!this.hasTables()) { new Notice(T("表格要用 Obsidian 自带的「数据库」（Bases），现在没有打开：到 设置 → 核心插件 里打开它。卡片照常能用", "The table needs Obsidian's own “Bases”, which is off: turn it on under Settings → Core plugins. The cards work without it"), 10000); return; }
    if (f) await this.app.workspace.getLeaf("tab").openFile(f);
  }
}
